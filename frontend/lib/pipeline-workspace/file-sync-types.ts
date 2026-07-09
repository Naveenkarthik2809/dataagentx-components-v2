export type FileStatus = "untracked" | "added" | "modified" | "committed" | "deleted";

export interface LanguageMap {
  sql: string;
  python: string;
  yaml: string;
  json: string;
  snowsql: string;
}

export type SupportedLanguage = keyof LanguageMap;

export interface VirtualFileNode {
  id: string;
  name: string;
  type: "folder" | "file";
  children?: VirtualFileNode[];
  content?: string;
  languages?: LanguageMap;
  fileStatus: FileStatus;
  nodeId?: string;       // Links file back to canvas node (for node files)
  tabId?: string;        // Links folder back to pipeline tab
  extension?: string;    // .sql, .py, .yaml, .json, .snowsql
}

export interface MockCommit {
  hash: string;
  message: string;
  timestamp: string;
  files: string[];       // Staged file paths
  pushed: boolean;
}
