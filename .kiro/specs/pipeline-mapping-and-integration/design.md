# Design Document: Pipeline Mapping and Integration

## Overview

This design covers four interconnected changes to the pipeline workspace:

1. A standalone **Mapping node** in the "Join & Parse" category for explicit 1-to-1 column mapping
2. **Backend persistence** of pipeline creation via the existing Pipeline API
3. **Node-level variable bindings** replacing project-level variable storage
4. **Orchestration pipeline flow** supporting all required node types with connection validation

The architecture leverages existing patterns: Zustand stores for state, the `NodeConfig` interface for node configuration, the `ColumnMapper` modal for mapping UI, and the FastAPI backend for persistence.

---

## Architecture

### Component Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│  Frontend (Next.js / TypeScript / Zustand)                      │
│                                                                 │
│  ┌──────────────┐   ┌──────────────────┐   ┌───────────────┐  │
│  │ Add Node     │   │ Mapping Node     │   │ Variable      │  │
│  │ Sidebar      │──▶│ Config Panel     │   │ Panel (Node)  │  │
│  │ (join-parse) │   │ (schema select + │   │               │  │
│  └──────────────┘   │  column mapper)  │   └───────────────┘  │
│                      └──────────────────┘                       │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │ Pipeline Builder Store                                    │  │
│  │ - createPipeline() → POST /pipelines                     │  │
│  │ - stores backend-assigned ID                              │  │
│  └──────────────────────────────────────────────────────────┘  │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │ Workspace Store                                           │  │
│  │ - nodes[] with NodeConfig (mapping config, var bindings) │  │
│  │ - connection validation logic                             │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼ HTTP
┌─────────────────────────────────────────────────────────────────┐
│  Backend (FastAPI / SQLAlchemy / PostgreSQL)                     │
│                                                                 │
│  ┌──────────────┐   ┌──────────────┐   ┌───────────────────┐  │
│  │ POST         │   │ GET          │   │ Pipeline Model    │  │
│  │ /pipelines   │   │ /pipelines   │   │ (drafts JSONB)    │  │
│  │              │   │ ?project_id  │   │                   │  │
│  └──────────────┘   │ &type=transf │   └───────────────────┘  │
│                      └──────────────┘                           │
└─────────────────────────────────────────────────────────────────┘
```

---

## Components and Interfaces

### 1. Mapping Node Registration

**Location:** `frontend/lib/pipeline-workspace/mock/node-configs-mock.ts`

Add a new card to the `join-parse` category:

```typescript
{
  nodeType: "transform",
  label: "Mapping",
  description: "1-to-1 column mapping between source and target schemas",
  icon: "swap_horiz",
  defaultConfig: {
    transformType: "mapping" as TransformSubtype,
    nodeMode: "input-output",
    mappingConfig: {
      sourceSchema: null,
      targetSchema: null,
      mappings: [],
    },
  },
}
```

The Mapping node uses `nodeType: "transform"` with a new `transformType: "mapping"` to fit within the existing transform infrastructure while being visually distinct in the sidebar.

**NodeConfig Extension:**

```typescript
// In types.ts — extend NodeConfig
export interface MappingEntry {
  sourceColumn: string;
  sourceType: string;
  targetColumn: string;
  targetType: string;
}

export interface MappingConfig {
  sourceSchema: string | null;
  targetSchema: string | null;
  mappings: MappingEntry[];
}

// Add to NodeConfig interface:
mappingConfig?: MappingConfig;
```

### 2. Mapping Node Configuration Panel

**Location:** `frontend/components/pipeline-workspace/mapping-node-config.tsx`

The panel provides:
- A **source schema selector** dropdown (populated from schema discovery or connected source nodes)
- A **target schema selector** dropdown (populated from schema discovery or runtime schemas)
- A **column mapping grid** showing source columns on the left, target columns on the right, with drag-drop or dropdown-based 1-to-1 assignment

**Key behaviors:**
- Selecting a schema fetches its columns via `useSchemaDiscoveryStore`
- Mappings are stored in `node.config.mappingConfig.mappings[]`
- The config is independent of canvas connections — schemas are selected manually within the panel
- Enforces 1-to-1 constraint: mapping a source that's already mapped replaces the old mapping; mapping to a target that's already mapped replaces the old source

**Mapping Logic (pure function):**

```typescript
export function applyMapping(
  currentMappings: MappingEntry[],
  sourceColumn: string,
  sourceType: string,
  targetColumn: string,
  targetType: string
): MappingEntry[] {
  // Remove any existing mapping for this source OR this target
  const filtered = currentMappings.filter(
    (m) => m.sourceColumn !== sourceColumn && m.targetColumn !== targetColumn
  );
  // Add the new mapping
  return [...filtered, { sourceColumn, sourceType, targetColumn, targetType }];
}
```

### 3. Source Config Wizard Modification

**Location:** `frontend/components/pipeline-workspace/source-config-wizard.tsx`

Remove Stage 3 ("Target & Mapping") from the wizard flow. The wizard stages become:

```typescript
const STAGES: WizardStage[] = [
  { id: 1, label: "Configure Auth", icon: "lock" },
  { id: 2, label: "Discover Schemas", icon: "schema" },
  { id: 3, label: "Preview", icon: "preview" },
];
```

The `handleSave` function is updated to persist only:
- `authConfig` — connection credentials
- `selectedTables` — chosen tables
- `columns` — selected columns from those tables
- `configComplete` — wizard completion flag

All target table selection, column mapping, and `mappedColumnCount` fields are removed from the save logic.

### 4. Pipeline Creation Backend Persistence

**Location:** `frontend/stores/pipeline-builder-store.ts` (already implemented)

The existing `createPipeline` action already:
1. Calls `POST /pipelines` with `pipeline_type` and `pipeline_project_id`
2. Stores the backend-assigned ID in local state on success
3. Sets an error state on failure

No changes needed to the store logic. The design confirms the existing implementation satisfies Requirements 4.1–4.4.

**API Contract (existing):**

```typescript
// Request
POST /pipelines
{
  name: string;
  pipeline_type: "orchestration" | "transformation";
  pipeline_project_id: string; // UUID
  environment: "DEV" | "STAGING" | "PROD";
  status: "draft";
  drafts: PipelineDraft[];
}

// Response (201)
{
  id: string; // backend-assigned UUID
  workspace_id: string;
  pipeline_project_id: string;
  pipeline_type: string;
  // ... full PipelineResponse
}
```

### 5. Run Transformation Node — Project Scoping

**Location:** `frontend/components/pipeline-workspace/run-transformation-config.tsx`

When the Run Transformation node config panel opens:

```typescript
// Fetch only transformation pipelines from the same project
const { data: pipelines } = usePipelinesStore();
const currentProjectId = usePipelineBuilderStore((s) => {
  const currentId = s.currentPipelineId;
  const pipeline = s.pipelines.find((p) => p.id === currentId);
  return pipeline?.pipelineProjectId;
});

const transformationPipelines = pipelines.filter(
  (p) => p.pipelineType === "transformation" && p.pipelineProjectId === currentProjectId
);
```

The dropdown renders `transformationPipelines`. If empty, shows: "No transformation pipelines available in this project."

### 6. Node-Level Variable Bindings

**Data Model Extension:**

```typescript
// In types.ts — extend NodeConfig
export interface NodeVariableBinding {
  columnName: string;
  variableName: string;
}

// Add to NodeConfig interface:
variableBindings?: NodeVariableBinding[];
```

Variable bindings are stored per-node in `node.config.variableBindings[]`. Each binding is a `(columnName, variableName)` pair — the `nodeId` is implicit from the node that owns the config.

**Variable Panel Refactor:**

The existing `VariablePanel` component is refactored from project-level to node-level:

```typescript
interface NodeVariablePanelProps {
  nodeId: string;
}

export function NodeVariablePanel({ nodeId }: NodeVariablePanelProps) {
  const node = useWorkspaceStore((s) => s.nodes.find((n) => n.id === nodeId));
  const updateNodeConfig = useWorkspaceStore((s) => s.updateNodeConfig);

  const bindings = node?.config.variableBindings ?? [];

  const addBinding = (columnName: string, variableName: string) => {
    const updated = [...bindings, { columnName, variableName }];
    updateNodeConfig(nodeId, { variableBindings: updated });
  };

  const removeBinding = (columnName: string) => {
    const updated = bindings.filter((b) => b.columnName !== columnName);
    updateNodeConfig(nodeId, { variableBindings: updated });
  };

  // ... render bindings for this node only
}
```

The panel is accessible from the node's configuration sidebar (e.g., as a tab or collapsible section).

### 7. Orchestration Pipeline Node Support & Connection Validation

**Supported Node Types:**

| Node Type | NodeType Value | Category |
|-----------|---------------|----------|
| Create Table | `"ddl"` (subtype: `"create-table"`) | DDL |
| Connector | `"source"` | Source/Target |
| Mapping | `"transform"` (transformType: `"mapping"`) | Join & Parse |
| Run Transformation | `"custom"` (action: `"run-transformation"`) | Custom |
| Load | `"destination"` | Source/Target |
| Custom Script | `"custom"` | Custom |
| Transformation | `"transform"` / `"transform-pipeline"` | Transform |

**Connection Validation:**

```typescript
export interface ConnectionRule {
  sourceTypes: NodeType[];
  targetTypes: NodeType[];
}

const COMPATIBLE_CONNECTIONS: ConnectionRule[] = [
  { sourceTypes: ["start"], targetTypes: ["source", "ddl", "custom", "transform", "logic"] },
  { sourceTypes: ["source", "source-table"], targetTypes: ["transform", "join", "merge", "filter", "aggregate", "destination", "custom", "logic"] },
  { sourceTypes: ["ddl"], targetTypes: ["source", "transform", "custom", "destination", "logic"] },
  { sourceTypes: ["transform", "transform-pipeline"], targetTypes: ["transform", "destination", "custom", "join", "merge", "filter", "aggregate", "logic", "test", "snapshot"] },
  { sourceTypes: ["join", "merge", "filter", "aggregate"], targetTypes: ["transform", "destination", "custom", "logic"] },
  { sourceTypes: ["custom"], targetTypes: ["transform", "destination", "custom", "logic", "source"] },
  { sourceTypes: ["logic"], targetTypes: ["source", "ddl", "transform", "custom", "destination", "logic"] },
  { sourceTypes: ["destination"], targetTypes: ["logic", "custom"] },
];

export function isConnectionValid(sourceType: NodeType, targetType: NodeType): boolean {
  return COMPATIBLE_CONNECTIONS.some(
    (rule) => rule.sourceTypes.includes(sourceType) && rule.targetTypes.includes(targetType)
  );
}
```

The workspace store's `addConnection` method calls `isConnectionValid` before creating a connection. Invalid connections are rejected with a toast notification.

---

## Data Models

### NodeConfig Additions (Frontend)

```typescript
// Added to existing NodeConfig interface in types.ts

// Mapping node
mappingConfig?: MappingConfig;

// Variable bindings (all node types)
variableBindings?: NodeVariableBinding[];
```

### MappingConfig Interface

```typescript
export interface MappingEntry {
  sourceColumn: string;
  sourceType: string;
  targetColumn: string;
  targetType: string;
}

export interface MappingConfig {
  sourceSchema: string | null;
  targetSchema: string | null;
  mappings: MappingEntry[];
}
```

### NodeVariableBinding Interface

```typescript
export interface NodeVariableBinding {
  columnName: string;
  variableName: string;
}
```

### TransformSubtype Extension

```typescript
export type TransformSubtype =
  | "deduplication"
  | "type-casting"
  | "null-handling"
  | "data-validation"
  | "standardization"
  | "pii-masking"
  | "filter"
  | "join"
  | "aggregate"
  | "custom-expression"
  | "mapping"; // NEW
```

---

### Interfaces

#### Mapping Node Config Panel Props

```typescript
interface MappingNodeConfigProps {
  nodeId: string;
  config: NodeConfig;
  onConfigChange: (field: string, value: unknown) => void;
}
```

### Node Variable Panel Props

```typescript
interface NodeVariablePanelProps {
  nodeId: string;
}
```

### Connection Validation

```typescript
function isConnectionValid(sourceType: NodeType, targetType: NodeType): boolean;
```

### Pipeline Filtering (Run Transformation)

```typescript
function filterTransformationPipelines(
  pipelines: PipelineListItem[],
  currentProjectId: string
): PipelineListItem[];
```

## Error Handling

| Scenario | Handling |
|----------|----------|
| Pipeline creation API failure | Display toast error, retain pipeline in unsaved state, set `error` in store |
| Invalid connection attempt | Reject connection, show toast: "Cannot connect {sourceType} to {targetType}" |
| Schema discovery failure | Show error state in mapping panel with retry button |
| Duplicate variable name on same node | Inline validation error on the variable name field |
| Variable name with invalid characters | Inline validation using existing `VARIABLE_NAME_REGEX` pattern |

---

## Testing Strategy

**Unit Tests:**
- Mapping node registration: verify the node card exists in the join-parse category
- Source Config Wizard: verify mapping step is removed and save persists only auth/table/column data
- Run Transformation filtering: verify correct pipelines shown for specific project IDs
- Connection validation: verify specific compatible and incompatible node type pairs
- Variable panel: verify add/edit/remove operations on node-level bindings

**Property Tests (minimum 100 iterations each):**
- `applyMapping` function: 1-to-1 invariant holds across random mapping sequences
- Pipeline creation payload: correct type and project ID for random inputs
- Run Transformation filtering: correct subset for random pipeline sets
- Variable binding isolation: bindings never leak between nodes
- Connection validation: deterministic results for random node type pairs

**Integration Tests:**
- Pipeline creation end-to-end: POST to backend, verify response ID stored locally
- Schema discovery: fetch schemas and verify columns populate mapping panel
- Variable binding persistence: add bindings, save draft, reload, verify bindings intact

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Mapping 1-to-1 Invariant

*For any* sequence of mapping operations on a Mapping node, the resulting mappings array SHALL contain at most one entry per source column and at most one entry per target column.

**Validates: Requirements 2.3, 2.5, 2.6**

### Property 2: Mapping Operation Replacement Semantics

*For any* existing set of mappings and a new mapping operation (sourceColumn → targetColumn), applying the mapping SHALL result in exactly one mapping containing that sourceColumn and exactly one mapping containing that targetColumn, with all other mappings for those columns removed.

**Validates: Requirements 2.4, 2.5, 2.6**

### Property 3: Mapping Configuration Independence

*For any* Mapping node with a stored configuration, adding, removing, or modifying canvas connections to/from that node SHALL NOT alter the node's `mappingConfig` data.

**Validates: Requirements 1.3**

### Property 4: Source Wizard Persists No Mapping Data

*For any* completed Source Config Wizard execution, the persisted node configuration SHALL NOT contain `columnMappings`, `mappedColumnCount`, `targetTable`, `targetSchema`, `targetDatabase`, or `targetColumns` fields.

**Validates: Requirements 3.2**

### Property 5: Pipeline Creation Payload Correctness

*For any* pipeline creation request with a given `pipelineType` ("orchestration" or "transformation") and `pipelineProjectId`, the POST request payload sent to the Pipeline API SHALL contain exactly that `pipeline_type` value and `pipeline_project_id`.

**Validates: Requirements 4.1, 4.2**

### Property 6: Backend ID Round-Trip

*For any* successful pipeline creation API response containing a backend-assigned ID, the local pipeline builder store SHALL contain a pipeline entry with that exact ID.

**Validates: Requirements 4.3**

### Property 7: Run Transformation Node Filtering

*For any* set of pipelines and a current `pipeline_project_id`, the Run Transformation node dropdown SHALL display exactly those pipelines where `pipeline_type === "transformation"` AND `pipeline_project_id` matches the current project — no more, no less.

**Validates: Requirements 5.1, 5.2**

### Property 8: Variable Binding Add/Remove Round-Trip

*For any* node and valid (columnName, variableName) pair, adding a variable binding and then reading the node's configuration SHALL return that binding; removing it and then reading SHALL NOT return that binding.

**Validates: Requirements 6.1, 6.3, 6.4**

### Property 9: Variable Binding Node Isolation

*For any* node with variable bindings, the Variable Panel SHALL display exactly the bindings associated with that node's `variableBindings` array and no bindings from other nodes.

**Validates: Requirements 6.2, 7.2**

### Property 10: New Variable Bindings Do Not Modify Project Settings

*For any* variable binding add/edit/remove operation on a node, the `project.settings.parameters` value SHALL remain unchanged.

**Validates: Requirements 6.5**

### Property 11: Connection Validation Determinism

*For any* pair of node types (sourceType, targetType), the connection validation function SHALL return a consistent boolean result based solely on the compatibility rules, independent of node IDs, labels, or other configuration.

**Validates: Requirements 8.5**
