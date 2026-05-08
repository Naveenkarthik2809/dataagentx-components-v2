# Design Document: Pipeline Realtime Zustand Architecture

## Overview

This design converts the DataAgentX pipeline builder from a partially-mocked architecture to a fully realtime Zustand-driven system. The existing `useWorkspaceStore` (Pipeline_Store), `useFileSyncStore` (File_Sync_Store), and `usePipelineBuilderStore` (Pipeline_Builder_Store) are extended to support:

1. **Multi-language code generation** — Each node produces code in SQL, Python, YAML, JSON, and SnowSQL simultaneously, stored in a `languages` map per file entry.
2. **Bidirectional sync with loop prevention** — Forward sync (canvas → files) and reverse sync (files → canvas) use a `syncLock` boolean to prevent infinite update loops.
3. **Language selector in the code editor** — A dropdown in the editor header switches between language variants without data loss.
4. **Context menus for file/folder operations** — Right-click menus on the file tree provide create, rename, delete, and format-change operations.
5. **Publish sidebar replacing modal** — The `CommitDialog` modal is replaced with a sliding right panel that also transitions pipeline status from Draft to Active.
6. **Start node exclusion** — Nodes with `type === "start"` produce no files.

The system uses Zustand 5.x (already installed) with React 19 and Next.js 16. The existing `@xyflow/react` (React Flow) canvas, Monaco editor (`@monaco-editor/react`), and `fast-check` (for property-based testing) are all already in the project dependencies.

## Architecture

### High-Level Data Flow

```mermaid
graph LR
    subgraph Pipeline_Store
        A[nodes / connections / isDraft]
    end
    subgraph File_Sync_Store
        B[fileTree / languages map / staging]
    end
    subgraph Pipeline_Builder_Store
        C[tabs / pipelineCanvasMap]
    end

    A -->|Forward Sync| B
    B -->|Reverse Sync| A
    A -->|Auto-save| C
    C -->|Tab switch restore| A

    B -->|syncLock guards| A
    A -->|syncLock guards| B
```

### Sync Lock Mechanism

The existing `syncLock` boolean in `File_Sync_Store` prevents infinite loops:

1. **Forward Sync** (canvas → files): When `useWorkspaceStore` nodes change, the forward sync subscriber detects diffs and calls `File_Sync_Store` actions wrapped in `withSyncLock`. The file sync store checks `syncLock` before propagating back.
2. **Reverse Sync** (files → canvas): When a file is edited/deleted/renamed, the `File_Sync_Store` calls `useWorkspaceStore` actions wrapped in its own `withSyncLock`. The forward sync subscriber checks `syncLock` and skips if active.

This is already implemented in `forward-sync.ts` and `file-sync-store.ts`. The design extends it to handle multi-language content and context menu operations.

### Store Responsibilities

| Store | Responsibility | Key State |
|-------|---------------|-----------|
| `useWorkspaceStore` (Pipeline_Store) | Canvas state, node CRUD, execution, UI state, pipeline status | `nodes`, `connections`, `isDraft`, `viewMode`, `selectedNodeIds` |
| `useFileSyncStore` (File_Sync_Store) | Virtual file system, multi-language content, git staging/commit, bidirectional sync | `fileTree`, `stagedFiles`, `commitHistory`, `syncLock` |
| `usePipelineBuilderStore` (Pipeline_Builder_Store) | Pipeline list, tabs, per-tab canvas persistence | `tabs`, `pipelineCanvasMap`, `currentPipelineId` |

## Components and Interfaces

### 1. Extended VirtualFileNode Interface

```typescript
// file-sync-types.ts — Extended
export interface VirtualFileNode {
  id: string;
  name: string;
  type: "folder" | "file";
  children?: VirtualFileNode[];
  content?: string;                    // Primary content (selected language)
  languages?: LanguageMap;             // Multi-language code content
  fileStatus: FileStatus;
  nodeId?: string;                     // Links file to canvas node
  tabId?: string;                      // Links folder to pipeline tab
  extension?: string;                  // .sql, .py, .yaml, .json, .snowsql
}

export interface LanguageMap {
  sql: string;
  python: string;
  yaml: string;
  json: string;
  snowsql: string;
}

export type SupportedLanguage = keyof LanguageMap;
```

### 2. Multi-Language Code Generation Engine

The existing `config-code-engine.ts` is extended with new generator functions:

```typescript
// config-code-engine.ts — Extended exports
export function generateAllLanguages(node: CanvasNode): LanguageMap;
export function generateSQL(node: CanvasNode): string;
export function generatePython(node: CanvasNode): string;
export function generateYAML(node: CanvasNode): string;
export function generateJSON(node: CanvasNode): string;
export function generateSnowSQL(node: CanvasNode): string;
```

Each generator produces contextually appropriate code based on the node's `type` and `config`. For example, a deduplication transform node generates:
- **SQL**: `ROW_NUMBER() OVER (PARTITION BY ...)` pattern
- **Python**: `df.drop_duplicates(...)` pattern
- **YAML**: Declarative transform spec
- **JSON**: Configuration object representation
- **SnowSQL**: Snowflake-specific SQL with `QUALIFY` clause

### 3. Forward Sync Extension

The existing `initForwardSync()` is extended to call `generateAllLanguages()` for each added/updated node and store the full `LanguageMap` in the file entry:

```typescript
// forward-sync.ts — Extended behavior
// On node add: generate all 5 language variants, store in file entry
// On config change: regenerate all 5 variants, update file entry
// On label change: rename file, preserve language content
// Skip nodes where node.type === "start"
```

### 4. Language Selector Component

```typescript
// LanguageSelector component props
interface LanguageSelectorProps {
  selectedLanguage: SupportedLanguage;
  onLanguageChange: (lang: SupportedLanguage) => void;
}
```

The selected language is persisted in `useWorkspaceStore` as a new state field `selectedCodeLanguage: SupportedLanguage` so it survives file switches and tab changes.

### 5. File Context Menu

```typescript
interface FileContextMenuState {
  position: { x: number; y: number };
  targetType: "file" | "folder";
  targetPath: string;
  targetNodeId?: string;
}

// Context menu actions for folders
type FolderAction = "create-folder" | "create-file" | "delete-folder" | "rename";

// Context menu actions for files
type FileAction = "rename" | "delete" | "change-format";
```

### 6. Publish Sidebar Component

```typescript
interface PublishSidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

// Replaces CommitDialog modal with a sliding panel
// On "Commit & Push": commits staged files AND sets isDraft = false
```

### 7. Updated Pipeline_Store State

```typescript
// New fields added to WorkspaceState
interface WorkspaceStateExtensions {
  selectedCodeLanguage: SupportedLanguage;  // Persisted language preference
  publishSidebarOpen: boolean;              // Publish panel visibility
}

// New actions
interface WorkspaceActionsExtensions {
  setSelectedCodeLanguage: (lang: SupportedLanguage) => void;
  setPublishSidebarOpen: (open: boolean) => void;
}
```

### 8. Updated File_Sync_Store Actions

```typescript
// New/modified actions in FileSyncActions
interface FileSyncActionsExtensions {
  // Modified: now generates all 5 language variants
  addNodeFile: (tabId: string, nodeId: string, label: string, nodeType: NodeType, config: NodeConfig) => void;
  // Modified: regenerates all language variants
  updateNodeFileContent: (tabId: string, nodeId: string, languages: LanguageMap) => void;
  // New: context menu operations
  createFolder: (parentPath: string, name: string) => void;
  createFile: (parentPath: string, name: string) => void;
  deleteFolder: (path: string) => void;
  renameItem: (path: string, newName: string) => void;
  changeFileFormat: (path: string, newFormat: SupportedLanguage) => void;
}
```

## Data Models

### LanguageMap

```typescript
interface LanguageMap {
  sql: string;
  python: string;
  yaml: string;
  json: string;
  snowsql: string;
}
```

Each file entry linked to a node stores all five language representations. The `content` field on `VirtualFileNode` reflects the currently selected language for display purposes.

### File Tree Structure (Example)

```
project-root/
├── .d.ai/
│   ├── config.json
│   └── README.md
├── Pipeline Tab Name/
│   ├── src_users.sql          (languages: {sql, python, yaml, json, snowsql})
│   ├── stg_deduplicate.sql    (languages: {sql, python, yaml, json, snowsql})
│   └── mart_customers.sql     (languages: {sql, python, yaml, json, snowsql})
└── README.md
```

Note: The Start node does NOT produce any file entry.

### Pipeline Status Transition

```typescript
type PipelineStatus = "Draft" | "Active";

// State machine:
// Draft → Active (on Commit & Push via Publish Sidebar)
// Active → Draft (on any subsequent canvas mutation)
```

### Context Menu Event Model

```typescript
interface ContextMenuEvent {
  type: "file-tree-context";
  position: { x: number; y: number };
  target: {
    type: "file" | "folder";
    path: string;
    nodeId?: string;       // Present if file is linked to a canvas node
    virtualFileNode: VirtualFileNode;
  };
}
```

### Monaco Editor Language Mapping

| SupportedLanguage | Monaco Language ID | File Extension |
|---|---|---|
| `sql` | `sql` | `.sql` |
| `python` | `python` | `.py` |
| `yaml` | `yaml` | `.yaml` |
| `json` | `json` | `.json` |
| `snowsql` | `sql` | `.snowsql` |

SnowSQL uses the `sql` Monaco language mode since it's a SQL dialect.


## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Forward sync propagates all node mutations to file tree

*For any* sequence of node mutations (add, remove, label change, config change) applied to the Pipeline_Store, the File_Sync_Store SHALL reflect the corresponding file operations (file created, file removed, file renamed, content updated) after each mutation completes.

**Validates: Requirements 1.1, 1.2, 1.3, 1.4, 2.2, 8.4**

### Property 2: All five language variants are generated for file-producing nodes

*For any* node of type source, source-table, transform, model, or exposure with any valid configuration, the File_Sync_Store SHALL store a `languages` map containing non-empty strings for all five keys: `sql`, `python`, `yaml`, `json`, and `snowsql`.

**Validates: Requirements 2.1, 2.5**

### Property 3: Language switching preserves all language content

*For any* file entry with a populated `languages` map, switching the selected language from language A to language B and back to language A SHALL return the identical content that was present before the switch — no language variant content is lost or mutated by the switch operation.

**Validates: Requirements 2.4, 3.2**

### Property 4: Start node produces no files

*For any* pipeline containing one or more nodes where `node.type === "start"`, the File_Sync_Store SHALL contain zero file entries with a `nodeId` matching any start node's ID, regardless of the start node's label or configuration.

**Validates: Requirements 4.1, 4.2**

### Property 5: Code generation round-trip preserves node configuration

*For any* valid node configuration, generating SQL code from that configuration and then parsing the generated SQL back into a configuration SHALL produce a configuration object that is equivalent to the original (for all parseable fields).

**Validates: Requirements 3.5**

### Property 6: Creating a folder or file adds it as a child of the target parent

*For any* existing folder in the file tree, calling `createFolder` or `createFile` with that folder's path SHALL result in the folder's `children` array containing a new entry with the specified name and correct type, and the total child count SHALL increase by exactly one.

**Validates: Requirements 5.2, 5.3**

### Property 7: Folder deletion removes the folder, all descendants, and linked nodes

*For any* folder in the file tree, deleting that folder SHALL remove it from its parent's children, remove all nested files and subfolders, AND for every file within that folder (recursively) that has a `nodeId`, the corresponding node SHALL be removed from the Pipeline_Store.

**Validates: Requirements 5.4, 5.6**

### Property 8: File rename propagates to linked node label via reverse sync

*For any* file in the file tree that has a `nodeId` link, renaming that file to a new valid name SHALL update the corresponding node's `label` in the Pipeline_Store to match the derived label from the new file name.

**Validates: Requirements 6.2**

### Property 9: File deletion removes linked node via reverse sync

*For any* file in the file tree that has a `nodeId` link, deleting that file SHALL remove the corresponding node from the Pipeline_Store's `nodes` array.

**Validates: Requirements 6.3**

### Property 10: File format change updates extension and regenerates content

*For any* file in the file tree and any target format from {sql, python, yaml, json, snowsql}, changing the file's format SHALL update the file extension to the corresponding value (.sql, .py, .yaml, .json, .snowsql) AND the file's content SHALL be the generated code for that language from the linked node's configuration.

**Validates: Requirements 6.4, 6.5**

### Property 11: Commit & Push transitions pipeline status from Draft to Active

*For any* set of staged files (non-empty) and any non-empty commit message, executing "Commit & Push" SHALL result in `isDraft` being set to `false` in the Pipeline_Store, all staged files having `fileStatus: "committed"`, and the commit appearing in the commit history.

**Validates: Requirements 7.3**

### Property 12: Reverse sync completes without infinite loops

*For any* file edit or deletion operation triggered via the File_Sync_Store's reverse sync actions (`onFileEdit`, `onFileDelete`, `onFileRename`), the `syncLock` SHALL return to `false` after the operation completes, and the total number of store state updates SHALL be bounded (no infinite subscription cycles).

**Validates: Requirements 8.5**

### Property 13: Tab switch preserves canvas state round-trip

*For any* canvas state (nodes and connections) in the active tab, switching to a different tab and switching back SHALL restore the exact same nodes array and connections array (deep equality).

**Validates: Requirements 8.7**

## Error Handling

### Sync Errors

| Error Scenario | Handling Strategy |
|---|---|
| Forward sync encounters a node with no valid type | Skip the node, log a warning to console. Do not create a file entry. |
| Reverse sync parse failure (invalid code) | Do not update the node config. Keep the previous valid config. Show a parse error indicator in the editor gutter. |
| Sync lock stuck (e.g., exception during locked operation) | The `withSyncLock` wrapper uses try/finally to always release the lock. If somehow stuck, a 5-second timeout resets `syncLock` to `false`. |
| File tree path not found during context menu operation | Show a toast notification "File not found" and refresh the file tree from store state. |
| Duplicate file/folder name on create | Append a numeric suffix (e.g., `new_folder_1`, `new_folder_2`) to avoid collisions. |

### Code Generation Errors

| Error Scenario | Handling Strategy |
|---|---|
| Node config missing required fields for code generation | Generate a placeholder comment (e.g., `-- TODO: Configure node`) for that language variant. |
| Unknown node type passed to generator | Return a generic stub with a comment indicating the node type is unsupported. |
| SnowSQL generation for non-Snowflake runtime | Still generate SnowSQL content (it's informational), but mark it with a comment noting it won't execute on the current runtime. |

### Context Menu Errors

| Error Scenario | Handling Strategy |
|---|---|
| Delete folder with unsaved changes | Show a confirmation dialog before proceeding. |
| Rename to invalid characters | Sanitize the name (replace invalid chars with underscores) and show a toast. |
| Change format when node config is empty | Generate a minimal template for the target format. |

### Publish Sidebar Errors

| Error Scenario | Handling Strategy |
|---|---|
| Commit with no staged files | Disable the "Commit & Push" button. |
| Commit with empty message | Disable the "Commit & Push" button. |
| Push failure (future API integration) | Show error toast, keep files in committed-but-not-pushed state. |

## Testing Strategy

### Property-Based Tests (fast-check)

The project already has `fast-check` v4.7.0 installed. Each correctness property maps to a single property-based test with a minimum of 100 iterations.

**Library**: `fast-check` (already in devDependencies)
**Runner**: `vitest` (already configured)
**Minimum iterations**: 100 per property test

Each property test is tagged with a comment referencing the design property:
```typescript
// Feature: pipeline-realtime-zustand, Property 1: Forward sync propagates all node mutations to file tree
```

**Property tests to implement:**

1. Forward sync mutation propagation (Property 1)
2. Five-language generation completeness (Property 2)
3. Language switch content preservation (Property 3)
4. Start node file exclusion (Property 4)
5. Code generation/parse round-trip (Property 5)
6. Create folder/file child addition (Property 6)
7. Folder deletion cascade (Property 7)
8. File rename → node label sync (Property 8)
9. File delete → node removal (Property 9)
10. Format change extension/content update (Property 10)
11. Commit & Push status transition (Property 11)
12. Sync lock release guarantee (Property 12)
13. Tab switch state round-trip (Property 13)

### Unit Tests (vitest)

Unit tests cover specific examples, edge cases, and integration points:

- **Code generators**: Verify each generator (SQL, Python, YAML, JSON, SnowSQL) produces expected output for specific transform types (deduplication, filter, join, etc.)
- **Context menu rendering**: Verify correct menu items appear for files vs folders
- **Publish sidebar**: Verify UI state transitions (open/close, button disabled states)
- **Monaco language mapping**: Verify correct language IDs for each SupportedLanguage
- **Start node edge cases**: Verify start nodes with various configs still produce no files
- **File name sanitization**: Verify special characters are handled in file/folder names

### Integration Tests

- **Full forward sync flow**: Add a node via the workspace store, verify the file tree updates end-to-end
- **Full reverse sync flow**: Edit a file via the file sync store, verify the canvas node updates
- **Tab persistence flow**: Create nodes, switch tabs, switch back, verify state
- **Publish flow**: Stage files, commit, verify status transition and commit history

### Test File Organization

```
frontend/stores/__tests__/
├── file-sync-store.property.test.ts      (Properties 2, 3, 4, 6, 7, 8, 9, 10, 11, 12)
├── forward-sync.property.test.ts         (Property 1)
├── code-generation.property.test.ts      (Property 5)
├── pipeline-builder-store.property.test.ts (Property 13)
└── ... (existing unit tests)
```
