"use client";

import { useState, useEffect, useCallback } from "react";
import { Icon } from "@/components/ui/icon";
import { CodeEditor, type EditorLanguage } from "@/components/ui/code-editor";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { useFileSyncStore } from "@/stores/file-sync-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { LanguageSelector } from "./language-selector";
import { FolderContextMenu } from "./folder-context-menu";
import { FileContextMenu } from "./file-context-menu";
import type { VirtualFileNode, SupportedLanguage } from "@/lib/pipeline-workspace/file-sync-types";

// ── Helpers ─────────────────────────────────────────────────────────────────

/** Map SupportedLanguage to Monaco editor language mode */
function getMonacoLanguage(lang: SupportedLanguage): EditorLanguage {
  switch (lang) {
    case "sql": return "sql";
    case "python": return "python";
    case "yaml": return "yaml";
    case "json": return "json";
    case "snowsql": return "sql"; // SnowSQL is a SQL dialect
    default: return "sql";
  }
}

// ── Git status indicator helper ──────────────────────────────────────────────

function GitStatusBadge({ status }: { status: VirtualFileNode["fileStatus"] }) {
  switch (status) {
    case "added":
      return <span className="inline-block w-2 h-2 rounded-full bg-tertiary shrink-0" title="Added" />;
    case "modified":
      return <span className="inline-block w-2 h-2 rounded-full bg-[#E8A317] shrink-0" title="Modified" />;
    case "deleted":
      return <span className="inline-block w-2 h-2 rounded-full bg-error shrink-0" title="Deleted" />;
    case "untracked":
      return <span className="inline-block w-2 h-2 rounded-full bg-on-surface-variant/50 shrink-0" title="Untracked" />;
    case "committed":
    default:
      return null;
  }
}

// ── Virtual file tree node renderer ─────────────────────────────────────────

function VirtualFileTreeNode({
  node,
  depth,
  expandedFolders,
  toggleFolder,
  selectedVirtualFilePath,
  onSelectVirtualFile,
  onDeleteVirtualFile,
  buildNodePath,
  onContextMenu,
  renamingPath,
  renameValue,
  onRenameValueChange,
  onRenameConfirm,
  onRenameCancel,
}: {
  node: VirtualFileNode;
  depth: number;
  expandedFolders: Set<string>;
  toggleFolder: (path: string) => void;
  selectedVirtualFilePath: string | null;
  onSelectVirtualFile: (node: VirtualFileNode, path: string) => void;
  onDeleteVirtualFile: (path: string) => void;
  buildNodePath: (node: VirtualFileNode, parentPath: string) => string;
  onContextMenu: (e: React.MouseEvent, node: VirtualFileNode, path: string) => void;
  renamingPath: string | null;
  renameValue: string;
  onRenameValueChange: (value: string) => void;
  onRenameConfirm: () => void;
  onRenameCancel: () => void;
}) {
  const path = `vfs:${node.id}`;
  const isExpanded = expandedFolders.has(path);

  // Build the full file path for this node (used for sync operations)
  const fullPath = buildNodePath(node, "");

  const isRenaming = renamingPath === fullPath;

  if (node.type === "folder") {
    return (
      <div>
        <button
          type="button"
          onClick={() => toggleFolder(path)}
          onContextMenu={(e) => onContextMenu(e, node, fullPath)}
          className="flex items-center gap-1.5 w-full px-2 py-1 hover:bg-surface-container-high transition-colors"
          style={{ paddingLeft: `${depth * 12 + 8}px` }}
        >
          <Icon name={isExpanded ? "expand_more" : "chevron_right"} size={14} className="text-on-surface-variant" />
          <Icon name={isExpanded ? "folder_open" : "folder"} size={14} className="text-secondary" />
          {isRenaming ? (
            <input
              type="text"
              value={renameValue}
              onChange={(e) => onRenameValueChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") onRenameConfirm();
                if (e.key === "Escape") onRenameCancel();
              }}
              onBlur={onRenameConfirm}
              onClick={(e) => e.stopPropagation()}
              autoFocus
              className="text-sm text-on-surface bg-surface-container-high border border-outline-variant/50 px-1 py-0 flex-1 min-w-0 outline-none focus:border-primary"
            />
          ) : (
            <span className="text-sm text-on-surface truncate flex-1 text-left">{node.name}</span>
          )}
          <GitStatusBadge status={node.fileStatus} />
        </button>
        {isExpanded && node.children?.map((child) => (
          <VirtualFileTreeNode
            key={child.id}
            node={child}
            depth={depth + 1}
            expandedFolders={expandedFolders}
            toggleFolder={toggleFolder}
            selectedVirtualFilePath={selectedVirtualFilePath}
            onSelectVirtualFile={onSelectVirtualFile}
            onDeleteVirtualFile={onDeleteVirtualFile}
            buildNodePath={buildNodePath}
            onContextMenu={onContextMenu}
            renamingPath={renamingPath}
            renameValue={renameValue}
            onRenameValueChange={onRenameValueChange}
            onRenameConfirm={onRenameConfirm}
            onRenameCancel={onRenameCancel}
          />
        ))}
      </div>
    );
  }

  // File node
  const extIcon = node.extension === ".py" ? "terminal" :
    node.extension === ".sql" ? "code" :
    node.extension === ".json" ? "data_object" :
    node.extension === ".md" ? "description" : "description";

  const isSelected = selectedVirtualFilePath === fullPath;

  return (
    <div
      className={`group flex items-center gap-1.5 w-full px-2 py-1 transition-colors cursor-pointer ${
        isSelected ? "bg-primary/10 text-primary" : "text-on-surface hover:bg-surface-container-high"
      }`}
      style={{ paddingLeft: `${depth * 12 + 8}px` }}
      onClick={() => onSelectVirtualFile(node, fullPath)}
      onContextMenu={(e) => onContextMenu(e, node, fullPath)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onSelectVirtualFile(node, fullPath); }}
    >
      <Icon name={extIcon} size={14} className={isSelected ? "text-primary" : "text-on-surface-variant"} />
      {isRenaming ? (
        <input
          type="text"
          value={renameValue}
          onChange={(e) => onRenameValueChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") onRenameConfirm();
            if (e.key === "Escape") onRenameCancel();
          }}
          onBlur={onRenameConfirm}
          onClick={(e) => e.stopPropagation()}
          autoFocus
          className="text-sm text-on-surface bg-surface-container-high border border-outline-variant/50 px-1 py-0 flex-1 min-w-0 outline-none focus:border-primary"
        />
      ) : (
        <span className="text-sm truncate flex-1 text-left">{node.name}</span>
      )}
      <GitStatusBadge status={node.fileStatus} />
      {/* Delete button — visible on hover */}
      {node.nodeId && !isRenaming && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onDeleteVirtualFile(fullPath); }}
          className="opacity-0 group-hover:opacity-100 p-0.5 text-on-surface-variant hover:text-error transition-all"
          title="Delete file"
          aria-label={`Delete ${node.name}`}
        >
          <Icon name="delete" size={14} />
        </button>
      )}
    </div>
  );
}

// ── Component ───────────────────────────────────────────────────────────────

export function FileTreeView() {
  // Individual selectors for minimal re-renders
  const pendingFileNavigation = useWorkspaceStore((s) => s.pendingFileNavigation);
  const pipelineName = useWorkspaceStore((s) => s.pipelineName);
  const selectedCodeLanguage = useWorkspaceStore((s) => s.selectedCodeLanguage);
  const fileTree = useFileSyncStore((s) => s.fileTree);
  const initializeProject = useFileSyncStore((s) => s.initializeProject);
  const [selectedVirtualFile, setSelectedVirtualFile] = useState<{ node: VirtualFileNode; path: string } | null>(null);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(
    new Set([]),
  );

  // Context menu state
  const [contextMenu, setContextMenu] = useState<{
    position: { x: number; y: number };
    targetType: "file" | "folder";
    targetPath: string;
  } | null>(null);

  // Inline rename state
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState<string>("");

  // Initialize the file sync store project when the component mounts (safety fallback).
  // Primary initialization happens at the page level (builder/page.tsx) on project/pipeline change.
  useEffect(() => {
    if (fileTree.name === "") {
      initializeProject(pipelineName || "My Pipeline Project");
      const { tabs } = usePipelineBuilderStore.getState();
      const fsState = useFileSyncStore.getState();
      const wsState = useWorkspaceStore.getState();
      for (const tab of tabs) {
        fsState.addPipelineFolder(tab.id, tab.label);
      }
      const activeTab = tabs.find((t) => t.isActive);
      if (activeTab) {
        for (const node of wsState.nodes) {
          if (node.type === "start") continue;
          useFileSyncStore.getState().addNodeFile(activeTab.id, node.id, node.label, wsState.templateMode || "sql");
        }
      }
      useFileSyncStore.getState().updateReadme(tabs.map((t) => t.label));
    }
  }, [fileTree.name, initializeProject, pipelineName]);

  // Forward sync is initialized at the page level (builder/page.tsx).
  // Do NOT initialize here to avoid duplicate subscriptions causing duplicate files.

  // Auto-expand the root folder when file tree is ready
  useEffect(() => {
    if (fileTree.name !== "" && fileTree.id) {
      setExpandedFolders((prev) => {
        const next = new Set(prev);
        next.add(`vfs:${fileTree.id}`);
        return next;
      });
    }
  }, [fileTree.name, fileTree.id]);

  // Auto-expand active pipeline folder and collapse sibling pipeline folders
  useEffect(() => {
    if (!fileTree.id || !fileTree.children) return;
    const { tabs } = usePipelineBuilderStore.getState();
    const activeTab = tabs.find((t) => t.isActive);
    if (!activeTab) return;

    setExpandedFolders((prev) => {
      const next = new Set(prev);
      // Keep root expanded
      next.add(`vfs:${fileTree.id}`);
      for (const child of fileTree.children ?? []) {
        if (child.type !== "folder") continue;
        const key = `vfs:${child.id}`;
        if (child.tabId === activeTab.id) {
          next.add(key);
        } else {
          next.delete(key);
        }
      }
      return next;
    });
  }, [fileTree]);

  // ── Virtual file tree helpers ──────────────────────────────────────────────

  /** Build the full path for a virtual file node by traversing the tree */
  const buildVirtualNodePath = useCallback(
    (targetNode: VirtualFileNode, _parentPath: string): string => {
      // Traverse the file tree to find the path to this node
      function findPath(node: VirtualFileNode, currentPath: string): string | null {
        const nodePath = currentPath ? `${currentPath}/${node.name}` : node.name;
        if (node.id === targetNode.id) return nodePath;
        if (node.children) {
          for (const child of node.children) {
            const found = findPath(child, nodePath);
            if (found) return found;
          }
        }
        return null;
      }
      return findPath(fileTree, "") || targetNode.name;
    },
    [fileTree],
  );

  /** Handle selecting a virtual file for viewing/editing */
  const handleSelectVirtualFile = useCallback(
    (node: VirtualFileNode, path: string) => {
      setSelectedVirtualFile({ node, path });
    },
    [],
  );

  /** Handle code changes for a virtual file — calls onFileEdit for reverse sync */
  const handleVirtualFileCodeChange = useCallback(
    (value: string) => {
      if (!selectedVirtualFile) return;
      // Get the currently selected language for correct parsing
      const currentLanguage = useWorkspaceStore.getState().selectedCodeLanguage;
      // Call the reverse sync action with the selected language
      useFileSyncStore.getState().onFileEdit(selectedVirtualFile.path, value, currentLanguage);
      // Update local state to reflect the change
      setSelectedVirtualFile((prev) => prev ? { ...prev, node: { ...prev.node, content: value } } : null);
    },
    [selectedVirtualFile],
  );

  /** Handle deleting a virtual file — calls onFileDelete for reverse sync */
  const handleDeleteVirtualFile = useCallback(
    (filePath: string) => {
      useFileSyncStore.getState().onFileDelete(filePath);
      // If the deleted file was selected, clear selection
      if (selectedVirtualFile?.path === filePath) {
        setSelectedVirtualFile(null);
      }
    },
    [selectedVirtualFile],
  );

  // ── Context menu handlers ──────────────────────────────────────────────────

  /** Handle right-click on a virtual file tree node */
  const handleTreeContextMenu = useCallback(
    (e: React.MouseEvent, node: VirtualFileNode, path: string) => {
      e.preventDefault();
      e.stopPropagation();
      setContextMenu({
        position: { x: e.clientX, y: e.clientY },
        targetType: node.type,
        targetPath: path,
      });
    },
    [],
  );

  /** Close the context menu */
  const handleCloseContextMenu = useCallback(() => {
    setContextMenu(null);
  }, []);

  /** Context menu: Create folder */
  const handleContextCreateFolder = useCallback(() => {
    if (!contextMenu) return;
    const newName = "new_folder";
    useFileSyncStore.getState().createFolder(contextMenu.targetPath, newName);
    // Set up inline rename for the new folder
    const newPath = `${contextMenu.targetPath}/${newName}`;
    setRenamingPath(newPath);
    setRenameValue(newName);
    setContextMenu(null);
  }, [contextMenu]);

  /** Context menu: Create file */
  const handleContextCreateFile = useCallback(() => {
    if (!contextMenu) return;
    const newName = "new_file.sql";
    useFileSyncStore.getState().createFile(contextMenu.targetPath, newName);
    // Set up inline rename for the new file
    const newPath = `${contextMenu.targetPath}/${newName}`;
    setRenamingPath(newPath);
    setRenameValue(newName);
    setContextMenu(null);
  }, [contextMenu]);

  /** Context menu: Delete folder */
  const handleContextDeleteFolder = useCallback(() => {
    if (!contextMenu) return;
    useFileSyncStore.getState().deleteFolder(contextMenu.targetPath);
    setContextMenu(null);
  }, [contextMenu]);

  /** Context menu: Rename (start inline rename) */
  const handleContextRename = useCallback(() => {
    if (!contextMenu) return;
    const segments = contextMenu.targetPath.split("/");
    const currentName = segments[segments.length - 1];
    setRenamingPath(contextMenu.targetPath);
    setRenameValue(currentName);
    setContextMenu(null);
  }, [contextMenu]);

  /** Context menu: Delete file */
  const handleContextDeleteFile = useCallback(() => {
    if (!contextMenu) return;
    useFileSyncStore.getState().onFileDelete(contextMenu.targetPath);
    // If the deleted file was selected, clear selection
    if (selectedVirtualFile?.path === contextMenu.targetPath) {
      setSelectedVirtualFile(null);
    }
    setContextMenu(null);
  }, [contextMenu, selectedVirtualFile]);

  /** Context menu: Change file format */
  const handleContextChangeFormat = useCallback(
    (format: SupportedLanguage) => {
      if (!contextMenu) return;
      useFileSyncStore.getState().changeFileFormat(contextMenu.targetPath, format);
      setContextMenu(null);
    },
    [contextMenu],
  );

  /** Inline rename: confirm */
  const handleRenameConfirm = useCallback(() => {
    if (!renamingPath || !renameValue.trim()) {
      setRenamingPath(null);
      setRenameValue("");
      return;
    }
    useFileSyncStore.getState().renameItem(renamingPath, renameValue.trim());
    setRenamingPath(null);
    setRenameValue("");
  }, [renamingPath, renameValue]);

  /** Inline rename: cancel */
  const handleRenameCancel = useCallback(() => {
    setRenamingPath(null);
    setRenameValue("");
  }, []);

  // Auto-select file when a node's "Go to file" button is clicked
  // pendingFileNavigation carries the canvas nodeId to locate the matching VirtualFileNode
  useEffect(() => {
    if (!pendingFileNavigation) return;
    useWorkspaceStore.setState({ pendingFileNavigation: null });

    // Find VirtualFileNode whose nodeId matches, and accumulate its full path + parent folder id
    function findByNodeId(
      node: VirtualFileNode,
      nodeId: string,
      currentPath: string,
    ): { node: VirtualFileNode; path: string; parentFolderId: string | null } | null {
      const nodePath = currentPath ? `${currentPath}/${node.name}` : node.name;
      if (node.type === "file" && node.nodeId === nodeId) {
        return { node, path: nodePath, parentFolderId: null };
      }
      if (node.children) {
        for (const child of node.children) {
          const found = findByNodeId(child, nodeId, nodePath);
          if (found) {
            // If we found it directly under this node, record this node as the parent
            if (found.parentFolderId === null && node.type === "folder") {
              return { ...found, parentFolderId: node.id };
            }
            return found;
          }
        }
      }
      return null;
    }

    const result = findByNodeId(fileTree, pendingFileNavigation, "");
    if (!result) return;

    // Expand root + the parent pipeline folder that contains the file
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      next.add(`vfs:${fileTree.id}`);
      if (result.parentFolderId) next.add(`vfs:${result.parentFolderId}`);
      return next;
    });

    setSelectedVirtualFile({ node: result.node, path: result.path });
  }, [pendingFileNavigation, fileTree]);

  // Keep selected virtual file content in sync with file tree updates
  useEffect(() => {
    if (!selectedVirtualFile) return;
    // Find the node in the updated file tree by path
    const segments = selectedVirtualFile.path.split("/");
    let current: VirtualFileNode | undefined = fileTree;
    for (let i = 1; i < segments.length; i++) {
      if (!current || !current.children) { current = undefined; break; }
      current = current.children.find((child) => child.name === segments[i]);
    }
    if (current && current.type === "file") {
      setSelectedVirtualFile((prev) => prev ? { ...prev, node: current! } : null);
    } else {
      // File was deleted from the tree
      setSelectedVirtualFile(null);
    }
  }, [fileTree]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleFolder = (path: string) => {
    setExpandedFolders((prev: Set<string>) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  return (
    <div className="flex-1 flex overflow-hidden h-full pt-[52px]">
      {/* File tree sidebar */}
      <div className="w-60 border-r border-outline/40 bg-surface-container overflow-y-auto shrink-0 flex flex-col">
        {/* Header */}
        <div className="px-3 py-2.5 border-b border-outline/40 flex items-center justify-between">
          <span className="font-bold text-md text-on-surface">
            Project Files
          </span>
        </div>

        {/* Project Files — virtual file tree from useFileSyncStore */}
        <div className="flex-1 overflow-y-auto py-1">
          {fileTree.name !== "" ? (
            <VirtualFileTreeNode
              node={fileTree}
              depth={0}
              expandedFolders={expandedFolders}
              toggleFolder={toggleFolder}
              selectedVirtualFilePath={selectedVirtualFile?.path ?? null}
              onSelectVirtualFile={handleSelectVirtualFile}
              onDeleteVirtualFile={handleDeleteVirtualFile}
              buildNodePath={buildVirtualNodePath}
              onContextMenu={handleTreeContextMenu}
              renamingPath={renamingPath}
              renameValue={renameValue}
              onRenameValueChange={setRenameValue}
              onRenameConfirm={handleRenameConfirm}
              onRenameCancel={handleRenameCancel}
            />
          ) : (
            <p className="px-3 py-4 text-xs text-on-surface-variant text-center">No project initialized</p>
          )}
        </div>

        {/* Context menus */}
        {contextMenu && contextMenu.targetType === "folder" && (
          <FolderContextMenu
            position={contextMenu.position}
            onClose={handleCloseContextMenu}
            onCreateFolder={handleContextCreateFolder}
            onCreateFile={handleContextCreateFile}
            onDeleteFolder={handleContextDeleteFolder}
            onRename={handleContextRename}
          />
        )}
        {contextMenu && contextMenu.targetType === "file" && (
          <FileContextMenu
            position={contextMenu.position}
            onClose={handleCloseContextMenu}
            onRename={handleContextRename}
            onDelete={handleContextDeleteFile}
            onChangeFormat={handleContextChangeFormat}
          />
        )}
      </div>

      {/* File content pane */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {selectedVirtualFile ? (
          <>
            {/* Virtual file header */}
            <div className="flex items-center gap-2 px-4 py-2.5 border-b border-outline/40 bg-surface-container-low">
              <Icon
                name={selectedVirtualFile.node.extension === ".py" ? "terminal" : selectedVirtualFile.node.extension === ".sql" ? "code" : selectedVirtualFile.node.extension === ".json" ? "data_object" : "description"}
                size={14}
                className="text-on-surface-variant"
              />
              <span className="font-semibold text-xs text-on-surface">
                {selectedVirtualFile.node.name}
              </span>
              {selectedVirtualFile.node.languages ? (
                <div className="ml-auto">
                  <LanguageSelector />
                </div>
              ) : (
                <span className="font-medium text-xs text-on-surface-variant ml-auto">
                  {selectedVirtualFile.node.extension === ".py" ? "Python" : selectedVirtualFile.node.extension === ".sql" ? "SQL" : selectedVirtualFile.node.extension === ".json" ? "JSON" : "Markdown"}
                </span>
              )}
            </div>

            {/* Code editor for virtual file */}
            <div className="flex-1">
              <CodeEditor
                value={selectedVirtualFile.node.languages?.[selectedCodeLanguage] ?? selectedVirtualFile.node.content ?? ""}
                onChange={handleVirtualFileCodeChange}
                language={selectedVirtualFile.node.languages ? getMonacoLanguage(selectedCodeLanguage) : (selectedVirtualFile.node.extension === ".py" ? "python" : selectedVirtualFile.node.extension === ".sql" ? "sql" : selectedVirtualFile.node.extension === ".json" ? "json" : "markdown") as EditorLanguage}
                height="100%"
                className="border-0"
              />
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center">
              <Icon name="description" size={48} className="text-on-surface-variant/30 mx-auto mb-2" />
              <p className="text-sm text-on-surface-variant">Select a file to view its contents</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
