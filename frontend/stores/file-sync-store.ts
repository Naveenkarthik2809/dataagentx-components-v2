/**
 * File Sync Store — Manages the virtual file system, Git mock state,
 * and bidirectional sync between canvas and file tree.
 */

import { create } from "zustand";
import type {
  VirtualFileNode,
  MockCommit,
} from "@/lib/pipeline-workspace/file-sync-types";
import { toFileNameUnique, fromFileName } from "@/lib/pipeline-workspace/file-name-utils";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { parseCode } from "@/lib/pipeline-workspace/config-code-engine";
import type { TemplateMode } from "@/lib/pipeline-workspace/types";

// ── Helpers ─────────────────────────────────────────────────────────────────

let idCounter = 0;

function genFileId(): string {
  return `file-${++idCounter}`;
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
  addNodeFile: (tabId: string, nodeId: string, label: string, templateMode: TemplateMode) => void;
  removeNodeFile: (tabId: string, nodeId: string) => void;
  renameNodeFile: (tabId: string, nodeId: string, newLabel: string, templateMode: TemplateMode) => void;
  updateNodeFileContent: (tabId: string, nodeId: string, content: string) => void;
  reorderNodeFiles: (tabId: string, nodeOrder: string[]) => void;
  // README
  updateReadme: (pipelineNames: string[]) => void;
  // Git staging actions
  stageFile: (path: string) => void;
  stageAll: () => void;
  unstageFile: (path: string) => void;
  // Git commit/push actions
  commit: (message: string) => void;
  push: () => void;
  // Reverse sync (file → canvas)
  onFileEdit: (filePath: string, content: string) => void;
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

  addNodeFile: (tabId: string, nodeId: string, label: string, templateMode: TemplateMode) => {
    const { fileTree } = get();
    const updatedChildren = (fileTree.children || []).map((child) => {
      if (child.type === "folder" && child.tabId === tabId) {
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

  updateNodeFileContent: (tabId: string, nodeId: string, content: string) => {
    const { fileTree } = get();
    const updatedChildren = (fileTree.children || []).map((child) => {
      if (child.type === "folder" && child.tabId === tabId) {
        return {
          ...child,
          children: (child.children || []).map((f) => {
            if (f.nodeId === nodeId) {
              return { ...f, content, fileStatus: "modified" as const };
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

  onFileEdit: (filePath: string, content: string) => {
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

    // Determine template mode from file extension
    const templateMode: TemplateMode = fileName.endsWith(".py") ? "python" : "sql";

    // Parse the content to extract config
    const { config: parsedConfig } = parseCode(content, templateMode);

    // Update the corresponding node's config in workspace store
    withSyncLock(() => {
      useWorkspaceStore.getState().updateNodeConfig(nodeId, parsedConfig);
    });

    // Also update the file content in the file tree
    const updatedChildren = (fileTree.children || []).map((child) => {
      if (child.type === "folder" && child.children) {
        return {
          ...child,
          children: child.children.map((f) => {
            if (f.nodeId === nodeId) {
              return { ...f, content, fileStatus: "modified" as const };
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

    if (!current || current.type !== "file" || !current.nodeId) return;

    const nodeId = current.nodeId;

    // Remove the corresponding node from workspace store
    withSyncLock(() => {
      useWorkspaceStore.getState().removeNode(nodeId);
    });

    // Remove the file from the file tree
    const updatedChildren = (fileTree.children || []).map((child) => {
      if (child.type === "folder" && child.children) {
        return {
          ...child,
          children: child.children.filter((f) => f.nodeId !== nodeId),
        };
      }
      return child;
    });
    set({ fileTree: { ...fileTree, children: updatedChildren } });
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

    // Update the node label in workspace store
    withSyncLock(() => {
      useWorkspaceStore.getState().updateNodeLabel(nodeId, newLabel);
    });

    // Update the file name in the file tree
    const newExtension = newFileName.endsWith(".py") ? ".py" : ".sql";
    const updatedChildren = (fileTree.children || []).map((child) => {
      if (child.type === "folder" && child.children) {
        return {
          ...child,
          children: child.children.map((f) => {
            if (f.nodeId === nodeId) {
              return { ...f, name: newFileName, extension: newExtension, fileStatus: "modified" as const };
            }
            return f;
          }),
        };
      }
      return child;
    });
    set({ fileTree: { ...fileTree, children: updatedChildren } });
  },

  withSyncLock: (fn: () => void) => {
    set({ syncLock: true });
    try {
      fn();
    } finally {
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
