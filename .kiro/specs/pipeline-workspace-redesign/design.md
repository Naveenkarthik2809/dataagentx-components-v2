# Design Document: Pipeline Workspace Redesign

## Overview

This design covers a comprehensive redesign of the DataAgentX Pipeline Workspace, transforming it from a top-bar-driven node selection model into a canvas-triggered sidebar approach with Chrome-like tabs, resizable panels, dynamic schema-driven configuration, and per-node execution capabilities.

The redesign touches five major subsystems:
1. **Add Node Sidebar** — replaces the horizontal category bar with a slide-out panel triggered from the canvas
2. **DDL/Transaction Category** — introduces schema-change and transaction-control nodes
3. **Per-Node Execution** — enables running individual nodes with a results drawer
4. **Workspace Layout** — reorganizes the full workspace with top bar, tabs, chat, canvas, and config sidebar
5. **Dynamic Config Sidebar** — renders node configuration forms from JSON schemas stored in Zustand

All state flows through Zustand stores (`useWorkspaceStore` extended, plus tab management in `usePipelineBuilderStore`). The UI is built with React (Next.js App Router) and React Flow (`@xyflow/react`).

## Architecture

```mermaid
graph TD
    subgraph Layout
        TopBar[Top Bar]
        TabBar[Pipeline Tab Bar]
        Chat[AI Chat Panel - Left]
        Canvas[React Flow Canvas - Center]
        ConfigSidebar[Config Sidebar - Right]
        NodeRunDrawer[Node Run Drawer - Bottom]
    end

    subgraph State
        WS[useWorkspaceStore]
        PBS[usePipelineBuilderStore]
        MockData[node-configs-mock.ts]
    end

    subgraph Interactions
        AddBtn[Add Node Icon on Canvas]
        AddSidebar[Add Node Sidebar - Left Slide-out]
        RunBtn[Node Run Button]
    end

    TopBar --> TabBar
    TabBar --> Canvas
    AddBtn --> AddSidebar
    AddSidebar -->|addNode| WS
    Canvas --> WS
    ConfigSidebar --> WS
    RunBtn --> NodeRunDrawer
    NodeRunDrawer --> WS
    PBS -->|tab state| WS
    MockData -->|loaded on init| WS
    WS -->|schema for node type| ConfigSidebar
```

### Key Architectural Decisions

1. **Single mock data file** — All node config schemas and category/card metadata live in `frontend/lib/pipeline-workspace/mock/node-configs-mock.ts`. The Workspace Store loads this on initialization and serves it to all UI components. No component imports mock data directly.

2. **Schema-driven forms** — The Config Sidebar does not contain hardcoded form layouts. It reads a `NodeConfigSchema` from the store for the selected node's type and dynamically renders fields (text, select, multi-select, boolean, textarea, number, column-definition-list).

3. **Extended Workspace Store** — Rather than creating new stores, we extend `useWorkspaceStore` with: Add Node Sidebar state, node execution state, drawer sizes, and config schema access. Tab state lives in `usePipelineBuilderStore` (already manages pipeline switching).

4. **Resizable panels via drag handles** — Each resizable panel (AI chat, Config Sidebar, Node Run Drawer) stores its current size in the Workspace Store and respects min/max constraints plus a top-bar offset.

5. **React Flow integration unchanged** — The existing `react-flow-adapter.ts` pattern continues. New node types (DDL, transaction) get new React Flow node type mappings.

## Components and Interfaces

### Add Node Sidebar

```typescript
// Component: AddNodeSidebar
// Location: frontend/components/pipeline-workspace/add-node-sidebar.tsx
// Triggered by: canvas "+" icon button
// State: useWorkspaceStore.addNodeSidebarOpen

interface AddNodeSidebarProps {
  // No props — reads entirely from store
}

// Renders:
// - Search input (top)
// - Collapsible category headers
// - 2-column grid of NodeCards per expanded category
// - Close button / click-outside-to-close
```

### Node Card

```typescript
// Component: NodeCard
// Location: frontend/components/pipeline-workspace/node-card.tsx

interface NodeCardProps {
  nodeType: string;
  label: string;
  description: string;
  icon: string;
  onClick: () => void;
}
```

### Config Sidebar (Schema-Driven)

```typescript
// Component: DynamicConfigSidebar
// Location: frontend/components/pipeline-workspace/dynamic-config-sidebar.tsx

// Reads selectedNodeId from store
// Fetches NodeConfigSchema for that node's type from store
// Renders fields dynamically based on schema
// Updates node config in store on each field change
```

### Node Run Drawer

```typescript
// Component: NodeRunDrawer
// Location: frontend/components/pipeline-workspace/node-run-drawer.tsx

interface NodeRunDrawerState {
  nodeRunDrawerOpen: boolean;
  nodeRunDrawerHeight: number;
  nodeRunningNodeId: string | null;
  nodeRunStatus: 'idle' | 'running' | 'success' | 'error';
  nodeRunResult: NodeRunResult | null;
}

interface NodeRunResult {
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
  executionTimeMs: number;
  error?: string;
}
```

### Pipeline Tab Bar

```typescript
// Component: PipelineTabBar
// Location: frontend/components/pipeline-workspace/pipeline-tab-bar.tsx

interface PipelineTab {
  id: string;
  label: string;
  pipelineId: string | null; // null = new empty tab
  isActive: boolean;
  isDirty: boolean;
}
```

### Top Bar

```typescript
// Component: WorkspaceTopBar
// Location: frontend/components/pipeline-workspace/workspace-top-bar.tsx

// Renders: back button, pipeline name, branch selector, schemas button
// Below: ViewSwitch (file/graph) + PipelineTabBar
```

### Resizable Panel Wrapper

```typescript
// Component: ResizablePanel
// Location: frontend/components/pipeline-workspace/resizable-panel.tsx

interface ResizablePanelProps {
  direction: 'horizontal' | 'vertical';
  minSize: number;
  maxSize: number;
  currentSize: number;
  topOffset: number; // offset from top bar
  onResize: (newSize: number) => void;
  children: React.ReactNode;
}
```

## Data Models

### NodeConfigSchema

The central data model driving the dynamic Config Sidebar:

```typescript
// Location: frontend/lib/pipeline-workspace/types.ts (extended)

type ConfigFieldType =
  | 'text'
  | 'number'
  | 'select'
  | 'multi-select'
  | 'boolean'
  | 'textarea'
  | 'column-definition-list';

interface ConfigFieldValidation {
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  custom?: string; // validator function name
}

interface ConditionalVisibility {
  field: string;       // controlling field name
  operator: 'eq' | 'neq' | 'in' | 'notIn';
  value: unknown;      // value to compare against
}

interface ConfigField {
  name: string;
  type: ConfigFieldType;
  label: string;
  description?: string;
  defaultValue?: unknown;
  options?: Array<{ label: string; value: string }>; // for select/multi-select
  validation?: ConfigFieldValidation;
  visibleWhen?: ConditionalVisibility;
  order: number;
}

interface NodeConfigSchema {
  nodeType: string;
  label: string;
  fields: ConfigField[];
}
```

### Category and Card Metadata

```typescript
interface NodeCardMeta {
  nodeType: string;
  label: string;
  description: string;
  icon: string;
  defaultConfig: Record<string, unknown>;
}

interface NodeCategory {
  id: string;
  label: string;
  cards: NodeCardMeta[];
}
```

### Pipeline Tab

```typescript
interface PipelineTab {
  id: string;
  label: string;
  pipelineId: string | null;
  isActive: boolean;
  isDirty: boolean;
}
```

### Drawer/Panel Size State (added to WorkspaceStore)

```typescript
interface PanelSizes {
  aiChatWidth: number;        // left panel width in px
  configSidebarWidth: number; // right panel width in px
  nodeRunDrawerHeight: number; // bottom drawer height in px
}

// Constraints
const PANEL_CONSTRAINTS = {
  aiChat: { min: 240, max: 480 },
  configSidebar: { min: 280, max: 520 },
  nodeRunDrawer: { min: 150, max: 600 },
  topBarHeight: 48, // offset all panels must respect
};
```

### Extended NodeType (types.ts additions)

```typescript
// Add to existing NodeType union:
export type NodeType =
  | /* ...existing... */
  | "ddl"
  | "transaction"
  | "join"
  | "merge"
  | "filter"
  | "aggregate"
  | "logic"
  | "rules"
  | "import"
  | "custom";

export type DdlSubtype = "create-table" | "alter-table" | "drop-table";
export type TransactionSubtype = "begin" | "commit" | "rollback";
```

### Node Execution (per-node)

```typescript
interface NodeExecution {
  nodeId: string;
  status: 'idle' | 'running' | 'success' | 'error';
  result?: NodeRunResult;
  startedAt?: string;
  completedAt?: string;
}
```



## Error Handling

### Node Execution Errors

- **Network/timeout errors**: When per-node execution fails due to network issues, the Node Run Drawer displays a generic error message with a retry button. The store sets `nodeRunStatus: 'error'` and populates `nodeRunResult.error`.
- **Invalid config errors**: If a node's config is incomplete or invalid when Run is clicked, the system validates against the schema first and displays inline validation errors in the Config Sidebar without opening the drawer.
- **Concurrent execution**: Only one node can execute at a time. If execution is already in progress, the Run button is disabled on all other nodes.

### Schema Loading Errors

- **Missing schema**: If a node type has no registered schema (data corruption), the Config Sidebar displays a fallback message: "No configuration available for this node type."
- **Malformed schema**: If a schema fails validation on load, it is excluded from the store and logged to console. The node card still appears in the sidebar but the config form shows the fallback.

### Tab Management Errors

- **Canvas state loss prevention**: Before switching tabs, the current canvas state is always synced to the pipeline canvas map. If sync fails, the tab switch is blocked and an error toast is shown.
- **Empty state recovery**: If all tabs are somehow lost (state corruption), the store initializes with a single default empty tab.

### Panel Resize Errors

- **Invalid size values**: Any NaN, Infinity, or negative values passed to resize handlers are ignored (no state update).
- **Viewport overflow**: If the sum of all panel sizes exceeds viewport dimensions, panels are proportionally shrunk to fit.

### Search Errors

- **Empty results**: When search yields no results, the sidebar displays "No nodes match your search" with a suggestion to clear the filter.
- **Special characters**: Search input is treated as a plain string match (no regex interpretation) to prevent errors from special characters.


