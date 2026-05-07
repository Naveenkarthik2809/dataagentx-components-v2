export type FileStatus = "untracked" | "added" | "modified" | "committed" | "deleted";

export interface VirtualFileNode {
  id: string;
  name: string;
  type: "folder" | "file";
  children?: VirtualFileNode[];
  content?: string;
  fileStatus: FileStatus;
  nodeId?: string;       // Links file back to canvas node (for node files)
  tabId?: string;        // Links folder back to pipeline tab
  extension?: string;    // .sql, .py, .json, .md
}

export interface MockCommit {
  hash: string;
  message: string;
  timestamp: string;
  files: string[];       // Staged file paths
  pushed: boolean;
}
