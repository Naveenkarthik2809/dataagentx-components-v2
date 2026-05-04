# Design Document: Next-Gen Pipeline Builder

## Overview

The Next-Gen Pipeline Builder is a comprehensive overhaul of the DataAgentX visual ETL/ELT pipeline workspace. The core change replaces the custom canvas implementation (`pipeline-canvas.tsx`, `canvas-node.tsx`) with React Flow (`@xyflow/react`), delivering production-grade pan, zoom, minimap, edge rendering, and node interaction. The feature extends the type system with two new first-class node types (`semantic-model`, `domain-model`), introduces a config-to-code engine with dual-sync between visual config and generated files, adds a three-environment runtime model with pre-run validation, and enriches the workspace with context menus, an enhanced virtual object builder, column mapping drawer, and pipeline runner panel.

All data flows through Zustand stores using mock data generators — no backend calls. The Stitch Brutalist Design System (Alabaster/Obsidian) is applied throughout, using the existing CSS custom property tokens from `globals.css`.

### Key Design Decisions

| Decision | Rationale |
|---|---|
| Replace custom canvas with React Flow | The current `pipeline-canvas.tsx` manually implements pan, zoom, edge SVG, minimap, drag-to-connect, and node positioning. React Flow provides all of this out of the box with better performance, accessibility, and extensibility. |
| Extend `NodeType` union (not replace) | Adding `"semantic-model" \| "domain-model"` to the existing union preserves backward compatibility with all existing node handling code. |
| Keep Zustand as sole state manager | The existing `workspace-store.ts` and `pipeline-builder-store.ts` pattern is well-established. React Flow's internal state is bridged via `onNodesChange`/`onEdgesChange` callbacks that sync to the Zustand store. |
| Mock data in `frontend/lib/pipeline-workspace/mock/` | Follows the existing pattern where `pipeline-builder-mock.ts` already lives. New mock generators for domain models, execution data, and selection-driven data go in the same directory. |
| Config-to-code as pure functions | Code generation and parsing are pure functions (config → string, string → config), making them testable with property-based tests for round-trip correctness. |
| Three-environment model with validator | Environment validation is a pure function that takes a list of nodes and a runtime type, returning a validation result. This keeps it testable and decoupled from UI. |

---

## Architecture

### High-Level Architecture Diagram

```mermaid
graph TB
    subgraph "Next.js App Router"
        Page["pipelines/builder/page.tsx"]
    end

    subgraph "Component Layer"
        TopBar["WorkspaceTopBar"]
        Canvas["ReactFlowCanvas"]
        Inspector["InspectorPanel"]
        Sidebar["NodeSidebar"]
        Runner["PipelineRunner"]
        CtxMenu["ContextMenu"]
        ColMapper["ColumnMapper"]
        DestSel["DestinationSelector"]
    end

    subgraph "Custom React Flow Nodes"
        SrcNode["SourceNode"]
        TransNode["TransformNode"]
        ModelNode["ModelNode"]
        VONode["VirtualObjectNode"]
        SemNode["SemanticModelNode"]
        DomNode["DomainModelNode"]
        TestNode["TestNode"]
        SnapNode["SnapshotNode"]
        ExpNode["ExposureNode"]
    end

    subgraph "Custom React Flow Edges"
        PipeEdge["PipelineEdge"]
    end

    subgraph "State Layer (Zustand)"
        WS["WorkspaceStore"]
        PBS["PipelineBuilderStore"]
    end

    subgraph "Engine Layer"
        CCE["ConfigCodeEngine"]
        EV["EnvironmentValidator"]
    end

    subgraph "Mock Data Layer"
        MockSvc["MockDataService"]
        MockGen["Mock Generators"]
        MockExec["Mock Execution"]
    end

    Page --> TopBar
    Page --> Canvas
    Page --> Inspector
    Page --> Sidebar
    Page --> Runner
    Page --> CtxMenu
    Page --> ColMapper
    Page --> DestSel

    Canvas --> SrcNode
    Canvas --> TransNode
    Canvas --> ModelNode
    Canvas --> VONode
    Canvas --> SemNode
    Canvas --> DomNode
    Canvas --> TestNode
    Canvas --> SnapNode
    Canvas --> ExpNode
    Canvas --> PipeEdge

    TopBar --> WS
    Canvas --> WS
    Inspector --> WS
    Sidebar --> WS
    Runner --> WS
    CtxMenu --> WS
    ColMapper --> WS

    WS --> CCE
    WS --> EV
    WS --> MockSvc
    MockSvc --> MockGen
    MockSvc --> MockExec
    PBS --> WS
```

### Data Flow

1. **User interaction** → React Flow event handlers → Zustand `WorkspaceStore` actions
2. **Store updates** → React Flow controlled state (`nodes`, `edges`) re-renders canvas
3. **Node config changes** → `ConfigCodeEngine.generate()` → updates `FileTreeView`
4. **Code file edits** → `ConfigCodeEngine.parse()` → updates node config in store
5. **Run/Dry-run** → `EnvironmentValidator.validate()` → if valid → `MockExecution` simulation
6. **Mock data** → `MockDataService` provides selection-driven data to `InspectorPanel`

---

## Components and Interfaces

### React Flow Integration

The custom canvas (`pipeline-canvas.tsx`) and node component (`canvas-node.tsx`) are replaced with a React Flow-based canvas. The React Flow instance is controlled — nodes and edges are derived from the Zustand store.

#### ReactFlowCanvas Component

```typescript
// frontend/components/pipeline-workspace/react-flow-canvas.tsx

interface ReactFlowCanvasProps {
  // No props — reads from WorkspaceStore
}

// Responsibilities:
// - Renders <ReactFlow> with controlled nodes/edges from store
// - Converts CanvasNode[] → Node[] and CanvasConnection[] → Edge[]
// - Handles onNodesChange, onEdgesChange, onConnect callbacks
// - Implements onDrop for drag-from-palette
// - Renders MiniMap, Controls, Background from @xyflow/react
// - Manages context menu state via onNodeContextMenu / onPaneContextMenu
```

#### Node Type → React Flow Node Type Mapping

| Pipeline NodeType | React Flow `type` string | Custom Component |
|---|---|---|
| `source` | `"pipelineSource"` | `SourceFlowNode` |
| `source-table` | `"pipelineSourceTable"` | `SourceTableFlowNode` |
| `transform` | `"pipelineTransform"` | `TransformFlowNode` |
| `model` | `"pipelineModel"` | `ModelFlowNode` |
| `virtual-object` | `"pipelineVirtualObject"` | `VirtualObjectFlowNode` |
| `test` | `"pipelineTest"` | `TestFlowNode` |
| `snapshot` | `"pipelineSnapshot"` | `SnapshotFlowNode` |
| `exposure` | `"pipelineExposure"` | `ExposureFlowNode` |
| `semantic-model` | `"pipelineSemanticModel"` | `SemanticModelFlowNode` |
| `domain-model` | `"pipelineDomainModel"` | `DomainModelFlowNode` |

#### Custom Node Component Interface

Each custom node component receives React Flow's `NodeProps` with our `CanvasNode` data:

```typescript
// frontend/components/pipeline-workspace/flow-nodes/types.ts

import type { NodeProps } from "@xyflow/react";
import type { CanvasNode } from "@/lib/pipeline-workspace/types";

export type PipelineNodeData = {
  canvasNode: CanvasNode;
};

export type PipelineNodeProps = NodeProps<PipelineNodeData>;
```

Each custom node renders:
- Left/right `<Handle>` components based on `nodeMode`
- Node body with icon, label, subtype label (matching existing `canvas-node.tsx` styling)
- Selection ring when `selected`
- Delete button on hover
- Brutalist shadow and border-left color per node type

#### Custom Edge Component

```typescript
// frontend/components/pipeline-workspace/flow-edges/pipeline-edge.tsx

// Renders curved bezier path with directional arrow marker
// Highlights when source or target node is selected
// Click-to-delete with invisible wider hit area (matching current behavior)
```

#### React Flow ↔ Zustand Bridge

```typescript
// Conversion functions in workspace-store.ts or a dedicated adapter

function canvasNodesToFlowNodes(nodes: CanvasNode[]): Node<PipelineNodeData>[];
function canvasConnectionsToFlowEdges(connections: CanvasConnection[]): Edge[];
function flowNodeChangesToCanvasUpdates(changes: NodeChange[]): Partial<WorkspaceState>;
function flowEdgeChangesToCanvasUpdates(changes: EdgeChange[]): Partial<WorkspaceState>;
```

The `onConnect` handler calls `addConnection` with cycle detection (existing `wouldCreateCycle` function is preserved).

### Context Menu System

```typescript
// frontend/components/pipeline-workspace/context-menu.tsx

interface ContextMenuProps {
  position: { x: number; y: number };
  type: "node" | "canvas";
  nodeId?: string;
  onClose: () => void;
}

// Node context menu items:
// - Configure (opens inspector)
// - Duplicate (copies node with offset + new ID)
// - Delete (removes node + connections)
// - Disconnect All (removes all connections to/from node)
// - View Code (opens code tab in inspector)

// Canvas context menu items:
// - Add Source Node
// - Add Transform Node
// - Add Target Node
// - Paste
// - Select All
// - Reset View
```

The context menu is triggered by React Flow's `onNodeContextMenu` and `onPaneContextMenu` events. It renders as a portal-based absolutely positioned div at the click coordinates.

### Node Palette (Extended)

The existing `NodeSidebar` is extended with two new tabs:

```typescript
// Updated SidebarTab type
export type SidebarTab =
  | "source"
  | "transform"
  | "target"
  | "semantic-models"
  | "domain-models"    // NEW
  | "test"
  | "snapshot"
  | "browse";
```

A new `DomainModelsPicker` component is added:

```typescript
// frontend/components/pipeline-workspace/domain-models-picker.tsx

// - Lists domain models from domainModels mock generator
// - Filterable by IndustryCategory
// - Search by name
// - Each item is draggable onto the canvas
// - Displays: name, industry, entity count, version
```

### Inspector Panel Extensions

The existing `InspectorPanel` is extended to handle `semantic-model` and `domain-model` node types:

- **Semantic Model Node**: Displays entities, source tables, version info from mock data
- **Domain Model Node**: Displays entities (with source tables), events (with trigger logic), rules (with conditions), semantic models

### Virtual Object Builder

The existing `VirtualObjectBuilder` (inline in `inspector-panel.tsx`) is preserved and enhanced:
- Collapsible Fields section with add/edit/remove field mappings
- Collapsible Joins section with add/edit/remove join definitions
- Collapsible SQL Preview section with auto-generated SQL
- Inline editing forms for existing rows
- Validation: empty alias or no source field disables add; no from-key or to-key disables join add
- All state persisted to `voFields`, `voJoins`, `voSqlPreview` in node config

### Column Mapping Drawer

The existing `ColumnMapper` component is preserved with its full feature set:
- Modal overlay with source columns and destination dropdowns
- Per-column toggle (mapped/unmapped)
- Stats bar (mapped count / unmapped count)
- Load type selector (append, overwrite, incremental)
- Apply/Cancel with draft-then-apply pattern
- Unique destination constraint (no duplicate destination mappings)
- Directional arrow indicators

### Pipeline Runner

The existing `PipelineRunner` component is preserved and enhanced:
- Collapsible bottom panel with drag-to-resize handle
- Dry-run and full-run mode indicators
- Phase progression: initialization → configuration → preparing → setting-up → starting → running → completed
- Task status sidebar with auto-selection of running task
- Progress bar (completed tasks / total tasks)
- Elapsed time counter
- Stop execution control
- **New for full-run**: Live Logs tab with timestamped, tag-colored log lines (INFO, SUCC, WARN, ERR, DBT)
- **New for full-run**: Log filter input
- **New for full-run**: Metrics tab (rows extracted, transformed, loaded, per-step duration)
- Keyboard-accessible resize via arrow keys on drag handle

---

## Data Models

### Extended Type System

The `NodeType` union is extended with two new types:

```typescript
// frontend/lib/pipeline-workspace/types.ts

export type NodeType =
  | "source"
  | "source-table"
  | "transform"
  | "model"
  | "virtual-object"
  | "test"
  | "snapshot"
  | "exposure"
  | "semantic-model"    // NEW
  | "domain-model";     // NEW
```

### Extended NodeConfig

```typescript
export interface NodeConfig {
  // ... existing fields preserved ...

  // Semantic Model (NEW)
  semanticModelId?: string;
  semanticModelName?: string;
  semanticModelVersion?: string;
  semanticModelEntities?: Array<{
    id: string;
    name: string;
    description: string;
    sourceTables: Array<{ name: string; databaseType: string; columnCount: number }>;
  }>;

  // Domain Model (NEW)
  domainModelId?: string;
  domainModelName?: string;
  domainModelIndustry?: string;
  domainModelVersion?: string;
  domainModelEntities?: Array<{
    id: string;
    name: string;
    description: string;
    sourceTables: Array<{ name: string; databaseType: string; columnCount: number }>;
  }>;
  domainModelEvents?: Array<{
    id: string;
    name: string;
    classification: string;
    description: string;
  }>;
  domainModelRules?: Array<{
    id: string;
    name: string;
    description: string;
    priority: number;
  }>;
  domainModelSemanticModels?: Array<{
    id: string;
    name: string;
    type: string;
    description: string;
  }>;
}
```

### Runtime Environment Types

```typescript
// frontend/lib/pipeline-workspace/types.ts

export type RuntimeEnvironment = "databricks" | "snowflake" | "dataagentx-runtime";

export interface RuntimeConfig {
  type: RuntimeEnvironment;
  label: string;
  icon: string;
  supportedLanguages: TemplateMode[];
}

export const RUNTIME_CONFIGS: Record<RuntimeEnvironment, RuntimeConfig> = {
  databricks: {
    type: "databricks",
    label: "Databricks",
    icon: "database",
    supportedLanguages: ["sql"],
  },
  snowflake: {
    type: "snowflake",
    label: "Snowflake",
    icon: "ac_unit",
    supportedLanguages: ["sql"],
  },
  "dataagentx-runtime": {
    type: "dataagentx-runtime",
    label: "DataAgentX Runtime",
    icon: "memory",
    supportedLanguages: ["sql", "python"],
  },
};
```

### Environment Validation Types

```typescript
export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
}

export interface ValidationError {
  nodeId: string;
  nodeName: string;
  message: string;
}
```

### Config-to-Code Engine Types

```typescript
export interface CodeGenerationResult {
  code: string;
  language: TemplateMode;
  fileName: string;
}

export interface CodeParseResult {
  config: Partial<NodeConfig>;
  parseErrors: string[];
}
```

### Execution Log Types (New for Full-Run)

```typescript
export type LogTag = "INFO" | "SUCC" | "WARN" | "ERR" | "DBT";

export interface LogLine {
  timestamp: string;
  tag: LogTag;
  message: string;
  taskId: string;
}

export interface ExecutionMetrics {
  rowsExtracted: number;
  rowsTransformed: number;
  rowsLoaded: number;
  stepDurations: Array<{ step: string; durationMs: number }>;
}
```

### Store Extensions

The `WorkspaceStore` interface is extended with:

```typescript
interface WorkspaceState {
  // ... existing fields ...

  // Runtime environment (NEW)
  runtimeEnvironment: RuntimeEnvironment;

  // Context menu (NEW)
  contextMenu: {
    open: boolean;
    position: { x: number; y: number };
    type: "node" | "canvas";
    nodeId?: string;
  } | null;

  // Execution logs (NEW — for full-run)
  executionLogs: LogLine[];
  executionMetrics: ExecutionMetrics | null;
  logFilter: string;
}

interface WorkspaceActions {
  // ... existing actions ...

  // Runtime environment (NEW)
  setRuntimeEnvironment: (env: RuntimeEnvironment) => void;

  // Context menu (NEW)
  openContextMenu: (position: { x: number; y: number }, type: "node" | "canvas", nodeId?: string) => void;
  closeContextMenu: () => void;

  // Node operations (NEW)
  duplicateNode: (nodeId: string) => string;
  disconnectAllFromNode: (nodeId: string) => void;
  selectAllNodes: () => void;

  // Execution logs (NEW)
  appendLog: (log: LogLine) => void;
  setLogFilter: (filter: string) => void;
  setExecutionMetrics: (metrics: ExecutionMetrics) => void;
}
```

### Mock Data Service Architecture

```typescript
// frontend/lib/pipeline-workspace/mock/mock-data-service.ts

export interface MockDataService {
  // Source selection-driven data
  getConnectors(): ConnectorDef[];
  getDatabases(): DatabaseSchema[];
  getTableColumns(database: string, schema: string, table: string): ColumnDef[];
  getSampleRows(database: string, schema: string, table: string): Record<string, unknown>[];

  // Semantic models
  getSemanticModels(): SemanticModelDef[];
  getSemanticModelDetail(id: string): SemanticModelDetail;

  // Domain models
  getDomainModels(industry?: IndustryCategory): DomainModel[];
  getDomainModelDetail(id: string): DomainModel;

  // Transform preview
  getTransformPreview(config: NodeConfig): Record<string, unknown>[];

  // Execution
  createExecution(mode: "run" | "dry-run"): PipelineExecution;
  generateLogs(taskId: string): LogLine[];
  generateMetrics(): ExecutionMetrics;
}
```

### File/Folder Structure

```
frontend/
├── components/pipeline-workspace/
│   ├── react-flow-canvas.tsx          # NEW — React Flow canvas (replaces pipeline-canvas.tsx)
│   ├── context-menu.tsx               # NEW — Context menu component
│   ├── domain-models-picker.tsx       # NEW — Domain models sidebar picker
│   ├── flow-nodes/                    # NEW — Custom React Flow node components
│   │   ├── types.ts                   # Shared node prop types
│   │   ├── source-flow-node.tsx
│   │   ├── source-table-flow-node.tsx
│   │   ├── transform-flow-node.tsx
│   │   ├── model-flow-node.tsx
│   │   ├── virtual-object-flow-node.tsx
│   │   ├── test-flow-node.tsx
│   │   ├── snapshot-flow-node.tsx
│   │   ├── exposure-flow-node.tsx
│   │   ├── semantic-model-flow-node.tsx
│   │   └── domain-model-flow-node.tsx
│   ├── flow-edges/                    # NEW — Custom React Flow edge components
│   │   └── pipeline-edge.tsx
│   ├── inspector-panel.tsx            # MODIFIED — Add semantic-model + domain-model tabs
│   ├── node-sidebar.tsx               # MODIFIED — Add domain-models tab
│   ├── workspace-topbar.tsx           # MODIFIED — Add runtime env selector
│   ├── pipeline-runner.tsx            # MODIFIED — Add logs tab, metrics tab, log filter
│   ├── column-mapper.tsx              # PRESERVED
│   ├── destination-selector.tsx       # PRESERVED
│   ├── file-tree-view.tsx             # PRESERVED
│   ├── transformation-builder.tsx     # PRESERVED
│   ├── source-connector-picker.tsx    # PRESERVED
│   ├── target-connector-picker.tsx    # PRESERVED
│   ├── semantic-models-picker.tsx     # PRESERVED
│   ├── onboarding-overlay.tsx         # PRESERVED
│   ├── builder-landing-page.tsx       # PRESERVED
│   ├── pipeline-canvas.tsx            # DEPRECATED — replaced by react-flow-canvas.tsx
│   └── canvas-node.tsx                # DEPRECATED — replaced by flow-nodes/
├── lib/pipeline-workspace/
│   ├── types.ts                       # MODIFIED — Extended NodeType, NodeConfig, new types
│   ├── workspace-store.ts             # MODIFIED — Runtime env, context menu, logs, React Flow bridge
│   ├── config-code-engine.ts          # NEW — Code generation + parsing (pure functions)
│   ├── environment-validator.ts       # NEW — Pre-run validation (pure function)
│   ├── react-flow-adapter.ts          # NEW — CanvasNode ↔ React Flow Node converters
│   ├── mock-data.ts                   # PRESERVED
│   └── mock/
│       ├── pipeline-builder-mock.ts   # PRESERVED
│       ├── mock-data-service.ts       # NEW — Centralized mock data service
│       ├── mock-domain-models.ts      # NEW — Domain model mock data for pipeline context
│       ├── mock-semantic-models.ts    # NEW — Semantic model detail mock data
│       ├── mock-execution-data.ts     # NEW — Execution logs + metrics generators
│       └── mock-selection-data.ts     # NEW — Selection-driven column/row data
├── stores/
│   └── pipeline-builder-store.ts      # PRESERVED
└── app/(authenticated)/pipelines/
    └── builder/
        └── page.tsx                   # MODIFIED — Swap PipelineCanvas → ReactFlowCanvas
```

