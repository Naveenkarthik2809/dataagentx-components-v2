# Design Document: Pipeline Canvas Source/Target Nodes

## Overview

This design replaces the mock-data-driven `SourceTargetPicker` and `ConnectorPicker` components on the pipeline canvas with a real-data implementation. The refactored sidebar fetches existing connections from the `Data_Sources_Store` (backed by `GET /data-sources`), resolves connector metadata from the `Connectors_Store` (backed by `GET /connectors`), and allows users to create new connections via the existing `Connection_Wizard_Store` — all without leaving the pipeline canvas.

The implementation follows the established **API → Zustand → UI** data flow pattern already used by the Connections page, ensuring data consistency across the application.

### Key Design Decisions

1. **Reuse existing stores** — The sidebar reads from `useDataSourcesStore` and `useConnectorsStore` rather than creating parallel data-fetching logic. This guarantees that any connection created from the sidebar is immediately visible on the Connections page and vice versa.
2. **Remove all mock imports** — The `mockConnectors` and `mockSemanticModels` arrays from `pipeline-builder-mock.ts` are no longer referenced by the sidebar or connector picker.
3. **Embed the Connection Wizard inline** — When the user clicks "New Connection," the existing wizard steps render inside the sidebar panel rather than navigating away from the canvas.
4. **Non-overlapping placement algorithm** — The existing `findNonOverlappingPosition` utility in `workspace-store.ts` is reused to guarantee new nodes don't overlap existing ones.

## Architecture

```mermaid
graph TD
    subgraph UI Layer
        STP[SourceTargetPicker]
        CP[ConnectorPicker]
        CW[ConnectionWizard Steps]
    end

    subgraph Store Layer
        DSS[useDataSourcesStore]
        CS[useConnectorsStore]
        CWS[useConnectionWizardStore]
        WS[useWorkspaceStore]
    end

    subgraph API Layer
        API_DS[GET /data-sources]
        API_CON[GET /connectors]
        API_POST[POST /data-sources]
    end

    STP -->|reads data| DSS
    STP -->|reads connectors| CS
    STP -->|creates nodes| WS
    STP -->|opens wizard| CWS
    CP -->|reads connectors| CS

    CW -->|wizard state| CWS
    CWS -->|on submit| DSS

    DSS -->|fetch| API_DS
    CS -->|fetch| API_CON
    CWS -->|create| API_POST
```

### Data Flow

1. **Sidebar opens** → checks if `Data_Sources_Store.data` is populated. If empty, calls `fetch()`.
2. **User searches/filters** → local client-side filtering on the store's `data` array (no API calls).
3. **User clicks a Data_Source card** → `Workspace_Store.addNode()` is called with the appropriate type and config, sidebar closes, inspector opens.
4. **User clicks "New Connection"** → `Connection_Wizard_Store.openWizard()` is called, wizard renders inline.
5. **Wizard completes** → `Connection_Wizard_Store.submit()` calls `Data_Sources_Store.create()`, which appends the new record. Sidebar then creates a node from the new record and closes.

## Components and Interfaces

### SourceTargetPicker (Refactored)

**File:** `components/pipeline-workspace/source-target-picker.tsx`

```typescript
interface SourceTargetPickerState {
  mode: "source" | "target";
  searchQuery: string;
  connectorTypeFilter: string; // "all" or a connector category
  view: "listing" | "wizard";
}
```

**Responsibilities:**
- Renders the Source/Target mode toggle
- Displays filtered Data_Source cards from `useDataSourcesStore`
- Resolves connector metadata (name, icon, category) via `useConnectorsStore`
- Handles search (case-insensitive substring on `name`) and connector type filtering
- Delegates node creation to `useWorkspaceStore.addNode()`
- Embeds the Connection Wizard when `view === "wizard"`

### ConnectorPicker (Refactored)

**File:** `components/pipeline-workspace/connector-picker.tsx`

**Changes:**
- Replaces `mockConnectors` import with `useConnectorsStore().data`
- Replaces `mockSemanticModels` import with data from the semantic model store/API
- Derives `ConnectorDef`-compatible objects by mapping `Connector` records from the catalog store

### DataSourceCard (New)

**File:** `components/pipeline-workspace/data-source-card.tsx`

```typescript
interface DataSourceCardProps {
  dataSource: Source;
  connectorInfo: { name: string; icon: string; category: string } | null;
  onClick: () => void;
}
```

**Responsibilities:**
- Renders a single Data_Source as a clickable card
- Displays connection name, connector type (resolved from catalog), and status badge
- Emits click event for node creation

### Filtering Logic (Pure Function)

**File:** `lib/pipeline-workspace/source-target-filter.ts`

```typescript
export function filterDataSources(
  sources: Source[],
  searchQuery: string,
  connectorTypeFilter: string,
  connectorCatalog: Connector[]
): Source[];
```

**Responsibilities:**
- Case-insensitive substring match on `source.name` against `searchQuery`
- Connector type filtering by resolving `source.type` or `source.connectorType` against the catalog's `category` field
- Returns the intersection of both filters (AND logic)
- Pure function — no side effects, easily testable

### Node Creation Logic

**File:** Inline within `source-target-picker.tsx` (reuses `useWorkspaceStore.addNode`)

```typescript
function createNodeFromDataSource(
  dataSource: Source,
  mode: "source" | "target",
  existingNodes: CanvasNode[],
  addNode: WorkspaceStore["addNode"],
  closeSidebar: () => void,
  toggleInspector: (nodeId: string) => void
): void;
```

**Source mode positioning:**
- `x = 80`
- `y = max(existingNodes.y) + 80` (or 40 if no nodes)
- Adjusted by `findNonOverlappingPosition`

**Target mode positioning:**
- `x = max(existingNodes.x + width) + 40` (or 1240 if no nodes)
- `y = vertical midpoint of existing nodes` (or 180 if no nodes)
- Adjusted by `findNonOverlappingPosition`

**Source node config:**
```typescript
{
  connector: dataSource.id,
  subtype: dataSource.type ?? dataSource.connectorType,
  // label is set via the addNode label parameter
}
```

**Target node config:**
```typescript
{
  connector: dataSource.id,
  subtype: dataSource.type ?? dataSource.connectorType,
  nodeMode: "input-only",
}
```

## Data Models

### Source (from `GET /data-sources`)

```typescript
interface Source {
  id: string;
  name: string;
  type?: string;              // connector slug (e.g., "postgres")
  connectorType?: string;     // legacy display name (e.g., "PostgreSQL")
  status: "healthy" | "syncing" | "failed" | "paused";
  lastSyncAt: string;
  createdAt: string;
  recordCount: number;
  transferRate: string;
  owner: string;
  objects?: Array<{ name?: string; schema_name?: string; type?: string }>;
}
```

### Connector (from `GET /connectors`)

```typescript
interface Connector {
  id: string;
  name: string;
  icon: string;
  category: "database" | "warehouse" | "file" | "streaming" | "saas" | "api";
  version: string;
  status: "available" | "installed" | "deprecated";
  description: string;
}
```

### CanvasNode Config (for created nodes)

```typescript
// Source node
{
  connector: string;    // Data_Source.id
  subtype: string;      // Data_Source.type or connectorType
}

// Target/Destination node
{
  connector: string;    // Data_Source.id
  subtype: string;      // Data_Source.type or connectorType
  nodeMode: "input-only";
}
```

### Connector Resolution Mapping

To display connector metadata (icon, display name) for a Data_Source card, the sidebar resolves:

```
Data_Source.type → Connector.name (case-insensitive match)
  OR
Data_Source.connectorType → Connector.name (case-insensitive match)
```

This yields the `Connector.icon` and `Connector.category` for display.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Non-overlapping node placement

*For any* set of existing canvas nodes and any requested initial position (whether source-mode or target-mode positioning), the position returned by the placement algorithm shall not overlap any existing node, maintaining a minimum gap of 20 pixels between node boundaries.

**Validates: Requirements 3.1, 4.1**

### Property 2: Combined search and filter correctness

*For any* array of Data_Source records, any search query string, and any connector type filter value, the filtered result set shall contain exactly those records whose name includes the search query as a case-insensitive substring AND whose resolved connector type matches the selected filter (or all records if filter is "all"). No record outside this intersection shall appear in the results.

**Validates: Requirements 2.1, 2.2, 2.4**

### Property 3: Node creation config mapping by mode

*For any* Data_Source record and any sidebar mode ("source" or "target"), the Canvas_Node created from that record shall have: (a) type equal to "source" when mode is "source" or "destination" when mode is "target", (b) config.connector equal to the Data_Source ID, (c) config.subtype equal to the Data_Source connector type, and (d) config.nodeMode equal to "input-only" if and only if mode is "target".

**Validates: Requirements 3.2, 4.2, 7.5**

### Property 4: Connector catalog lookup correctness

*For any* Data_Source record with a non-empty type field and any Connector catalog array containing a matching entry, the resolved connector info shall return the correct name, icon, and category from the catalog. If no match exists, the lookup shall return null without throwing.

**Validates: Requirements 6.2**

### Property 5: Data source card rendering completeness

*For any* non-empty array of Data_Source records loaded into the store, the sidebar shall produce a card element for each record, and each card shall contain the connection name, the resolved connector type display name, and the status value from the record.

**Validates: Requirements 1.4**

## Error Handling

| Scenario | Behavior |
|----------|----------|
| `Data_Sources_Store.fetch()` fails | Display error string from store; show retry button; no cards rendered |
| `Connectors_Store` not yet initialized | Trigger `fetch()` on mount; show loading state until resolved |
| Connector catalog lookup returns no match | Display Data_Source name with a generic "Unknown" connector icon |
| Connection Wizard submission fails | Display `submitError` from `Connection_Wizard_Store`; remain on review step |
| User cancels wizard | Return to listing view; preserve search/filter state |
| Zero Data_Source records after fetch | Display empty-state message with prompt to create a new connection |
| Zero Connector catalog entries | Display empty-state message indicating connector data is unavailable |

## Testing Strategy

### Unit Tests (Example-Based)

- **Sidebar lifecycle**: Verify fetch is called on mount when store is empty; verify fetch is NOT called when store already has data.
- **Loading/error states**: Verify loading indicator when `loading=true`; verify error message and retry button when `error` is set.
- **Empty states**: Verify empty-state messages for zero data sources and zero filter matches.
- **Mode toggle**: Verify default mode is "source"; verify mode switch preserves search/filter state; verify correct CSS classes for active mode.
- **Wizard integration**: Verify "New Connection" button opens wizard; verify cancel returns to listing; verify successful submission creates node and closes sidebar.
- **Node inspector**: Verify inspector opens for newly created node.
- **Duplicate targets**: Verify multiple target nodes can reference the same Data_Source.

### Property-Based Tests (fast-check)

Property-based tests use the `fast-check` library (already in devDependencies) with a minimum of **100 iterations** per property.

| Property | Test File | Tag |
|----------|-----------|-----|
| Property 1: Non-overlapping placement | `__tests__/pipeline-workspace/node-placement.property.test.ts` | Feature: pipeline-canvas-source-target-nodes, Property 1: Non-overlapping node placement |
| Property 2: Combined filter correctness | `__tests__/pipeline-workspace/source-filter.property.test.ts` | Feature: pipeline-canvas-source-target-nodes, Property 2: Combined search and filter correctness |
| Property 3: Node config mapping | `__tests__/pipeline-workspace/node-config-mapping.property.test.ts` | Feature: pipeline-canvas-source-target-nodes, Property 3: Node creation config mapping by mode |
| Property 4: Connector lookup | `__tests__/pipeline-workspace/connector-lookup.property.test.ts` | Feature: pipeline-canvas-source-target-nodes, Property 4: Connector catalog lookup correctness |
| Property 5: Card rendering completeness | `__tests__/pipeline-workspace/card-rendering.property.test.ts` | Feature: pipeline-canvas-source-target-nodes, Property 5: Data source card rendering completeness |

### Integration Tests

- **Store consistency**: Verify that creating a connection via the wizard updates `Data_Sources_Store.data` and is visible to both the sidebar and the Connections page component.
- **End-to-end flow**: Open sidebar → search → click card → verify node on canvas with correct config → verify inspector opens.

### Static Analysis Checks

- Verify no imports of `mockConnectors` or `mockSemanticModels` in `source-target-picker.tsx` or `connector-picker.tsx`.
- Verify `useDataSourcesStore` is the sole data source for the sidebar's connection list.
