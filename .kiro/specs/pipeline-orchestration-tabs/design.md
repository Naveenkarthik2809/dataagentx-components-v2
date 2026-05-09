# Design Document: Pipeline Orchestration Tabs

## Overview

This feature extends the pipeline builder workspace with pipeline type differentiation (Orchestration vs Transformation), a virtual file system mirroring the pipeline structure, and a mock Git workflow. It builds on the existing `usePipelineBuilderStore` and `useWorkspaceStore` Zustand stores, adding a new `File_Sync_Store` slice for virtual file system management and bidirectional sync between the canvas and file tree views.

The architecture follows the existing pattern of Zustand stores with cross-store communication via `getState()` and `setState()` calls, and introduces a sync-lock mechanism to prevent infinite update loops in the bidirectional sync layer.

## Architecture

```mermaid
graph TD
    subgraph UI Layer
        TabBar[PipelineTabBar]
        Modal[CreatePipelineModal]
        Canvas[React Flow Canvas]
        FileTree[FileTreeView]
        CommitDialog[CommitDialog]
        ConfigSidebar[Dynamic Config Sidebar]
    end

    subgraph State Layer
        PBStore[usePipelineBuilderStore]
        WSStore[useWorkspaceStore]
        FSStore[useFileSyncStore]
    end

    subgraph Data Flow
        SyncEngine[Bidirectional Sync Engine]
    end

    TabBar --> PBStore
    Modal --> PBStore
    Canvas --> WSStore
    FileTree --> FSStore
    CommitDialog --> FSStore
    ConfigSidebar --> WSStore

    PBStore -->|tab lifecycle| FSStore
    WSStore -->|canvas mutations| SyncEngine
    FSStore -->|file mutations| SyncEngine
    SyncEngine -->|update files| FSStore
    SyncEngine -->|update nodes| WSStore
```

### Key Design Decisions

1. **Separate File Sync Store**: Rather than bloating the existing stores, a new `useFileSyncStore` manages the virtual file system, Git mock state, and sync logic. This keeps concerns separated and allows independent testing.

2. **Sync Lock Pattern**: A `syncLock` flag in the File Sync Store prevents infinite loops. When a canvas change triggers a file update, the lock is set so the file update doesn't trigger a canvas update back.

3. **Pipeline Type on Tab**: The `pipelineType` field lives on the `PipelineTab` interface (in `usePipelineBuilderStore`), not on the workspace store, because it's tab-level metadata that persists across tab switches.

4. **Node-to-File Derivation**: File names are derived deterministically from node labels using a pure function (`toFileName`), making the mapping predictable and testable.

## Components and Interfaces

### New Components

| Component | Location | Purpose |
|-----------|----------|---------|
| `CreatePipelineModal` | `components/pipeline-workspace/CreatePipelineModal.tsx` | Modal for pipeline name + type input |
| `CommitDialog` | `components/pipeline-workspace/CommitDialog.tsx` | Git commit/push workflow dialog |
| `PipelineTypeIndicator` | `components/pipeline-workspace/PipelineTypeIndicator.tsx` | Badge/icon showing pipeline type on tabs |

### Modified Components

| Component | Changes |
|-----------|---------|
| `PipelineTabBar` | Add (+) opens modal instead of directly creating tab; double-click for inline rename; type indicator per tab |
| `FileTreeView` | Renders from `useFileSyncStore` state; shows Git status indicators |
| Workspace Top Bar | "Publish" button triggers commit dialog |
| Dynamic Config Sidebar | "Run Transformation" node shows transformation pipeline select |

### Store Interfaces

#### Extended `PipelineTab` Interface

```typescript
export interface PipelineTab {
  id: string;
  label: string;
  pipelineId: string | null;
  pipelineType: "orchestration" | "transformation";
  isActive: boolean;
  isDirty: boolean;
}
```

#### Extended `CreatePipelineFormData`

```typescript
export interface CreatePipelineFormData {
  name: string;
  pipelineType: "orchestration" | "transformation";
}
```

#### New: `useFileSyncStore` Interface

```typescript
interface FileSyncState {
  projectName: string;
  fileTree: VirtualFileNode;
  commitHistory: MockCommit[];
  syncLock: boolean;
}

interface FileSyncActions {
  initializeProject: (projectName: string) => void;
  addPipelineFolder: (tabId: string, name: string) => void;
  renamePipelineFolder: (tabId: string, newName: string) => void;
  removePipelineFolder: (tabId: string) => void;
  addNodeFile: (tabId: string, node: CanvasNode, templateMode: TemplateMode) => void;
  removeNodeFile: (tabId: string, nodeId: string) => void;
  renameNodeFile: (tabId: string, nodeId: string, newLabel: string, templateMode: TemplateMode) => void;
  updateNodeFileContent: (tabId: string, nodeId: string, config: NodeConfig) => void;
  reorderNodeFiles: (tabId: string, nodes: CanvasNode[]) => void;
  updateReadme: (tabs: PipelineTab[]) => void;
  // Git mock
  stageFile: (filePath: string) => void;
  stageAll: () => void;
  unstageFile: (filePath: string) => void;
  commit: (message: string) => void;
  push: () => void;
  // Reverse sync (file → canvas)
  onFileEdit: (filePath: string, content: string) => void;
  onFileDelete: (filePath: string) => void;
  onFileRename: (oldPath: string, newPath: string) => void;
  // Sync lock
  withSyncLock: (fn: () => void) => void;
}
```

#### New: `RunTransformationNode` Config Extension

```typescript
// Added to NodeConfig interface
export interface NodeConfig {
  // ... existing fields
  transformationPipelineId?: string;  // ID of the transformation pipeline tab to run
}
```

## Data Models

### VirtualFileNode

```typescript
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
```

### MockCommit

```typescript
export interface MockCommit {
  hash: string;
  message: string;
  timestamp: string;
  files: string[];       // Staged file paths
  pushed: boolean;
}
```

### File Tree Structure Example

```
My first project/
├── .d.ai/
│   ├── config.json
│   └── README.md
├── README.md
├── customer-etl/           (orchestration pipeline folder)
│   ├── start.sql
│   ├── extract-customers.sql
│   └── load-warehouse.sql
└── transform-addresses/    (transformation pipeline folder)
    ├── start.sql
    └── normalize-address.sql
```

### Node-to-File Name Derivation

```typescript
export function toFileName(label: string, templateMode: TemplateMode): string {
  const base = label.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
  const ext = templateMode === "python" ? ".py" : ".sql";
  return `${base}${ext}`;
}

export function fromFileName(fileName: string): string {
  // Remove extension, replace hyphens with spaces, title case
  const withoutExt = fileName.replace(/\.(sql|py)$/, "");
  return withoutExt.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
```

### Transformation Pipeline Selector

```typescript
// In usePipelineBuilderStore
getTransformationPipelines: () => {
  return get().tabs.filter((t) => t.pipelineType === "transformation");
}
```

### Bidirectional Sync Flow

```mermaid
sequenceDiagram
    participant Canvas as React Flow Canvas
    participant WS as WorkspaceStore
    participant Sync as SyncEngine
    participant FS as FileSyncStore
    participant FT as FileTreeView

    Note over Canvas,FT: Canvas → File Tree (forward sync)
    Canvas->>WS: addNode / removeNode / updateConfig
    WS->>Sync: onChange (subscribed)
    Sync->>Sync: Check syncLock (must be false)
    Sync->>FS: withSyncLock(() => addNodeFile/removeNodeFile/...)
    FS->>FT: Re-render

    Note over Canvas,FT: File Tree → Canvas (reverse sync)
    FT->>FS: onFileEdit / onFileDelete / onFileRename
    FS->>Sync: propagate change
    Sync->>Sync: Check syncLock (must be false)
    Sync->>WS: withSyncLock(() => updateNodeConfig/removeNode/...)
    WS->>Canvas: Re-render
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Pipeline creation preserves type and initializes correctly

*For any* valid pipeline name (non-empty string) and pipeline type ("orchestration" or "transformation"), creating a pipeline via the store SHALL result in a new tab with matching name and type, the workspace store initialized with exactly one Start node (type "start", nodeMode "output-only"), and the workspace pipelineName matching the input name.

**Validates: Requirements 1.2, 2.5, 3.1, 3.3**

### Property 2: Transformation pipeline selector accuracy

*For any* set of pipeline tabs with arbitrary pipeline types, the transformation pipeline selector SHALL return exactly those tabs where `pipelineType === "transformation"`, with each option having `label === tab.label` and `value === tab.id`.

**Validates: Requirements 1.3, 6.2, 6.3**

### Property 3: Pipeline rename propagation

*For any* valid non-empty pipeline name, confirming an inline rename SHALL update both the Pipeline_Tab label in the builder store and the pipelineName in the workspace store to match the new name.

**Validates: Requirements 4.2, 4.3**

### Property 4: Tab switch round-trip preserves canvas state

*For any* canvas state (set of nodes and connections) on a pipeline tab, switching to a different tab and then switching back SHALL restore the original nodes and connections exactly.

**Validates: Requirements 5.1, 5.3**

### Property 5: Tab close removes canvas state

*For any* pipeline tab, after closing it, the `pipelineCanvasMap` SHALL NOT contain an entry keyed by that tab's canvas key (pipelineId or tab id).

**Validates: Requirements 5.4**

### Property 6: Node-to-file naming derivation

*For any* node label string and template mode ("sql" or "python"), the derived file name SHALL equal the label lowercased with spaces replaced by hyphens, non-alphanumeric characters removed, and the appropriate extension appended (`.sql` or `.py`).

**Validates: Requirements 9.2**

### Property 7: Node file ordering matches position.x

*For any* set of nodes with distinct x-positions in a pipeline folder, the Node_Files SHALL be ordered by ascending `position.x` of their corresponding canvas nodes.

**Validates: Requirements 9.5**

### Property 8: Canvas-to-file-tree sync

*For any* canvas node operation (add, remove, label update, or config update), the virtual file tree SHALL reflect the corresponding file operation (create, delete, rename, or content update) in the active pipeline folder.

**Validates: Requirements 9.1, 9.3, 9.4, 9.6, 12.1**

### Property 9: Tab-to-folder sync

*For any* pipeline tab lifecycle operation (create, rename, or delete), the virtual file tree SHALL contain a folder matching the tab's current label after creation/rename, or no folder for that tab after deletion.

**Validates: Requirements 8.3, 8.4, 8.5**

### Property 10: README reflects current pipeline tabs

*For any* set of pipeline tabs in the project, the root `README.md` content SHALL contain the project name as a heading and list all current pipeline tab names.

**Validates: Requirements 10.2, 10.3**

### Property 11: Commit object integrity

*For any* non-empty commit message and non-empty set of staged file paths, recording a commit SHALL produce a commit object containing the message, a timestamp, the staged file paths, and a non-empty hash string, and the commit history length SHALL increase by one.

**Validates: Requirements 11.4, 11.6**

### Property 12: Commit status transitions

*For any* set of files with status "modified" or "added" that are staged and committed, their status SHALL transition to "committed" after the commit operation.

**Validates: Requirements 11.5, 11.7**

### Property 13: File-to-canvas reverse sync

*For any* file tree mutation (file content edit, file deletion, or file rename), the corresponding canvas node SHALL reflect the change: config updated from parsed content, node removed with connections, or node label updated respectively.

**Validates: Requirements 12.2, 12.3, 12.4**

### Property 14: Sync lock prevents infinite loops

*For any* change initiated from one direction (canvas → file tree OR file tree → canvas), the sync lock SHALL prevent the propagated change from triggering a reverse propagation back to the originating store.

**Validates: Requirements 12.7**

## Error Handling

| Scenario | Handling |
|----------|----------|
| Empty pipeline name on create | Modal disables confirm button; store rejects empty names |
| Empty name on inline rename | Reverts to previous name (Requirement 4.4) |
| Duplicate pipeline names | Allowed — tabs are identified by ID, not name |
| Node file name collision | Append numeric suffix (e.g., `start-2.sql`) if a file with the same derived name exists |
| Invalid file content on reverse sync | Log warning, skip config update, mark file as "modified" with error indicator |
| Sync lock stuck | Auto-release after synchronous operation completes (no async in sync path) |
| No transformation pipelines for Run Transformation node | Select field disabled with placeholder "No transformation pipelines available" |
| Commit with no staged files | Commit button disabled |
| Commit with empty message | Commit button disabled |

## Testing Strategy

### Property-Based Tests (using `fast-check`)

Each correctness property above maps to a property-based test with minimum 100 iterations. The tests target the pure logic layer (store actions, file name derivation, sync logic) without rendering React components.

**Library**: `fast-check` (already compatible with the project's Vitest setup)

**Configuration**:
- Minimum 100 iterations per property test
- Each test tagged with: `Feature: pipeline-orchestration-tabs, Property {N}: {title}`

**Test file**: `frontend/stores/__tests__/pipeline-orchestration-tabs.pbt.test.ts`

Key generators:
- `arbPipelineName`: Non-empty alphanumeric strings with spaces
- `arbPipelineType`: `fc.constantFrom("orchestration", "transformation")`
- `arbCanvasNode`: Random nodes with valid types, positions, labels
- `arbCanvasState`: Arrays of nodes and connections forming valid DAGs
- `arbTemplateMode`: `fc.constantFrom("sql", "python")`

### Unit Tests (example-based)

**Test file**: `frontend/stores/__tests__/pipeline-orchestration-tabs.test.ts`

Cover:
- Modal UI behavior (open/close, default values, validation)
- Tab bar rendering with type indicators
- Inline rename interaction (double-click, Enter, Escape)
- Run Transformation node config sidebar rendering
- Git commit dialog UI states
- File tree rendering with status indicators
- Edge cases: empty name revert, no transformation pipelines placeholder

### Integration Tests

Cover:
- Auto-sync debounce timing (300ms)
- Reactive subscription between stores
- FileTreeView re-rendering on state changes
- Full commit → push workflow end-to-end
