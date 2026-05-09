# Requirements Document

## Introduction

Add search, sort, and filter functionality to 11 application pages that currently lack these capabilities. The existing `/projects` page serves as the reference implementation. Each target page will be migrated to use a Zustand store (with search, sort, filter, and pagination state) and will render a `SearchFilterBar` with page-appropriate `SelectFilter` controls. All data is mock-only, loaded from dedicated generator files through Zustand stores.

## Glossary

- **Search_Filter_Bar**: A composed UI component (`SearchFilterBar` from `@/components/ui/search-filter`) that combines a debounced text search input with slot-based filter children.
- **Select_Filter**: A dropdown filter component (`SelectFilter` from `@/components/ui/search-filter`) that allows single-value selection from a predefined option list.
- **Zustand_Store**: A client-side state management store created with the Zustand library, extending `BaseStoreState<T>` and `BaseStoreActions<T>` from `@/stores/types.ts`.
- **Mock_Generator**: A TypeScript file in `frontend/lib/mock/generators/` that exports a typed array of seed data and its corresponding TypeScript interface.
- **Page**: A Next.js route component located under `frontend/app/(authenticated)/`.
- **Client_Side_Filter_Pipeline**: A `useMemo` hook chain in a Page component that applies search, filter, sort, and pagination transformations to the Zustand_Store data array before rendering.
- **Pagination**: The `Pagination` component from `@/components/ui/pagination` providing page number and page size controls.
- **DataTable**: The table component from `@/components/ui/data-table` used by table-layout pages.

## Requirements

### Requirement 1: Zustand Store Extension for Search, Sort, and Filter State

**User Story:** As a developer, I want each target page's Zustand store to include search, sort, filter, and pagination state, so that all UI data flows through a single consistent state management pattern.

#### Acceptance Criteria

1. WHEN a target page's Zustand_Store does not yet exist, THE System SHALL create a new Zustand_Store that extends `BaseStoreState<T>` and `BaseStoreActions<T>` with additional properties: `filters` (typed object), `searchQuery` (string), `sortBy` (string union), `page` (number), and `pageSize` (number).
2. WHEN a target page's Zustand_Store already exists but lacks search/sort/filter state, THE System SHALL extend the existing Zustand_Store with the same additional properties: `filters`, `searchQuery`, `sortBy`, `page`, and `pageSize`.
3. THE Zustand_Store SHALL expose actions `setFilter`, `setSearchQuery`, `setSortBy`, `setPage`, and `setPageSize` that update the corresponding state properties.
4. WHEN `setFilter`, `setSearchQuery`, or `setPageSize` is called, THE Zustand_Store SHALL reset `page` to 1.
5. THE Zustand_Store SHALL seed its `data` array from the corresponding Mock_Generator import at initialization time, matching the pattern used by `useProjectsStore`.

### Requirement 2: Mock Data Sourcing Through Zustand Stores Only

**User Story:** As a developer, I want all page UI data to come exclusively from Zustand stores seeded by mock generators, so that the data flow is consistent and testable.

#### Acceptance Criteria

1. THE Page SHALL read all displayed entity data from its corresponding Zustand_Store and not import mock generator arrays directly.
2. WHEN a Page currently imports data directly from `@/lib/mock/generators` (e.g., `rules`, `aiModels`, `dataObjects`, `connectors`, `destinations`), THE Page SHALL be refactored to read that data from a Zustand_Store instead.
3. THE Zustand_Store SHALL import seed data from the existing Mock_Generator files in `frontend/lib/mock/generators/`.
4. THE Mock_Generator files SHALL remain in separate files under `frontend/lib/mock/generators/`, one per entity type, following the existing organizational pattern.

### Requirement 3: Text Search Functionality

**User Story:** As a user, I want to search entities by typing text into a search input, so that I can quickly find specific items by name or description.

#### Acceptance Criteria

1. THE Page SHALL render a Search_Filter_Bar containing a `SearchInput` component with a placeholder appropriate to the entity type (e.g., "Search rules…", "Search models…").
2. WHEN the user types into the SearchInput, THE Client_Side_Filter_Pipeline SHALL filter the data array to include only items whose `name` field contains the search query (case-insensitive).
3. WHERE an entity type has a `description` field, THE Client_Side_Filter_Pipeline SHALL also match against the `description` field in addition to `name`.
4. THE SearchInput SHALL debounce input by 300 milliseconds before updating the Zustand_Store `searchQuery` state.

### Requirement 4: Filter Functionality

**User Story:** As a user, I want to filter entities by categorical attributes using dropdown selectors, so that I can narrow down the list to relevant items.

#### Acceptance Criteria

1. THE Page SHALL render one or more Select_Filter components inside the Search_Filter_Bar, with filter options derived from the entity's categorical fields.
2. WHEN a Select_Filter value is set to a non-empty value, THE Client_Side_Filter_Pipeline SHALL include only items whose corresponding field matches the selected value.
3. WHEN a Select_Filter value is set to empty (the "All" option), THE Client_Side_Filter_Pipeline SHALL not filter on that field.
4. THE following pages SHALL provide these specific filters:
   - rules/library: status (active, inactive, draft), type (validation, transformation, routing, alerting, compliance), owner
   - ai-models/registry: status (available, deployed, deprecated), type (llm, embedding, vision, audio, multimodal), provider
   - agents/library: status (active, inactive, error), model name
   - agents/prompts: version
   - agents/tools: type (mcp, function, api, webhook)
   - models/objects: type (table, view, materialized_view, stream), source
   - models/semantic: (no additional filters beyond search and sort, due to the page's dashboard-style layout)
   - data/sources: status (healthy, syncing, failed, paused), connector type, owner
   - data/destinations: status (active, inactive, error), type, owner
   - data/marketplace: category (database, warehouse, file, streaming, saas, api), status (available, installed, deprecated)
   - data/preview: type (table, view, materialized_view, stream), source

### Requirement 5: Sort Functionality

**User Story:** As a user, I want to sort entities by different criteria, so that I can organize the list in a meaningful order.

#### Acceptance Criteria

1. THE Page SHALL render a Select_Filter labeled "Sort By" inside the Search_Filter_Bar with sort options appropriate to the entity type.
2. WHEN a sort option is selected, THE Client_Side_Filter_Pipeline SHALL sort the filtered data array according to the selected sort criterion before pagination.
3. THE following pages SHALL provide these specific sort options:
   - rules/library: name A-Z, name Z-A, priority (high to low), newest first
   - ai-models/registry: name A-Z, name Z-A, lowest cost, lowest latency, newest first
   - agents/library: name A-Z, name Z-A, most runs, highest success rate
   - agents/prompts: name A-Z, name Z-A, newest first
   - agents/tools: name A-Z, name Z-A, newest first
   - models/objects: name A-Z, name Z-A, most rows, most fields, newest first
   - models/semantic: name A-Z, name Z-A (applied to the model card grid)
   - data/sources: name A-Z, name Z-A, most records, newest first
   - data/destinations: name A-Z, name Z-A, most records written, newest first
   - data/marketplace: name A-Z, name Z-A
   - data/preview: name A-Z, name Z-A, most rows, newest first
4. THE default sort option SHALL be "newest first" for pages that have a date field, or "name A-Z" for pages that do not.

### Requirement 6: Client-Side Pagination Integration

**User Story:** As a user, I want search, sort, and filter to work seamlessly with pagination, so that I see correct page counts and can navigate filtered results.

#### Acceptance Criteria

1. THE Pagination component SHALL receive `totalCount` from the length of the filtered-and-sorted data array (not the unfiltered total).
2. WHEN the search query, any filter value, or the page size changes, THE Zustand_Store SHALL reset the current page to 1.
3. THE Client_Side_Filter_Pipeline SHALL apply operations in this order: search filter, categorical filters, sort, then pagination slice.
4. WHEN the filtered result set is empty, THE Page SHALL display an empty-state message indicating no items match the current criteria.

### Requirement 7: Page-Specific Search Filter Bar Components

**User Story:** As a developer, I want each page to have a dedicated search-filter-bar component, so that filter configuration is encapsulated and follows the pattern established by `ProjectsSearchFilterBar`.

#### Acceptance Criteria

1. WHEN a Page requires search, sort, and filter controls, THE System SHALL create a dedicated search-filter-bar component (e.g., `RulesSearchFilterBar`, `AgentsSearchFilterBar`) following the pattern of `frontend/components/projects/search-filter-bar.tsx`.
2. THE dedicated search-filter-bar component SHALL read state from and dispatch actions to its corresponding Zustand_Store.
3. THE dedicated search-filter-bar component SHALL compose the reusable `SearchFilterBar` and `SelectFilter` components from `@/components/ui/search-filter`.

### Requirement 8: Semantic Models Page Search and Sort

**User Story:** As a user, I want to search and sort semantic models on the models/semantic dashboard page, so that I can find specific models in the card grid.

#### Acceptance Criteria

1. THE models/semantic Page SHALL render a Search_Filter_Bar above the `ModelCardGrid` section.
2. WHEN the user types a search query, THE Page SHALL filter the `models` array from `useSemanticArchitectStore` to include only models whose `name` field contains the query (case-insensitive).
3. THE Page SHALL provide sort options of "name A-Z" and "name Z-A" applied to the filtered models array before passing it to `ModelCardGrid`.
4. THE search and sort state for the models/semantic Page SHALL be managed within the `useSemanticArchitectStore` or a lightweight local Zustand store, consistent with the existing store architecture for that page.

### Requirement 9: Stores Created or Extended for All Target Pages

**User Story:** As a developer, I want every target page to have a corresponding Zustand store with search/sort/filter capabilities, so that no page is left using direct mock imports or URL-only state for data management.

#### Acceptance Criteria

1. THE following new Zustand_Stores SHALL be created: `useRulesStore`, `useAiModelsStore`, `useDataObjectsStore`, `useConnectorsStore`, `useDestinationsStore`.
2. THE following existing Zustand_Stores SHALL be extended with search/sort/filter state: `useAgentsStore`, `usePromptsStore`, `useToolsStore`, `useDataSourcesStore`.
3. WHEN the `useDataSourcesStore` is extended, THE store SHALL seed its `data` array from the `sources` Mock_Generator at initialization (matching the `useProjectsStore` pattern) instead of relying on an async `fetch` call.
4. THE data/preview Page SHALL use the same `useDataObjectsStore` as the models/objects Page, since both pages display the `dataObjects` dataset.
