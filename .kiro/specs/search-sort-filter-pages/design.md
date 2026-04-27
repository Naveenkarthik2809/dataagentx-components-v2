# Design Document: Search, Sort, and Filter for Pages

## Overview

This feature adds client-side search, sort, filter, and pagination capabilities to 11 application pages by replicating the pattern established on the `/projects` page. Each page gets a Zustand store extended with search/sort/filter state, a dedicated `SearchFilterBar` component, and a `useMemo`-based client-side filter pipeline.

All data remains mock-only, seeded from existing generator files in `frontend/lib/mock/generators/`. The architecture is purely frontend — no backend changes required.

## Architecture

```mermaid
graph TD
    subgraph "Per-Page Pattern (repeated x11)"
        MG[Mock Generator] -->|seeds at init| ZS[Zustand Store]
        ZS -->|state| SFB[SearchFilterBar Component]
        ZS -->|state| PAGE[Page Component]
        SFB -->|actions| ZS
        PAGE -->|useMemo pipeline| FD[Filtered Data]
        FD --> RENDER[Rendered List/Table/Grid]
        FD -->|.length| PAG[Pagination Component]
    end

    subgraph "Shared UI Components"
        BASE_SFB[SearchFilterBar]
        SI[SearchInput]
        SF[SelectFilter]
        DT[DataTable]
        PAGC[Pagination]
    end

    SFB --> BASE_SFB
    SFB --> SI
    SFB --> SF
```

The filter pipeline in each page follows a strict order inside `useMemo`:

```
raw data → search filter → categorical filters → sort → pagination slice
```

This matches the existing `/projects` page implementation exactly.

## Components and Interfaces

### Store Extension Pattern

Each store extends `BaseStoreState<T>` and `BaseStoreActions<T>` with:

```typescript
interface SearchSortFilterState {
  filters: Record<string, string>;  // typed per entity
  searchQuery: string;
  sortBy: string;                   // union type per entity
  page: number;
  pageSize: number;
}

interface SearchSortFilterActions {
  setFilter: (key: string, value: string) => void;
  setSearchQuery: (query: string) => void;
  setSortBy: (sort: string) => void;
  setPage: (page: number) => void;
  setPageSize: (size: number) => void;
}
```

Key behavior: `setFilter`, `setSearchQuery`, and `setPageSize` all reset `page` to 1.

### Stores to Create (new, with search/sort/filter from the start)

| Store | Entity Type | Seed Data | Notes |
|-------|------------|-----------|-------|
| `useRulesStore` | `Rule` | `rules` from generators | Replace existing empty-data store |
| `useAiModelsStore` | `AiModel` | `aiModels` from generators | Replace existing empty-data store |
| `useDataObjectsStore` | `DataObject` | `dataObjects` from generators | New store; shared by models/objects and data/preview |
| `useConnectorsStore` | `Connector` | `connectors` from generators | New store for data/marketplace |
| `useDestinationsStore` | `Destination` | `destinations` from generators | New store |

### Stores to Extend (add search/sort/filter state)

| Store | Current State | Changes |
|-------|--------------|---------|
| `useAgentsStore` | Base only, seeds from `seedAgents` | Add filters, searchQuery, sortBy, page, pageSize + actions |
| `usePromptsStore` | Base only, seeds from `seedPrompts` | Add filters, searchQuery, sortBy, page, pageSize + actions |
| `useToolsStore` | Base only, seeds from `agentTools` | Add filters, searchQuery, sortBy, page, pageSize + actions |
| `useDataSourcesStore` | Base only, empty init + async fetch | Seed from `sources` generator + add search/sort/filter state |

### SearchFilterBar Components to Create

One per page, following `ProjectsSearchFilterBar` pattern:

| Component | File Path | Store |
|-----------|-----------|-------|
| `RulesSearchFilterBar` | `frontend/components/rules/search-filter-bar.tsx` | `useRulesStore` |
| `AiModelsSearchFilterBar` | `frontend/components/ai-models/search-filter-bar.tsx` | `useAiModelsStore` |
| `AgentsSearchFilterBar` | `frontend/components/agents/search-filter-bar.tsx` | `useAgentsStore` |
| `PromptsSearchFilterBar` | `frontend/components/agents/prompts-search-filter-bar.tsx` | `usePromptsStore` |
| `ToolsSearchFilterBar` | `frontend/components/agents/tools-search-filter-bar.tsx` | `useToolsStore` |
| `DataObjectsSearchFilterBar` | `frontend/components/models/search-filter-bar.tsx` | `useDataObjectsStore` |
| `SemanticSearchFilterBar` | `frontend/components/models/semantic-search-filter-bar.tsx` | `useSemanticArchitectStore` (or local) |
| `SourcesSearchFilterBar` | `frontend/components/data/sources-search-filter-bar.tsx` | `useDataSourcesStore` |
| `DestinationsSearchFilterBar` | `frontend/components/data/destinations-search-filter-bar.tsx` | `useDestinationsStore` |
| `MarketplaceSearchFilterBar` | `frontend/components/data/marketplace-search-filter-bar.tsx` | `useConnectorsStore` |
| `PreviewSearchFilterBar` | `frontend/components/data/preview-search-filter-bar.tsx` | `useDataObjectsStore` |

### Filter Configuration Per Page

| Page | Filters | Sort Options | Default Sort |
|------|---------|-------------|-------------|
| rules/library | status, type, owner | name A-Z, name Z-A, priority high→low, newest | newest |
| ai-models/registry | status, type, provider | name A-Z, name Z-A, lowest cost, lowest latency, newest | newest |
| agents/library | status, model name | name A-Z, name Z-A, most runs, highest success rate | name A-Z |
| agents/prompts | version | name A-Z, name Z-A, newest | newest |
| agents/tools | type | name A-Z, name Z-A, newest | newest |
| models/objects | type, source | name A-Z, name Z-A, most rows, most fields, newest | newest |
| models/semantic | (none) | name A-Z, name Z-A | name A-Z |
| data/sources | status, connector type, owner | name A-Z, name Z-A, most records, newest | newest |
| data/destinations | status, type, owner | name A-Z, name Z-A, most records written, newest | newest |
| data/marketplace | category, status | name A-Z, name Z-A | name A-Z |
| data/preview | type, source | name A-Z, name Z-A, most rows, newest | newest |

### Client-Side Filter Pipeline

Each page implements the pipeline in `useMemo`, following the projects page pattern:

```typescript
const filteredSorted = useMemo(() => {
  let result = [...data];

  // 1. Search filter
  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    result = result.filter(item =>
      item.name.toLowerCase().includes(q) ||
      (item.description?.toLowerCase().includes(q) ?? false)
    );
  }

  // 2. Categorical filters
  if (filters.status && filters.status !== "all") {
    result = result.filter(item => item.status === filters.status);
  }
  // ... repeat for each filter field

  // 3. Sort
  result.sort((a, b) => { /* sort logic per sortBy value */ });

  return result;
}, [data, searchQuery, filters, sortBy]);

const paginatedData = useMemo(() => {
  const start = (page - 1) * pageSize;
  return filteredSorted.slice(start, start + pageSize);
}, [filteredSorted, page, pageSize]);
```

## Data Models

No new data models are introduced. All entity types already exist in `frontend/lib/mock/generators/`:

| Entity | Interface | Generator File | Key Filterable Fields |
|--------|-----------|---------------|----------------------|
| `Rule` | `Rule` | `rules.ts` | status, type, owner, priority, createdAt |
| `AiModel` | `AiModel` | `ai-models.ts` | status, type, provider, costPer1kTokens, latencyMs, createdAt |
| `Agent` | `Agent` | `agents.ts` | status, modelName, totalRuns, successRate, createdAt |
| `Prompt` | `Prompt` | `agents.ts` | version, createdAt |
| `AgentTool` | `AgentTool` | `agents.ts` | type, createdAt |
| `DataObject` | `DataObject` | `data-objects.ts` | type, source, rowCount, fieldCount, createdAt |
| `Source` | `Source` | `sources.ts` | status, connectorType, owner, recordCount, createdAt |
| `Destination` | `Destination` | `destinations.ts` | status, type, owner, recordsWritten, createdAt |
| `Connector` | `Connector` | `connectors.ts` | category, status |

Store filter state types are typed per entity. Example for rules:

```typescript
filters: {
  status: string;   // "all" | "active" | "inactive" | "draft"
  type: string;     // "all" | "validation" | "transformation" | ...
  owner: string;    // "all" | specific owner
}
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Page resets to 1 on filter, search, or pageSize change

*For any* Zustand store with a current page > 1, calling `setFilter`, `setSearchQuery`, or `setPageSize` with any valid argument SHALL result in the store's `page` property being 1.

**Validates: Requirements 1.4, 6.2**

### Property 2: Search filters by name and description (case-insensitive)

*For any* array of entities and any non-empty search query string, the search-filtered result SHALL contain exactly those items whose `name` field contains the query (case-insensitive), OR whose `description` field (if present) contains the query (case-insensitive). No items outside this set should appear in the result.

**Validates: Requirements 3.2, 3.3**

### Property 3: Categorical filter includes only matching items

*For any* array of entities and any categorical filter set to a non-empty value, every item in the filtered result SHALL have the corresponding field matching the filter value. When a filter is set to empty/"all", the filter SHALL be a no-op for that field (result is unchanged with respect to that filter).

**Validates: Requirements 4.2, 4.3**

### Property 4: Sort produces correctly ordered output

*For any* array of entities and any valid sort option, the sorted result SHALL be ordered according to the sort criterion — alphabetical for name sorts, numeric descending for metric sorts, and date descending for "newest first".

**Validates: Requirements 5.2**

### Property 5: Pipeline composition produces correct output

*For any* data array with any combination of search query, filter values, sort option, page number, and page size, the paginated output SHALL equal the result of applying search → categorical filters → sort → slice in that exact order. The `totalCount` passed to Pagination SHALL equal the length of the array after search + filter + sort but before the pagination slice.

**Validates: Requirements 6.1, 6.3**

## Error Handling

| Scenario | Handling |
|----------|---------|
| Empty filtered results | Display empty-state message: "No {entity type} match the current criteria." |
| Invalid page number (beyond range) | Reset page to 1 when filters change; clamp to last valid page if data shrinks |
| Store initialization failure | Store initializes with seed data synchronously — no async failure path |
| Missing entity fields (e.g., no `description`) | Search only matches on `name`; filter pipeline skips undefined fields gracefully |

## Testing Strategy

### Property-Based Tests

Use `fast-check` for property-based testing. Each property test runs a minimum of 100 iterations with generated inputs.

Tests to implement:
1. **Store page reset** — Generate random page numbers and filter/search/pageSize values, verify page resets to 1
2. **Search correctness** — Generate random entity arrays and search strings, verify filtered output matches name/description
3. **Categorical filter correctness** — Generate random entity arrays and filter values, verify all results match
4. **Sort correctness** — Generate random entity arrays and sort options, verify ordering
5. **Pipeline composition** — Generate full parameter sets, verify end-to-end pipeline output

Each test tagged with: `Feature: search-sort-filter-pages, Property {N}: {title}`

### Unit Tests (Example-Based)

- Each SearchFilterBar component renders correct filters and sort options for its page
- Debounce behavior on SearchInput (300ms with fake timers)
- Default sort values per page
- Empty state message rendering
- Store initialization with correct seed data

### Integration Tests

- Full page render with store → SearchFilterBar → filter pipeline → rendered output
- URL state sync removed (pages now use store state, not URL params)
