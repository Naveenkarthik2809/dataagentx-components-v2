/**
 * File Sync Store — Manages the virtual file system, Git mock state,
 * and bidirectional sync between canvas and file tree.
 */

import { create } from "zustand";
import type {
  VirtualFileNode,
  MockCommit,
  SupportedLanguage,
  LanguageMap,
} from "@/lib/pipeline-workspace/file-sync-types";
import { toFileNameUnique, fromFileName } from "@/lib/pipeline-workspace/file-name-utils";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { parseCode, generateCode } from "@/lib/pipeline-workspace/config-code-engine";
import type { TemplateMode, NodeType, NodeConfig } from "@/lib/pipeline-workspace/types";
import { apiClient } from "@/lib/api/client";
import { usePipelineComponentsStore } from "@/stores/pipeline-components-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";

// ── Helpers ─────────────────────────────────────────────────────────────────

/** Per-node debounce timers for the business-rule SQL parse API call. */
const _brParseTimers = new Map<string, ReturnType<typeof setTimeout>>();
const BR_PARSE_DEBOUNCE_MS = 1000;

let idCounter = 0;

function genFileId(): string {
  return `file-${++idCounter}`;
}

/**
 * Returns a unique name within a list of existing sibling names.
 * If `name` already exists, appends `_1`, `_2`, etc. until unique.
 */
function deduplicateName(name: string, existingNames: string[]): string {
  if (!existingNames.includes(name)) {
    return name;
  }
  let suffix = 1;
  while (existingNames.includes(`${name}_${suffix}`)) {
    suffix++;
  }
  return `${name}_${suffix}`;
}

/**
 * Finds a node in the file tree by traversing path segments.
 * Returns the node and its parent (if any).
 */
function findNodeByPath(
  root: VirtualFileNode,
  path: string
): { node: VirtualFileNode | undefined; parent: VirtualFileNode | undefined; childIndex: number } {
  const segments = path.split("/");

  // If path is just the root name
  if (segments.length === 1 && segments[0] === root.name) {
    return { node: root, parent: undefined, childIndex: -1 };
  }

  let current: VirtualFileNode = root;
  let parent: VirtualFileNode | undefined = undefined;
  let childIndex = -1;

  // Start from segment 1 since segment 0 is the root name
  for (let i = 1; i < segments.length; i++) {
    if (!current.children) {
      return { node: undefined, parent: undefined, childIndex: -1 };
    }
    const idx = current.children.findIndex((child) => child.name === segments[i]);
    if (idx === -1) {
      return { node: undefined, parent: undefined, childIndex: -1 };
    }
    parent = current;
    childIndex = idx;
    current = current.children[idx];
  }

  return { node: current, parent, childIndex };
}

/**
 * Maps a SupportedLanguage to its file extension.
 */
function languageToExtension(lang: SupportedLanguage): string {
  switch (lang) {
    case "sql": return ".sql";
    case "python": return ".py";
    case "yaml": return ".yaml";
    case "json": return ".json";
    case "snowsql": return ".snowsql";
  }
}

/**
 * Collects all nodeIds from a file tree node (recursively).
 */
function collectNodeIds(node: VirtualFileNode): string[] {
  const ids: string[] = [];
  if (node.type === "file" && node.nodeId) {
    ids.push(node.nodeId);
  }
  if (node.children) {
    for (const child of node.children) {
      ids.push(...collectNodeIds(child));
    }
  }
  return ids;
}

// ── Store Interface ─────────────────────────────────────────────────────────

interface FileSyncState {
  projectName: string;
  fileTree: VirtualFileNode;
  commitHistory: MockCommit[];
  syncLock: boolean;
  stagedFiles: string[];
}

interface FileSyncActions {
  initializeProject: (projectName: string) => void;
  addPipelineFolder: (tabId: string, name: string) => void;
  renamePipelineFolder: (tabId: string, newName: string) => void;
  removePipelineFolder: (tabId: string) => void;
  // Node file actions
  addNodeFile: (tabId: string, nodeId: string, label: string, templateMode: TemplateMode, nodeType?: NodeType, config?: NodeConfig) => void;
  removeNodeFile: (tabId: string, nodeId: string) => void;
  renameNodeFile: (tabId: string, nodeId: string, newLabel: string, templateMode: TemplateMode) => void;
  updateNodeFileContent: (tabId: string, nodeId: string, content: string, languages?: LanguageMap) => void;
  reorderNodeFiles: (tabId: string, nodeOrder: string[]) => void;
  // README
  updateReadme: (pipelineNames: string[]) => void;
  // Context menu actions
  createFolder: (parentPath: string, name: string) => void;
  createFile: (parentPath: string, name: string) => void;
  deleteFolder: (path: string) => void;
  renameItem: (path: string, newName: string) => void;
  changeFileFormat: (path: string, newFormat: SupportedLanguage) => void;
  // Git staging actions
  stageFile: (path: string) => void;
  stageAll: () => void;
  unstageFile: (path: string) => void;
  // Git commit/push actions
  commit: (message: string) => void;
  push: () => void;
  // Reverse sync (file → canvas)
  onFileEdit: (filePath: string, content: string, language?: SupportedLanguage) => void;
  onFileDelete: (filePath: string) => void;
  onFileRename: (oldPath: string, newPath: string) => void;
  // Sync lock
  withSyncLock: (fn: () => void) => void;
}

interface FileSyncSelectors {
  getModifiedFiles: () => { path: string; fileStatus: "added" | "modified" | "deleted"; nodeId?: string }[];
}

type FileSyncStore = FileSyncState & FileSyncActions & FileSyncSelectors;

// ── Initial empty tree ──────────────────────────────────────────────────────

const EMPTY_TREE: VirtualFileNode = {
  id: "root",
  name: "",
  type: "folder",
  children: [],
  fileStatus: "committed",
};

// ── Store ───────────────────────────────────────────────────────────────────

export const useFileSyncStore = create<FileSyncStore>((set, get) => ({
  // ── Initial State ─────────────────────────────────────────────────────
  projectName: "",
  fileTree: EMPTY_TREE,
  commitHistory: [],
  syncLock: false,
  stagedFiles: [],

  // ── Actions ───────────────────────────────────────────────────────────

  initializeProject: (projectName: string) => {
    const rootFolder: VirtualFileNode = {
      id: genFileId(),
      name: projectName,
      type: "folder",
      fileStatus: "committed",
      children: [
        {
          id: genFileId(),
          name: ".d.ai",
          type: "folder",
          fileStatus: "committed",
          children: [
            {
              id: genFileId(),
              name: "config.json",
              type: "file",
              content: "{}",
              fileStatus: "committed",
              extension: ".json",
            },
            {
              id: genFileId(),
              name: "README.md",
              type: "file",
              content: `# ${projectName}\n\nPipeline project metadata.`,
              fileStatus: "committed",
              extension: ".md",
            },
          ],
        },
        {
          id: genFileId(),
          name: "README.md",
          type: "file",
          content: `# ${projectName}\n\nPipeline project.\n`,
          fileStatus: "committed",
          extension: ".md",
        },
      ],
    };

    set({
      projectName,
      fileTree: rootFolder,
      commitHistory: [],
      stagedFiles: [],
    });
  },

  addPipelineFolder: (tabId: string, name: string) => {
    const { fileTree } = get();
    const newFolder: VirtualFileNode = {
      id: genFileId(),
      name,
      type: "folder",
      children: [],
      fileStatus: "added",
      tabId,
    };
    const updatedTree: VirtualFileNode = {
      ...fileTree,
      children: [...(fileTree.children || []), newFolder],
    };
    set({ fileTree: updatedTree });
  },

  renamePipelineFolder: (tabId: string, newName: string) => {
    const { fileTree } = get();
    const updatedChildren = (fileTree.children || []).map((child) => {
      if (child.type === "folder" && child.tabId === tabId) {
        return { ...child, name: newName, fileStatus: "modified" as const };
      }
      return child;
    });
    set({ fileTree: { ...fileTree, children: updatedChildren } });
  },

  removePipelineFolder: (tabId: string) => {
    const { fileTree } = get();
    const updatedChildren = (fileTree.children || []).filter(
      (child) => !(child.type === "folder" && child.tabId === tabId)
    );
    set({ fileTree: { ...fileTree, children: updatedChildren } });
  },

  addNodeFile: (tabId: string, nodeId: string, label: string, templateMode: TemplateMode, nodeType?: NodeType, config?: NodeConfig) => {
    const { fileTree } = get();
    const updatedChildren = (fileTree.children || []).map((child) => {
      if (child.type === "folder" && child.tabId === tabId) {
        // Guard: skip if a file for this nodeId already exists in the folder
        const alreadyExists = (child.children || []).some((f) => f.nodeId === nodeId);
        if (alreadyExists) return child;

        const existingNames = (child.children || [])
          .filter((f) => f.type === "file")
          .map((f) => f.name);
        const fileName = toFileNameUnique(label, templateMode, existingNames);
        const extension = templateMode === "python" ? ".py" : ".sql";
        const newFile: VirtualFileNode = {
          id: genFileId(),
          name: fileName,
          type: "file",
          content: "",
          fileStatus: "added",
          nodeId,
          extension,
        };
        return {
          ...child,
          children: [...(child.children || []), newFile],
        };
      }
      return child;
    });
    set({ fileTree: { ...fileTree, children: updatedChildren } });
  },

  removeNodeFile: (tabId: string, nodeId: string) => {
    const { fileTree } = get();
    const updatedChildren = (fileTree.children || []).map((child) => {
      if (child.type === "folder" && child.tabId === tabId) {
        return {
          ...child,
          children: (child.children || []).filter(
            (f) => f.nodeId !== nodeId
          ),
        };
      }
      return child;
    });
    set({ fileTree: { ...fileTree, children: updatedChildren } });
  },

  renameNodeFile: (tabId: string, nodeId: string, newLabel: string, templateMode: TemplateMode) => {
    const { fileTree } = get();
    const updatedChildren = (fileTree.children || []).map((child) => {
      if (child.type === "folder" && child.tabId === tabId) {
        const existingNames = (child.children || [])
          .filter((f) => f.type === "file" && f.nodeId !== nodeId)
          .map((f) => f.name);
        const newFileName = toFileNameUnique(newLabel, templateMode, existingNames);
        const extension = templateMode === "python" ? ".py" : ".sql";
        return {
          ...child,
          children: (child.children || []).map((f) => {
            if (f.nodeId === nodeId) {
              return { ...f, name: newFileName, extension, fileStatus: "modified" as const };
            }
            return f;
          }),
        };
      }
      return child;
    });
    set({ fileTree: { ...fileTree, children: updatedChildren } });
  },

  updateNodeFileContent: (tabId: string, nodeId: string, content: string, languages?: LanguageMap) => {
    const { fileTree } = get();
    // If languages map is provided, use the selected language variant as content
    let resolvedContent = content;
    if (languages) {
      const { selectedCodeLanguage } = useWorkspaceStore.getState();
      resolvedContent = languages[selectedCodeLanguage] ?? content;
    }
    const updatedChildren = (fileTree.children || []).map((child) => {
      if (child.type === "folder" && child.tabId === tabId) {
        return {
          ...child,
          children: (child.children || []).map((f) => {
            if (f.nodeId === nodeId) {
              return {
                ...f,
                content: resolvedContent,
                languages: languages ?? f.languages,
                fileStatus: "modified" as const,
              };
            }
            return f;
          }),
        };
      }
      return child;
    });
    set({ fileTree: { ...fileTree, children: updatedChildren } });
  },

  reorderNodeFiles: (tabId: string, nodeOrder: string[]) => {
    const { fileTree } = get();
    const updatedChildren = (fileTree.children || []).map((child) => {
      if (child.type === "folder" && child.tabId === tabId) {
        const children = child.children || [];
        // Separate node files from non-node files
        const nodeFiles = children.filter((f) => f.nodeId);
        const nonNodeFiles = children.filter((f) => !f.nodeId);

        // Sort node files according to nodeOrder (ascending position.x)
        const sortedNodeFiles = [...nodeFiles].sort((a, b) => {
          const indexA = nodeOrder.indexOf(a.nodeId!);
          const indexB = nodeOrder.indexOf(b.nodeId!);
          // If a node ID isn't in nodeOrder, place it at the end
          const posA = indexA === -1 ? nodeOrder.length : indexA;
          const posB = indexB === -1 ? nodeOrder.length : indexB;
          return posA - posB;
        });

        // Rebuild children: non-node files stay in their original positions,
        // node files are placed in sorted order in the remaining slots
        const result: typeof children = [];
        let nodeFileIdx = 0;
        for (const file of children) {
          if (!file.nodeId) {
            result.push(file);
          } else {
            result.push(sortedNodeFiles[nodeFileIdx++]);
          }
        }

        return { ...child, children: result };
      }
      return child;
    });
    set({ fileTree: { ...fileTree, children: updatedChildren } });
  },

  updateReadme: (pipelineNames: string[]) => {
    const { fileTree, projectName } = get();

    const pipelinesSection = pipelineNames.length > 0
      ? `\n## Pipelines\n\n${pipelineNames.map((name) => `- ${name}`).join("\n")}\n`
      : "";

    const readmeContent = `# ${projectName}\n\nPipeline project.\n${pipelinesSection}`;

    const updatedChildren = (fileTree.children || []).map((child) => {
      if (child.type === "file" && child.name === "README.md") {
        return { ...child, content: readmeContent, fileStatus: "modified" as const };
      }
      return child;
    });

    set({ fileTree: { ...fileTree, children: updatedChildren } });
  },

  // ── Context Menu Actions ────────────────────────────────────────────────

  createFolder: (parentPath: string, name: string) => {
    const { fileTree } = get();
    const { node: parentNode } = findNodeByPath(fileTree, parentPath);

    if (!parentNode || parentNode.type !== "folder") return;

    const existingNames = (parentNode.children || []).map((c) => c.name);
    const uniqueName = deduplicateName(name, existingNames);

    const newFolder: VirtualFileNode = {
      id: genFileId(),
      name: uniqueName,
      type: "folder",
      children: [],
      fileStatus: "added",
    };

    // Rebuild tree with the new folder added to the parent
    const segments = parentPath.split("/");

    function addChildToNode(current: VirtualFileNode, depth: number): VirtualFileNode {
      const currentSegment = segments[depth];
      if (current.name !== currentSegment) return current;

      if (depth === segments.length - 1) {
        // This is the target parent
        return {
          ...current,
          children: [...(current.children || []), newFolder],
        };
      }

      if (!current.children) return current;
      return {
        ...current,
        children: current.children.map((child) => addChildToNode(child, depth + 1)),
      };
    }

    const updatedTree = addChildToNode(fileTree, 0);
    set({ fileTree: updatedTree });
  },

  createFile: (parentPath: string, name: string) => {
    const { fileTree } = get();
    const { node: parentNode } = findNodeByPath(fileTree, parentPath);

    if (!parentNode || parentNode.type !== "folder") return;

    const existingNames = (parentNode.children || []).map((c) => c.name);
    const uniqueName = deduplicateName(name, existingNames);

    // Derive extension from the file name
    const dotIndex = uniqueName.lastIndexOf(".");
    const extension = dotIndex !== -1 ? uniqueName.slice(dotIndex) : "";

    const newFile: VirtualFileNode = {
      id: genFileId(),
      name: uniqueName,
      type: "file",
      content: "",
      fileStatus: "added",
      extension,
    };

    const segments = parentPath.split("/");

    function addChildToNode(current: VirtualFileNode, depth: number): VirtualFileNode {
      const currentSegment = segments[depth];
      if (current.name !== currentSegment) return current;

      if (depth === segments.length - 1) {
        return {
          ...current,
          children: [...(current.children || []), newFile],
        };
      }

      if (!current.children) return current;
      return {
        ...current,
        children: current.children.map((child) => addChildToNode(child, depth + 1)),
      };
    }

    const updatedTree = addChildToNode(fileTree, 0);
    set({ fileTree: updatedTree });
  },

  deleteFolder: (path: string) => {
    const { fileTree, withSyncLock } = get();
    const { node: targetNode, parent } = findNodeByPath(fileTree, path);

    if (!targetNode || targetNode.type !== "folder" || !parent) return;

    // Collect all nodeIds from files within the folder (recursively)
    const nodeIds = collectNodeIds(targetNode);

    // Remove linked nodes from workspace store via reverse sync
    if (nodeIds.length > 0) {
      withSyncLock(() => {
        const workspaceStore = useWorkspaceStore.getState();
        for (const nodeId of nodeIds) {
          workspaceStore.removeNode(nodeId);
        }
      });
    }

    // Remove the folder from its parent's children
    const segments = path.split("/");
    const targetName = segments[segments.length - 1];

    function removeFromParent(current: VirtualFileNode, depth: number): VirtualFileNode {
      const currentSegment = segments[depth];
      if (current.name !== currentSegment) return current;

      if (depth === segments.length - 2) {
        // This is the parent of the target folder
        return {
          ...current,
          children: (current.children || []).filter((child) => child.name !== targetName),
        };
      }

      if (!current.children) return current;
      return {
        ...current,
        children: current.children.map((child) => removeFromParent(child, depth + 1)),
      };
    }

    const updatedTree = removeFromParent(fileTree, 0);
    set({ fileTree: updatedTree });
  },

  renameItem: (path: string, newName: string) => {
    const { fileTree, withSyncLock } = get();
    const { node: targetNode, parent } = findNodeByPath(fileTree, path);

    if (!targetNode || !parent) return;

    // Deduplicate name among siblings
    const existingNames = (parent.children || [])
      .filter((c) => c.name !== targetNode.name)
      .map((c) => c.name);
    const uniqueName = deduplicateName(newName, existingNames);

    // If it's a node-linked file, update the node label via reverse sync
    if (targetNode.type === "file" && targetNode.nodeId) {
      const newLabel = fromFileName(uniqueName);
      withSyncLock(() => {
        useWorkspaceStore.getState().updateNodeLabel(targetNode.nodeId!, newLabel);
      });
    }

    // Update the name in the tree
    const segments = path.split("/");
    const oldName = segments[segments.length - 1];

    function renameInTree(current: VirtualFileNode, depth: number): VirtualFileNode {
      const currentSegment = segments[depth];
      if (current.name !== currentSegment) return current;

      if (depth === segments.length - 2) {
        // This is the parent of the target
        return {
          ...current,
          children: (current.children || []).map((child) => {
            if (child.name === oldName) {
              const updatedExtension = child.type === "file"
                ? (uniqueName.lastIndexOf(".") !== -1 ? uniqueName.slice(uniqueName.lastIndexOf(".")) : child.extension)
                : child.extension;
              return { ...child, name: uniqueName, extension: updatedExtension, fileStatus: "modified" as const };
            }
            return child;
          }),
        };
      }

      if (!current.children) return current;
      return {
        ...current,
        children: current.children.map((child) => renameInTree(child, depth + 1)),
      };
    }

    const updatedTree = renameInTree(fileTree, 0);
    set({ fileTree: updatedTree });
  },

  changeFileFormat: (path: string, newFormat: SupportedLanguage) => {
    const { fileTree } = get();
    const { node: targetNode } = findNodeByPath(fileTree, path);

    if (!targetNode || targetNode.type !== "file") return;

    const newExtension = languageToExtension(newFormat);

    // Derive new file name: replace old extension with new one
    const oldName = targetNode.name;
    const dotIndex = oldName.lastIndexOf(".");
    const baseName = dotIndex !== -1 ? oldName.slice(0, dotIndex) : oldName;
    const newFileName = `${baseName}${newExtension}`;

    // Regenerate content if the file is linked to a node
    let newContent = targetNode.content || "";
    if (targetNode.nodeId) {
      const workspaceState = useWorkspaceStore.getState();
      const linkedNode = workspaceState.nodes.find((n) => n.id === targetNode.nodeId);
      if (linkedNode) {
        // Map SupportedLanguage to TemplateMode for code generation
        const templateMode: TemplateMode = newFormat === "python" ? "python" : "sql";
        const result = generateCode(linkedNode, templateMode);
        newContent = result.code;
      }
    }

    // Update the file in the tree
    const segments = path.split("/");
    const targetFileName = segments[segments.length - 1];

    function updateInTree(current: VirtualFileNode, depth: number): VirtualFileNode {
      const currentSegment = segments[depth];
      if (current.name !== currentSegment) return current;

      if (depth === segments.length - 2) {
        // This is the parent of the target file
        return {
          ...current,
          children: (current.children || []).map((child) => {
            if (child.name === targetFileName) {
              return {
                ...child,
                name: newFileName,
                extension: newExtension,
                content: newContent,
                fileStatus: "modified" as const,
              };
            }
            return child;
          }),
        };
      }

      if (!current.children) return current;
      return {
        ...current,
        children: current.children.map((child) => updateInTree(child, depth + 1)),
      };
    }

    const updatedTree = updateInTree(fileTree, 0);
    set({ fileTree: updatedTree });
  },

  stageFile: (path: string) => {
    const { stagedFiles } = get();
    if (!stagedFiles.includes(path)) {
      set({ stagedFiles: [...stagedFiles, path] });
    }
  },

  stageAll: () => {
    const modifiedFiles = get().getModifiedFiles();
    const paths = modifiedFiles.map((f) => f.path);
    set({ stagedFiles: paths });
  },

  unstageFile: (path: string) => {
    const { stagedFiles } = get();
    set({ stagedFiles: stagedFiles.filter((p) => p !== path) });
  },

  commit: (message: string) => {
    const { stagedFiles, commitHistory, fileTree } = get();
    if (!message || stagedFiles.length === 0) return;

    // Generate a random hex hash
    const hash = Array.from({ length: 8 }, () =>
      Math.floor(Math.random() * 16).toString(16)
    ).join("");

    const newCommit: MockCommit = {
      hash,
      message,
      timestamp: new Date().toISOString(),
      files: [...stagedFiles],
      pushed: false,
    };

    // Update committed files' status to "committed" in the file tree
    const stagedSet = new Set(stagedFiles);

    function updateFileStatus(node: VirtualFileNode, currentPath: string): VirtualFileNode {
      const nodePath = currentPath ? `${currentPath}/${node.name}` : node.name;

      if (node.type === "file" && stagedSet.has(nodePath)) {
        return { ...node, fileStatus: "committed" as const };
      }

      if (node.children) {
        const updatedChildren = node.children.map((child) =>
          updateFileStatus(child, nodePath)
        );
        return { ...node, children: updatedChildren };
      }

      return node;
    }

    const updatedTree = updateFileStatus(fileTree, "");

    set({
      commitHistory: [...commitHistory, newCommit],
      fileTree: updatedTree,
      stagedFiles: [],
    });
  },

  push: () => {
    const { commitHistory } = get();
    const updatedCommits = commitHistory.map((commit) => ({
      ...commit,
      pushed: true,
    }));
    set({ commitHistory: updatedCommits });
  },

  onFileEdit: (filePath: string, content: string, language?: SupportedLanguage) => {
    const { fileTree, withSyncLock } = get();

    // Find the file node by traversing the tree matching path segments
    const segments = filePath.split("/");
    let current: VirtualFileNode | undefined = fileTree;

    // Traverse path segments (skip root since fileTree IS the root)
    for (let i = 1; i < segments.length; i++) {
      if (!current || !current.children) {
        current = undefined;
        break;
      }
      current = current.children.find((child) => child.name === segments[i]);
    }

    if (!current || current.type !== "file" || !current.nodeId) return;

    const nodeId = current.nodeId;
    const fileName = current.name;

    // Determine template mode: use provided language, fall back to file extension
    let templateMode: TemplateMode;
    if (language === "python") {
      templateMode = "python";
    } else if (language === "sql" || language === "snowsql") {
      templateMode = "sql";
    } else if (language) {
      // yaml/json — not parseable back to node config, skip parsing
      templateMode = "sql"; // fallback, but we won't parse
    } else {
      templateMode = fileName.endsWith(".py") ? "python" : "sql";
    }

    // Only parse SQL and Python back to node config (YAML/JSON are not round-trippable)
    const shouldParse = !language || language === "sql" || language === "python" || language === "snowsql";

    if (shouldParse) {
      // For business rule nodes, call the backend SQL parser API asynchronously.
      // This gives accurate parsing for arbitrary SQL regardless of origin.
      const nodeInStore = useWorkspaceStore.getState().nodes.find((n) => n.id === nodeId);
      const isBusinessRuleNode = nodeInStore?.type === "rules";

      if (isBusinessRuleNode && templateMode === "sql" && content.trim()) {
        // Debounce: cancel any pending call for this node and schedule a new one.
        const existing = _brParseTimers.get(nodeId);
        if (existing) clearTimeout(existing);

        const timer = setTimeout(() => {
          _brParseTimers.delete(nodeId);
          apiClient
            .post<{ status: string; config: NodeConfig["ruleSet"]; warnings: string[]; errors: string[] }>(
              "/code-generation/parse-business-rule-sql",
              { sql: content, dialect: "postgres" },
            )
            .then((res) => {
              if (res.success && res.data && res.data.status !== "unparseable" && res.data.config) {
                withSyncLock(() => {
                  useWorkspaceStore.getState().updateNodeConfig(nodeId, { ruleSet: res.data!.config });
                });
              }
            })
            .catch(() => {
              // Silently fall through — frontend parser already synced basic config
            });
        }, BR_PARSE_DEBOUNCE_MS);

        _brParseTimers.set(nodeId, timer);
      }

      // Parse the content to extract config (all node types; also acts as fallback for rules)
      const { config: parsedConfig, parseErrors } = parseCode(content, templateMode);

      // Only update node config if parsing succeeded
      if (parseErrors.length === 0 && Object.keys(parsedConfig).length > 0) {
        withSyncLock(() => {
          useWorkspaceStore.getState().updateNodeConfig(nodeId, parsedConfig);
        });
      }
    }

    // Persist code to the pipeline-components-store so it's saved to the backend
    const currentPipelineId = usePipelineBuilderStore.getState().currentPipelineId;
    if (currentPipelineId) {
      // Skip persisting code for bridge/IO nodes — their SQL is auto-generated by the backend
      const SKIP_CODE_PERSIST = new Set([
        "start", "table-input", "multi-table-input",
        "table-output", "rewrite-table", "table-update",
        "mapping", "source", "source-table",
      ]);
      const nodeInStore = useWorkspaceStore.getState().nodes.find((n) => n.id === nodeId);
      const nodeType = nodeInStore?.type ?? "";

      if (!SKIP_CODE_PERSIST.has(nodeType)) {
        const langKey = language || useWorkspaceStore.getState().selectedCodeLanguage;
        const componentsStore = usePipelineComponentsStore.getState();
        const existingComponent = componentsStore.componentsMap[currentPipelineId]?.[nodeId];
        const existingConfig = existingComponent?.config ?? {};
        // Mark as user-modified so backend won't overwrite with auto-generated code
        componentsStore.setComponent(
          nodeId,
          {
            code: content,
            language: langKey,
            config: { ...existingConfig, code: content },
            codeModified: true,
          },
          currentPipelineId,
        );

        // Also persist user code as generatedCode on the node config so that
        // forward-sync uses it on re-entry (before loadFromBackend completes)
        const userLanguages = { sql: content, python: content, yaml: "", json: "", snowsql: content };
        withSyncLock(() => {
          useWorkspaceStore.getState().updateNodeConfig(nodeId, { generatedCode: userLanguages });
        });
      }
    }

    // Update the file content in the file tree (both content and languages map)
    const updatedChildren = (fileTree.children || []).map((child) => {
      if (child.type === "folder" && child.children) {
        return {
          ...child,
          children: child.children.map((f) => {
            if (f.nodeId === nodeId) {
              const updatedFile: VirtualFileNode = { ...f, content, fileStatus: "modified" as const };
              // Also update the specific language entry in the languages map
              if (language && f.languages) {
                updatedFile.languages = { ...f.languages, [language]: content };
              }
              return updatedFile;
            }
            return f;
          }),
        };
      }
      return child;
    });
    set({ fileTree: { ...fileTree, children: updatedChildren } });
  },

  onFileDelete: (filePath: string) => {
    const { fileTree, withSyncLock } = get();

    // Find the file node by traversing the tree matching path segments
    const segments = filePath.split("/");
    let current: VirtualFileNode | undefined = fileTree;

    for (let i = 1; i < segments.length; i++) {
      if (!current || !current.children) {
        current = undefined;
        break;
      }
      current = current.children.find((child) => child.name === segments[i]);
    }

    if (!current || current.type !== "file") return;

    const nodeId = current.nodeId;

    // Remove the corresponding node from workspace store via reverse sync
    if (nodeId) {
      withSyncLock(() => {
        useWorkspaceStore.getState().removeNode(nodeId);
      });
    }

    // Remove the file from the file tree at any depth using path-based traversal
    const targetFileName = segments[segments.length - 1];

    function removeFileFromTree(node: VirtualFileNode, depth: number): VirtualFileNode {
      const currentSegment = segments[depth];
      if (node.name !== currentSegment) return node;

      if (depth === segments.length - 2) {
        // This is the parent of the target file — remove the file from children
        return {
          ...node,
          children: (node.children || []).filter((child) => child.name !== targetFileName),
        };
      }

      if (!node.children) return node;
      return {
        ...node,
        children: node.children.map((child) => removeFileFromTree(child, depth + 1)),
      };
    }

    const updatedTree = removeFileFromTree(fileTree, 0);
    set({ fileTree: updatedTree });
  },

  onFileRename: (oldPath: string, newPath: string) => {
    const { fileTree, withSyncLock } = get();

    // Find the file node by traversing the tree matching old path segments
    const segments = oldPath.split("/");
    let current: VirtualFileNode | undefined = fileTree;

    for (let i = 1; i < segments.length; i++) {
      if (!current || !current.children) {
        current = undefined;
        break;
      }
      current = current.children.find((child) => child.name === segments[i]);
    }

    if (!current || current.type !== "file" || !current.nodeId) return;

    const nodeId = current.nodeId;

    // Derive the new label from the new file name
    const newSegments = newPath.split("/");
    const newFileName = newSegments[newSegments.length - 1];
    const newLabel = fromFileName(newFileName);

    // Update the node label in workspace store via reverse sync
    withSyncLock(() => {
      useWorkspaceStore.getState().updateNodeLabel(nodeId, newLabel);
    });

    // Update the file name in the file tree at any depth using path-based traversal
    const oldFileName = segments[segments.length - 1];
    const dotIndex = newFileName.lastIndexOf(".");
    const newExtension = dotIndex !== -1 ? newFileName.slice(dotIndex) : ".sql";

    function renameInTree(node: VirtualFileNode, depth: number): VirtualFileNode {
      const currentSegment = segments[depth];
      if (node.name !== currentSegment) return node;

      if (depth === segments.length - 2) {
        // This is the parent of the target file — rename the file in children
        return {
          ...node,
          children: (node.children || []).map((child) => {
            if (child.name === oldFileName && child.nodeId === nodeId) {
              return { ...child, name: newFileName, extension: newExtension, fileStatus: "modified" as const };
            }
            return child;
          }),
        };
      }

      if (!node.children) return node;
      return {
        ...node,
        children: node.children.map((child) => renameInTree(child, depth + 1)),
      };
    }

    const updatedTree = renameInTree(fileTree, 0);
    set({ fileTree: updatedTree });
  },

  withSyncLock: (fn: () => void) => {
    set({ syncLock: true });
    // Safety timeout: force-reset syncLock after 5 seconds if stuck
    const timeoutId = setTimeout(() => {
      if (get().syncLock) {
        set({ syncLock: false });
      }
    }, 5000);
    try {
      fn();
    } finally {
      clearTimeout(timeoutId);
      set({ syncLock: false });
    }
  },

  getModifiedFiles: () => {
    const { fileTree } = get();
    const results: { path: string; fileStatus: "added" | "modified" | "deleted"; nodeId?: string }[] = [];

    function traverse(node: VirtualFileNode, currentPath: string) {
      const nodePath = currentPath ? `${currentPath}/${node.name}` : node.name;

      if (node.type === "file" && (node.fileStatus === "added" || node.fileStatus === "modified" || node.fileStatus === "deleted")) {
        results.push({
          path: nodePath,
          fileStatus: node.fileStatus,
          nodeId: node.nodeId,
        });
      }

      if (node.children) {
        for (const child of node.children) {
          traverse(child, nodePath);
        }
      }
    }

    traverse(fileTree, "");
    return results;
  },
}));
