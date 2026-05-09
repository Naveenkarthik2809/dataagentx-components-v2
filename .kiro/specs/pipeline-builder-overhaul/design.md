# Design Document: Pipeline Builder Overhaul

## Overview

This design overhauls the Pipeline Builder section of DataAgentX with five targeted changes:

1. A new **Builder Landing Page** at `/pipelines/builder` that shows a pipeline creation form and list before entering the canvas
2. Replacing the current modal-based node selection with a **right sidebar panel** opened from the top toolbar tabs
3. A **multi-step Source/Target connector picker** with breadcrumb navigation (Type → Source Location → Properties → Preview)
4. Renaming the "Model" tab to **"Semantic Models"** with a dedicated model browser
5. **Full pipeline canvas state wired with mock data** through a new `PipelineBuilderStore` Zustand slice

All changes use existing UI components (`WorkspaceModal`, `DataTable`, `StatusBadge`, `ConfirmDialog`, `Icon`), existing design tokens (MD3 + Tailwind), and introduce zero new npm packages. Dark mode compatibility is preserved by using only existing CSS custom properties and Tailwind utility classes.

## Architecture

### High-Level Component Flow

```mermaid
graph TD
    subgraph "Builder Route /pipelines/builder"
        A[BuilderPage] -->|no pipeline selected| B[BuilderLandingPage]
        A -->|pipeline selected| C[PipelineWorkspacePage]
    end

    B --> D[CreatePipelineForm]
    B --> E[PipelineListTable]
    E -->|Open| C
    D -->|Create| C

    C --> F[WorkspaceTopBar]
    C --> G[PipelineCanvas]
    C --> H[NodeSidebar - Right Panel]
    C --> I[InspectorPanel]

    F -->|tab click| H
    H -->|Source tab| J[SourceConnectorPicker]
    H -->|Transform tab| K[TransformPicker]
    H -->|Target tab| L[TargetConnectorPicker]
    H -->|Semantic Models tab| M[SemanticModelsPicker]

    J --> J1[Step 1: Type]
    J --> J2[Step 2: Source Location]
    J --> J3[Step 3: Properties]
    J --> J4[Step 4: Preview]
```

### State Management Architecture

```mermaid
graph LR
    subgraph "Zustand Stores"
        PBS[PipelineBuilderStore] -->|pipeline list, active pipeline| WS[WorkspaceStore]
        WS -->|nodes, connections, UI state| Canvas[PipelineCanvas]
    end

    PBS -->|data, loading, error| Landing[BuilderLandingPage]
    WS -->|sidebar state| Sidebar[NodeSidebar]
```

### Routing Strategy

The builder page at `frontend/app/(authenticated)/pipelines/builder/page.tsx` becomes a conditional renderer:

- **No active pipeline** → renders `BuilderLandingPage`
- **Active pipeline selected** → renders the existing `PipelineWorkspacePage` layout (topbar + canvas + inspector + runner)

This avoids creating new routes and preserves the existing URL structure. The `PipelineBuilderStore` holds a `currentPipelineId: string | null` that drives this conditional.

## Components and Interfaces

### New Components

#### 1. `BuilderLandingPage`
- **Path**: `frontend/components/pipeline-workspace/builder-landing-page.tsx`
- **Responsibility**: Renders the create form + pipeline list when no pipeline is active
- **Props**: None (reads from `PipelineBuilderStore`)
- **Children**: `CreatePipelineForm`, `PipelineListTable`

#### 2. `CreatePipelineForm`
- **Path**: Inline within `BuilderLandingPage` or extracted as needed
- **Fields**:
  - `project`: dropdown — "Healthcare Analytics", "Finance Ops", "Supply Chain", "Customer Data Platform"
  - `name`: text input
  - `type`: dropdown — ETL, ELT, Ingestion, Transformation, Streaming
  - `version`: text input, default "1.0"
  - `environment`: dropdown — DEV, STAGING, PROD
- **On submit**: Calls `PipelineBuilderStore.createPipeline()`, which adds to the list and sets `currentPipelineId`

#### 3. `PipelineListTable`
- **Path**: Inline within `BuilderLandingPage`
- **Uses**: `DataTable` component with TanStack Table columns
- **Columns**: Pipeline Name, Project, Type, Version, Environment, Status (via `StatusBadge`), Last Updated
- **Row actions**: "Open" button, "Delete" button (triggers `ConfirmDialog`)

#### 4. `NodeSidebar`
- **Path**: `frontend/components/pipeline-workspace/node-sidebar.tsx`
- **Responsibility**: Right sidebar panel for node selection, matching `InspectorPanel` layout pattern
- **Layout**: `w-80 border-l border-outline-variant bg-surface-container-lowest flex flex-col shrink-0`
- **Header**: Active tab title + close button
- **Body**: Renders content based on active toolbar tab (source picker, transform picker, target picker, semantic models picker)
- **Interaction with store**: Reads `sidebarTab` and `sidebarOpen` from `WorkspaceStore`

#### 5. `SourceConnectorPicker` (multi-step, rendered inside NodeSidebar)
- **Path**: `frontend/components/pipeline-workspace/source-connector-picker.tsx`
- **Steps**:
  1. **Type** — Connector grid grouped by category (Table, File, Semantic Models) with filter dropdown + search
  2. **Source Location** — Placeholder form (database tree browser for table connectors)
  3. **Properties** — Placeholder configuration form
  4. **Preview** — Summary + confirm
- **Breadcrumb**: Horizontal step indicator at top of sidebar content
- **Footer**: Cancel + Back + Next/Add Source buttons

#### 6. `TargetConnectorPicker`
- Same multi-step structure as `SourceConnectorPicker`, rendered when Target tab is active

#### 7. `TransformPicker`
- **Path**: Inline within `NodeSidebar` or extracted
- **Single-step**: Grid of transform operations (Deduplication, Null Handling, Join, PII Masking, Aggregation, Filter, Rename Columns, Type Cast, Pivot, Unpivot)
- **Reuses**: Same card layout pattern as existing `TransformSelectorModal`

#### 8. `SemanticModelsPicker`
- **Path**: Inline within `NodeSidebar` or extracted
- **Displays**: List of semantic models with name, version, status badge, entity count
- **Action**: "Add to Canvas" button per model

### Modified Components

#### `WorkspaceTopBar`
- **Changes**:
  - Rename "Model" button label to "SEMANTIC MODELS"
  - Tab click behavior: instead of opening modals (`setSourceModalOpen`, etc.), sets `sidebarTab` and `sidebarOpen` in store
  - Active tab gets visual highlight (e.g., `bg-primary text-on-primary`)
  - Clicking active tab again closes sidebar

#### `PipelineWorkspacePage` (builder `page.tsx`)
- **Changes**:
  - Wraps content in conditional: if `currentPipelineId` is null, render `BuilderLandingPage`; otherwise render workspace
  - Adds `NodeSidebar` alongside `InspectorPanel` in the main content flex row
  - Only one of `NodeSidebar` or `InspectorPanel` should be open at a time (opening one closes the other)

### Component Interaction Rules

- `NodeSidebar` and `InspectorPanel` are mutually exclusive — opening the sidebar closes the inspector and vice versa
- The sidebar closes automatically after a node is added to the canvas
- The sidebar uses the same width (`w-80`) and border pattern as `InspectorPanel`

## Data Models

### New Types

```typescript
// Pipeline list item for the landing page
interface PipelineListItem {
  id: string;
  name: string;
  project: string;
  type: "ETL" | "ELT" | "Ingestion" | "Transformation" | "Streaming";
  version: string;
  environment: "DEV" | "STAGING" | "PROD";
  status: "DRAFT" | "ACTIVE" | "DEPRECATED";
  lastUpdated: string; // ISO timestamp
  nodeCount: number;
  connectionCount: number;
}

// Form data for creating a new pipeline
interface CreatePipelineFormData {
  project: string;
  name: string;
  type: PipelineListItem["type"];
  version: string;
  environment: PipelineListItem["environment"];
}

// Connector definition for the type picker
interface ConnectorDef {
  id: string;
  name: string;
  icon: string;        // Material Symbols icon name
  category: "table" | "file" | "semantic-model";
}

// Semantic model for the models picker
interface SemanticModelDef {
  id: string;
  name: string;
  version: string;
  status: "ACTIVE" | "DRAFT";
  entityCount: number;
}

// Sidebar tab type
type SidebarTab = "source" | "transform" | "target" | "semantic-models" | "test" | "snapshot" | "browse";
```

### PipelineBuilderStore (new Zustand store)

```typescript
// Path: frontend/stores/pipeline-builder-store.ts

interface PipelineBuilderState {
  pipelines: PipelineListItem[];
  currentPipelineId: string | null;
  loading: boolean;
  error: string | null;
}

interface PipelineBuilderActions {
  loadPipelines: () => void;
  createPipeline: (data: CreatePipelineFormData) => string; // returns new ID
  deletePipeline: (id: string) => void;
  openPipeline: (id: string) => void;
  closePipeline: () => void;
}
```

### WorkspaceStore Extensions

New state fields added to the existing `WorkspaceStore`:

```typescript
// Added to WorkspaceState
sidebarOpen: boolean;
sidebarTab: SidebarTab | null;

// Added to WorkspaceActions
setSidebarTab: (tab: SidebarTab | null) => void;
closeSidebar: () => void;
```

When `setSidebarTab` is called:
- If the tab is the same as current and sidebar is open → close sidebar
- Otherwise → open sidebar with new tab, close inspector if open

### Mock Data Additions

New mock data added to `frontend/lib/pipeline-workspace/mock-data.ts`:

```typescript
// Mock pipeline list
export const mockPipelineList: PipelineListItem[] = [
  { id: "pl-1", name: "Customer ETL Pipeline", project: "Healthcare Analytics", type: "ETL", version: "2.4.1", environment: "PROD", status: "ACTIVE", lastUpdated: "2 hours ago", nodeCount: 7, connectionCount: 6 },
  { id: "pl-2", name: "Invoice Ingestion", project: "Finance Ops", type: "Ingestion", version: "1.1.0", environment: "DEV", status: "DRAFT", lastUpdated: "1 day ago", nodeCount: 3, connectionCount: 2 },
  { id: "pl-3", name: "Stock Sync", project: "Supply Chain", type: "ELT", version: "3.0.2", environment: "STAGING", status: "ACTIVE", lastUpdated: "3 hours ago", nodeCount: 5, connectionCount: 4 },
  { id: "pl-4", name: "User Identity Transform", project: "Customer Data Platform", type: "Transformation", version: "0.9.0", environment: "DEV", status: "DEPRECATED", lastUpdated: "5 days ago", nodeCount: 4, connectionCount: 3 },
  { id: "pl-5", name: "Claims Streaming", project: "Healthcare Analytics", type: "Streaming", version: "1.2.0", environment: "PROD", status: "ACTIVE", lastUpdated: "30 minutes ago", nodeCount: 6, connectionCount: 5 },
];

// Mock connectors
export const mockConnectors: ConnectorDef[] = [
  // Table connectors
  { id: "bigquery", name: "Bigquery", icon: "database", category: "table" },
  { id: "databricks-table", name: "Databricks", icon: "database", category: "table" },
  // ... (all 11 table connectors)
  // File connectors
  { id: "adls", name: "Adls", icon: "folder", category: "file" },
  // ... (all 9 file connectors)
  // Semantic model connectors
  { id: "sm-core-patient", name: "Core Patient Schema", icon: "view_in_ar", category: "semantic-model" },
  // ... (all 5 semantic model connectors)
];

// Mock semantic models
export const mockSemanticModels: SemanticModelDef[] = [
  { id: "sm-1", name: "Core Patient Schema", version: "V2.4.1", status: "ACTIVE", entityCount: 42 },
  { id: "sm-2", name: "Global Invoice", version: "V1.1.0", status: "DRAFT", entityCount: 18 },
  { id: "sm-3", name: "Inventory Ledger", version: "V3.0.2", status: "ACTIVE", entityCount: 31 },
  { id: "sm-4", name: "Customer Dimension", version: "V2.0.0", status: "ACTIVE", entityCount: 12 },
  { id: "sm-5", name: "Sales Fact", version: "V1.5.0", status: "ACTIVE", entityCount: 24 },
];
```

### StatusBadge Mapping

The existing `StatusBadge` component supports: `healthy`, `syncing`, `failed`, `running`, `stopped`, `pending`. For pipeline statuses:
- `ACTIVE` → map to `healthy`
- `DRAFT` → map to `pending`
- `DEPRECATED` → map to `stopped`

