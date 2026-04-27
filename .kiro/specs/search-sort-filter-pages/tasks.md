# Implementation Plan: Search, Sort, and Filter for Pages

## Overview

Add client-side search, sort, filter, and pagination to 11 pages by replicating the `/projects` page pattern. Work is organized into four phases: create new stores, extend existing stores, build SearchFilterBar components, and update page components with filter pipelines. All code is TypeScript/React using Zustand.

## Tasks

- [x] 1. Create new Zustand stores with search/sort/filter state
  - [x] 1.1 Create `useRulesStore` in `frontend/stores/rules-store.ts`
    - Extend `BaseStoreState<Rule>` and `BaseStoreActions<Rule>` with `filters` (status, type, owner), `searchQuery`, `sortBy`, `page`, `pageSize`
    - Seed `data` from `rules` mock generator at init
    - Implement `setFilter`, `setSearchQuery`, `setSortBy`, `setPage`, `setPageSize` actions (setFilter/setSearchQuery/setPageSize reset page to 1)
    - Follow `useProjectsStore` pattern exactly
    - _Requirements: 1.1, 1.3, 1.4, 1.5, 2.1, 9.1_

  - [x] 1.2 Create `useAiModelsStore` in `frontend/stores/ai-models-store.ts`
    - Extend `BaseStoreState<AiModel>` and `BaseStoreActions<AiModel>` with `filters` (status, type, provider), `searchQuery`, `sortBy`, `page`, `pageSize`
    - Seed `data` from `aiModels` mock generator at init
    - Implement search/sort/filter actions with page reset behavior
    - _Requirements: 1.1, 1.3, 1.4, 1.5, 2.1, 9.1_

  - [x] 1.3 Create `useDataObjectsStore` in `frontend/stores/data-objects-store.ts`
    - Extend `BaseStoreState<DataObject>` and `BaseStoreActions<DataObject>` with `filters` (type, source), `searchQuery`, `sortBy`, `page`, `pageSize`
    - Seed `data` from `dataObjects` mock generator at init
    - This store is shared by models/objects and data/preview pages
    - _Requirements: 1.1, 1.3, 1.4, 1.5, 2.1, 9.1, 9.4_

  - [x] 1.4 Create `useConnectorsStore` in `frontend/stores/connectors-store.ts`
    - Extend `BaseStoreState<Connector>` and `BaseStoreActions<Connector>` with `filters` (category, status), `searchQuery`, `sortBy`, `page`, `pageSize`
    - Seed `data` from `connectors` mock generator at init
    - Used by data/marketplace page
    - _Requirements: 1.1, 1.3, 1.4, 1.5, 2.1, 9.1_

  - [x] 1.5 Create `useDestinationsStore` in `frontend/stores/destinations-store.ts`
    - Extend `BaseStoreState<Destination>` and `BaseStoreActions<Destination>` with `filters` (status, type, owner), `searchQuery`, `sortBy`, `page`, `pageSize`
    - Seed `data` from `destinations` mock generator at init
    - _Requirements: 1.1, 1.3, 1.4, 1.5, 2.1, 9.1_

- [x] 2. Extend existing Zustand stores with search/sort/filter state
  - [x] 2.1 Extend `useAgentsStore` in `frontend/stores/agents-store.ts`
    - Add `filters` (status, modelName), `searchQuery`, `sortBy`, `page`, `pageSize` to state interface
    - Add `setFilter`, `setSearchQuery`, `setSortBy`, `setPage`, `setPageSize` actions
    - Ensure setFilter/setSearchQuery/setPageSize reset page to 1
    - Keep existing base actions (fetch, create, update, remove) intact
    - _Requirements: 1.2, 1.3, 1.4, 9.2_

  - [x] 2.2 Extend `usePromptsStore` in `frontend/stores/prompts-store.ts`
    - Add `filters` (version), `searchQuery`, `sortBy`, `page`, `pageSize` to state interface
    - Add search/sort/filter actions with page reset behavior
    - Keep existing base actions intact
    - _Requirements: 1.2, 1.3, 1.4, 9.2_

  - [x] 2.3 Extend `useToolsStore` in `frontend/stores/tools-store.ts`
    - Add `filters` (type), `searchQuery`, `sortBy`, `page`, `pageSize` to state interface
    - Add search/sort/filter actions with page reset behavior
    - Keep existing base actions intact
    - _Requirements: 1.2, 1.3, 1.4, 9.2_

  - [x] 2.4 Extend `useDataSourcesStore` in `frontend/stores/data-sources-store.ts`
    - Add `filters` (status, connectorType, owner), `searchQuery`, `sortBy`, `page`, `pageSize` to state interface
    - Change initialization to seed `data` from `sources` mock generator (instead of empty array + async fetch)
    - Add search/sort/filter actions with page reset behavior
    - Keep existing base actions intact
    - _Requirements: 1.2, 1.3, 1.4, 9.2, 9.3_

- [x] 3. Checkpoint — Verify all stores
  - Ensure all 9 stores compile without errors, ask the user if questions arise.

- [x] 4. Create SearchFilterBar components for rules and AI models pages
  - [x] 4.1 Create `RulesSearchFilterBar` in `frontend/components/rules/search-filter-bar.tsx`
    - Compose `SearchFilterBar` and `SelectFilter` from `@/components/ui/search-filter`
    - Filters: status (active/inactive/draft), type (validation/transformation/routing/alerting/compliance), owner
    - Sort: name A-Z, name Z-A, priority high→low, newest first (default: newest)
    - Read state from and dispatch actions to `useRulesStore`
    - _Requirements: 4.4, 5.3, 7.1, 7.2, 7.3_

  - [x] 4.2 Create `AiModelsSearchFilterBar` in `frontend/components/ai-models/search-filter-bar.tsx`
    - Filters: status (available/deployed/deprecated), type (llm/embedding/vision/audio/multimodal), provider
    - Sort: name A-Z, name Z-A, lowest cost, lowest latency, newest first (default: newest)
    - Read state from and dispatch actions to `useAiModelsStore`
    - _Requirements: 4.4, 5.3, 7.1, 7.2, 7.3_

- [x] 5. Create SearchFilterBar components for agents pages
  - [x] 5.1 Create `AgentsSearchFilterBar` in `frontend/components/agents/search-filter-bar.tsx`
    - Filters: status (active/inactive/error), model name
    - Sort: name A-Z, name Z-A, most runs, highest success rate (default: name A-Z)
    - Read state from and dispatch actions to `useAgentsStore`
    - _Requirements: 4.4, 5.3, 7.1, 7.2, 7.3_

  - [x] 5.2 Create `PromptsSearchFilterBar` in `frontend/components/agents/prompts-search-filter-bar.tsx`
    - Filters: version
    - Sort: name A-Z, name Z-A, newest first (default: newest)
    - Read state from and dispatch actions to `usePromptsStore`
    - _Requirements: 4.4, 5.3, 7.1, 7.2, 7.3_

  - [x] 5.3 Create `ToolsSearchFilterBar` in `frontend/components/agents/tools-search-filter-bar.tsx`
    - Filters: type (mcp/function/api/webhook)
    - Sort: name A-Z, name Z-A, newest first (default: newest)
    - Read state from and dispatch actions to `useToolsStore`
    - _Requirements: 4.4, 5.3, 7.1, 7.2, 7.3_

- [x] 6. Create SearchFilterBar components for models and data pages
  - [x] 6.1 Create `DataObjectsSearchFilterBar` in `frontend/components/models/search-filter-bar.tsx`
    - Filters: type (table/view/materialized_view/stream), source
    - Sort: name A-Z, name Z-A, most rows, most fields, newest first (default: newest)
    - Read state from and dispatch actions to `useDataObjectsStore`
    - _Requirements: 4.4, 5.3, 7.1, 7.2, 7.3_

  - [x] 6.2 Create `SemanticSearchFilterBar` in `frontend/components/models/semantic-search-filter-bar.tsx`
    - No categorical filters; search input and sort only
    - Sort: name A-Z, name Z-A (default: name A-Z)
    - Add `searchQuery`, `sortBy`, `setSearchQuery`, `setSortBy` to `useSemanticArchitectStore` (or use lightweight local state)
    - _Requirements: 5.3, 7.1, 7.2, 7.3, 8.1, 8.4_

  - [x] 6.3 Create `SourcesSearchFilterBar` in `frontend/components/data/sources-search-filter-bar.tsx`
    - Filters: status (healthy/syncing/failed/paused), connector type, owner
    - Sort: name A-Z, name Z-A, most records, newest first (default: newest)
    - Read state from and dispatch actions to `useDataSourcesStore`
    - _Requirements: 4.4, 5.3, 7.1, 7.2, 7.3_

  - [x] 6.4 Create `DestinationsSearchFilterBar` in `frontend/components/data/destinations-search-filter-bar.tsx`
    - Filters: status (active/inactive/error), type, owner
    - Sort: name A-Z, name Z-A, most records written, newest first (default: newest)
    - Read state from and dispatch actions to `useDestinationsStore`
    - _Requirements: 4.4, 5.3, 7.1, 7.2, 7.3_

  - [x] 6.5 Create `MarketplaceSearchFilterBar` in `frontend/components/data/marketplace-search-filter-bar.tsx`
    - Filters: category (database/warehouse/file/streaming/saas/api), status (available/installed/deprecated)
    - Sort: name A-Z, name Z-A (default: name A-Z)
    - Read state from and dispatch actions to `useConnectorsStore`
    - _Requirements: 4.4, 5.3, 7.1, 7.2, 7.3_

  - [x] 6.6 Create `PreviewSearchFilterBar` in `frontend/components/data/preview-search-filter-bar.tsx`
    - Filters: type (table/view/materialized_view/stream), source
    - Sort: name A-Z, name Z-A, most rows, newest first (default: newest)
    - Read state from and dispatch actions to `useDataObjectsStore` (shared store)
    - _Requirements: 4.4, 5.3, 7.1, 7.2, 7.3, 9.4_

- [x] 7. Checkpoint — Verify all SearchFilterBar components
  - Ensure all 11 SearchFilterBar components compile without errors, ask the user if questions arise.

- [x] 8. Update page components — rules and AI models
  - [x] 8.1 Update `frontend/app/(authenticated)/rules/library/page.tsx`
    - Replace direct `rules` import from `@/lib/mock/generators` with `useRulesStore`
    - Replace `useUrlState` pagination with store-driven `page`/`pageSize`
    - Add `useMemo` filter pipeline: search → categorical filters → sort → pagination slice
    - Render `RulesSearchFilterBar` above the `DataTable`
    - Pass `filteredSorted.length` as `totalCount` to `DataTable`/`Pagination`
    - Add empty-state message when filtered results are empty
    - _Requirements: 2.1, 2.2, 3.1, 3.2, 3.3, 4.1, 4.2, 4.3, 5.1, 5.2, 6.1, 6.2, 6.3, 6.4_

  - [x] 8.2 Update `frontend/app/(authenticated)/ai-models/registry/page.tsx`
    - Replace direct `aiModels` import from `@/lib/mock/generators` with `useAiModelsStore`
    - Replace `useUrlState` pagination with store-driven state
    - Add `useMemo` filter pipeline and render `AiModelsSearchFilterBar`
    - Pass `filteredSorted.length` as `totalCount`, add empty-state message
    - _Requirements: 2.1, 2.2, 3.1, 3.2, 4.1, 4.2, 4.3, 5.1, 5.2, 6.1, 6.2, 6.3, 6.4_

- [x] 9. Update page components — agents pages
  - [x] 9.1 Update `frontend/app/(authenticated)/agents/library/page.tsx`
    - Read search/sort/filter state from extended `useAgentsStore`
    - Replace `useUrlState` pagination with store-driven state
    - Add `useMemo` filter pipeline and render `AgentsSearchFilterBar`
    - Pass `filteredSorted.length` as `totalCount`, add empty-state message
    - _Requirements: 2.1, 3.1, 3.2, 3.3, 4.1, 4.2, 4.3, 5.1, 5.2, 6.1, 6.2, 6.3, 6.4_

  - [x] 9.2 Update `frontend/app/(authenticated)/agents/prompts/page.tsx`
    - Read search/sort/filter state from extended `usePromptsStore`
    - Replace `useUrlState` pagination with store-driven state
    - Add `useMemo` filter pipeline and render `PromptsSearchFilterBar`
    - Pass `filteredSorted.length` as `totalCount`, add empty-state message
    - _Requirements: 2.1, 3.1, 3.2, 4.1, 4.2, 4.3, 5.1, 5.2, 6.1, 6.2, 6.3, 6.4_

  - [x] 9.3 Update `frontend/app/(authenticated)/agents/tools/page.tsx`
    - Read search/sort/filter state from extended `useToolsStore`
    - Replace `useUrlState` pagination with store-driven state
    - Add `useMemo` filter pipeline and render `ToolsSearchFilterBar`
    - Pass `filteredSorted.length` as `totalCount`, add empty-state message
    - _Requirements: 2.1, 3.1, 3.2, 3.3, 4.1, 4.2, 4.3, 5.1, 5.2, 6.1, 6.2, 6.3, 6.4_

- [x] 10. Update page components — models pages
  - [x] 10.1 Update `frontend/app/(authenticated)/models/objects/page.tsx`
    - Replace direct `dataObjects` import from `@/lib/mock/generators` with `useDataObjectsStore`
    - Replace `useUrlState` pagination with store-driven state
    - Add `useMemo` filter pipeline and render `DataObjectsSearchFilterBar`
    - Pass `filteredSorted.length` as `totalCount`, add empty-state message
    - _Requirements: 2.1, 2.2, 3.1, 3.2, 4.1, 4.2, 4.3, 5.1, 5.2, 6.1, 6.2, 6.3, 6.4_

  - [x] 10.2 Update `frontend/app/(authenticated)/models/semantic/page.tsx`
    - Add `SemanticSearchFilterBar` above the `ModelCardGrid` section
    - Add search/sort state to `useSemanticArchitectStore` (searchQuery, sortBy, setSearchQuery, setSortBy)
    - Add `useMemo` pipeline to filter `models` by name search and apply sort before passing to `ModelCardGrid`
    - _Requirements: 3.1, 3.2, 5.1, 5.2, 8.1, 8.2, 8.3, 8.4_

- [x] 11. Update page components — data pages
  - [x] 11.1 Update `frontend/app/(authenticated)/data/sources/page.tsx`
    - Read search/sort/filter state from extended `useDataSourcesStore`
    - Remove `useEffect` fetch call; store now seeds data at init
    - Replace `useUrlState` pagination with store-driven state
    - Add `useMemo` filter pipeline and render `SourcesSearchFilterBar`
    - Pass `filteredSorted.length` as `totalCount`, add empty-state message
    - _Requirements: 2.1, 3.1, 3.2, 4.1, 4.2, 4.3, 5.1, 5.2, 6.1, 6.2, 6.3, 6.4, 9.3_

  - [x] 11.2 Update `frontend/app/(authenticated)/data/destinations/page.tsx`
    - Replace direct `destinations` import from `@/lib/mock/generators` with `useDestinationsStore`
    - Replace `useUrlState` pagination with store-driven state
    - Add `useMemo` filter pipeline and render `DestinationsSearchFilterBar`
    - Pass `filteredSorted.length` as `totalCount`, add empty-state message
    - _Requirements: 2.1, 2.2, 3.1, 3.2, 4.1, 4.2, 4.3, 5.1, 5.2, 6.1, 6.2, 6.3, 6.4_

  - [x] 11.3 Update `frontend/app/(authenticated)/data/marketplace/page.tsx`
    - Replace direct `connectors` import from `@/lib/mock/generators` with `useConnectorsStore`
    - Replace `useUrlState` pagination with store-driven state
    - Add `useMemo` filter pipeline and render `MarketplaceSearchFilterBar`
    - Pass `filteredSorted.length` as `totalCount`, add empty-state message
    - _Requirements: 2.1, 2.2, 3.1, 3.2, 3.3, 4.1, 4.2, 4.3, 5.1, 5.2, 6.1, 6.2, 6.3, 6.4_

  - [x] 11.4 Update `frontend/app/(authenticated)/data/preview/page.tsx`
    - Replace direct `dataObjects` import from `@/lib/mock/generators` with `useDataObjectsStore` (shared with models/objects)
    - Replace `useUrlState` pagination with store-driven state
    - Add `useMemo` filter pipeline and render `PreviewSearchFilterBar`
    - Pass `filteredSorted.length` as `totalCount`, add empty-state message
    - _Requirements: 2.1, 2.2, 3.1, 3.2, 4.1, 4.2, 4.3, 5.1, 5.2, 6.1, 6.2, 6.3, 6.4, 9.4_

- [x] 12. Checkpoint — Verify all page updates
  - Ensure all 11 updated pages compile without errors and render correctly, ask the user if questions arise.

- [x] 13. Final checkpoint — Verify everything compiles and renders
  - Ensure all 11 updated pages compile without errors and render correctly, ask the user if questions arise.

## Notes

- The `/projects` page (`useProjectsStore` + `ProjectsSearchFilterBar`) is the reference implementation for all patterns
- `useDataObjectsStore` is shared between models/objects and data/preview pages (Requirement 9.4)
- `useDataSourcesStore` changes from empty-init + async fetch to seed-at-init pattern (Requirement 9.3)
- The models/semantic page has a unique dashboard layout — search/sort applies only to the ModelCardGrid section
