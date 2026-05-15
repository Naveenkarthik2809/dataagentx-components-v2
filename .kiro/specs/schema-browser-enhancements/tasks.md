# Implementation Plan: Schema Browser Enhancements

## Overview

This plan implements five enhancements to the schema browser and data connection flows: adding Zustand persist middleware to schema stores, implementing eager/background schema fetching with stale-while-revalidate, pre-loading node types and system runtimes at login, adding a stale-cache-with-API-fallback pattern to the data sources store, and redesigning the connection wizard step indicator to numeric-only with tooltips and a close icon. Tasks are ordered by store changes first, then component wiring, then UI redesign.

## Tasks

- [x] 1. Persist schema discovery and browser stores to localStorage
  - [x] 1.1 Add persist middleware to schema-discovery-store
    - Import `persist` from `zustand/middleware` in `frontend/stores/schema-discovery-store.ts`
    - Wrap the existing `create` call with `persist(...)` middleware
    - Use storage key `"dataagentx-schema-discovery-v1"`
    - Configure `partialize` to persist only: `schemaTree`, `columns`, `resolvedRuntimeType`, `resolutionMode`, `discoveryContext`, `loaded`
    - Do NOT persist `loading`, `backgroundLoading`, `columnsLoading`, `error`, or `previewData`
    - _Requirements: 1.1, 1.2, 1.3, 1.4_

  - [x] 1.2 Add persist middleware to schema-browser-store
    - Import `persist` and `createJSONStorage` from `zustand/middleware` in `frontend/stores/schema-browser-store.ts`
    - Wrap the existing `create` call with `persist(...)` middleware
    - Use storage key `"dataagentx-schema-browser-v1"`
    - Configure `partialize` to serialize `expandedNodes` as an array (via `Array.from`) and `searchQuery` as string
    - Implement custom `merge` function to rehydrate `expandedNodes` back into a `Set`
    - _Requirements: 1.5, 1.6_

  - [x]* 1.3 Write property test for persist round-trip consistency
    - **Property 1: Persist Round-Trip Preserves State**
    - Test that serializing schema discovery state (schemaTree, columns, resolvedRuntimeType, resolutionMode, discoveryContext, loaded) and deserializing produces equivalent state
    - Test that serializing schema browser state (expandedNodes Set → array → Set, searchQuery) produces equivalent state
    - **Validates: Requirements 1.2, 1.6**

- [x] 2. Implement eager fetch and background re-fetch for schema discovery
  - [x] 2.1 Add `backgroundLoading` state and `refetchSchemaTree` action to schema-discovery-store
    - Add `backgroundLoading: boolean` field to `SchemaDiscoveryState` interface, initialized to `false`
    - Implement `refetchSchemaTree` action that sets `backgroundLoading: true` without clearing `schemaTree` or `loaded`
    - On success: replace `schemaTree`, update `resolvedRuntimeType`, `resolutionMode`, set `backgroundLoading: false`, `loaded: true`
    - On failure: retain existing `schemaTree`, set `error` state, set `backgroundLoading: false`
    - Exclude `backgroundLoading` from the persist `partialize` config
    - _Requirements: 2.2, 2.3, 2.4, 2.5_

  - [x] 2.2 Add eager schema fetch on pipeline open
    - In the pipeline workspace/layout component, add a `useEffect` that calls `fetchSchemaTree` with the pipeline's `systemRuntimeId` when a pipeline is opened
    - Only trigger when `pipeline?.systemRuntimeId` changes
    - _Requirements: 2.1_

  - [x] 2.3 Add background re-fetch on schema browser panel open
    - In the schema browser panel component, add a `useEffect` that calls `refetchSchemaTree()` on mount
    - This triggers regardless of the `loaded` flag to ensure fresh data
    - _Requirements: 2.2_

  - [x]* 2.4 Write property test for background re-fetch preserves cached data
    - **Property 2: Background Re-fetch Preserves Cached Data**
    - Verify that initiating a background re-fetch does NOT clear or modify the existing schema tree while fetch is in progress
    - **Validates: Requirements 2.3**

  - [x]* 2.5 Write property test for successful re-fetch replaces cached data
    - **Property 3: Successful Re-fetch Replaces Cached Data**
    - Verify that after a successful API response, the store replaces the old schema tree entirely with new data
    - **Validates: Requirements 2.4**

  - [x]* 2.6 Write property test for failed re-fetch retains cached data
    - **Property 4: Failed Re-fetch Retains Cached Data with Error**
    - Verify that on failure, the original cached schema tree is unchanged and error state is non-null
    - **Validates: Requirements 2.5**

- [x] 3. Checkpoint - Verify store persistence and fetching
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Pre-load node types and system runtimes at login
  - [x] 4.1 Add pre-load calls to auth-provider post-login initialization
    - Import `usePipelineNodeTypesStore` and `useSystemRuntimesStore` in `frontend/components/providers/auth-provider.tsx`
    - In the existing post-login `useEffect`, call `usePipelineNodeTypesStore.getState().fetchNodeTypes()` with `.catch(() => {})` to swallow errors
    - Call `useSystemRuntimesStore.getState().fetchRuntimes()` with `.catch(() => {})` to swallow errors
    - Both calls are non-blocking (fire-and-forget) so they do not delay app loading
    - _Requirements: 3.1, 3.2, 3.5, 3.6_

  - [x]* 4.2 Write property test for loaded flag prevents redundant fetch
    - **Property 5: Loaded Flag Prevents Redundant Fetch**
    - Verify that when `loaded` is true, calling the fetch action does NOT initiate an API request
    - Test for both Pipeline Node Types Store and System Runtimes Store
    - **Validates: Requirements 3.3, 3.4**

- [x] 5. Implement data sources stale-cache with API fallback
  - [x] 5.1 Add `lastFetchedAt` and `fetchIfStale` to data-sources-store
    - Add `lastFetchedAt: number | null` field to `DataSourcesState`, initialized to `null`
    - Add `STALE_THRESHOLD_MS = 5 * 60 * 1000` constant (5 minutes)
    - Implement `fetchIfStale` action: skip fetch if data is non-empty AND `(Date.now() - lastFetchedAt) < STALE_THRESHOLD_MS`
    - On fetch: set `loading: true`, call API, on success update `data` and `lastFetchedAt: Date.now()`
    - On failure: retain existing `data`, set `error` state, clear `loading`
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6_

  - [x] 5.2 Wire existing connection selector to use `fetchIfStale`
    - In the connection selector component, replace direct fetch calls with `fetchIfStale()` on mount/open
    - Display loading indicator while `loading` is true
    - Display error notification if `error` is set after fetch failure
    - _Requirements: 4.1, 4.3, 4.6_

  - [x]* 5.3 Write property test for staleness determines fetch behavior
    - **Property 6: Staleness Determines Fetch Behavior**
    - Verify that `fetchIfStale` triggers API fetch if and only if data is empty OR elapsed time exceeds stale threshold
    - **Validates: Requirements 4.2, 4.5**

  - [x]* 5.4 Write property test for successful fetch updates timestamp
    - **Property 7: Successful Data Sources Fetch Updates Timestamp**
    - Verify that on success, both `data` array and `lastFetchedAt` are updated
    - **Validates: Requirements 4.4**

  - [x]* 5.5 Write property test for failed fetch preserves stale data
    - **Property 8: Failed Data Sources Fetch Preserves Stale Data**
    - Verify that on failure, existing data array is unchanged and error state is non-null
    - **Validates: Requirements 4.6**

- [x] 6. Checkpoint - Verify data layer changes
  - Ensure all tests pass, ask the user if questions arise.

- [x] 7. Redesign connection wizard step indicator
  - [x] 7.1 Rewrite step-indicator to render numeric-only steps with hover tooltips
    - In `frontend/components/data/connection-wizard/step-indicator.tsx`, remove text label rendering
    - Render only step numbers (or checkmark for completed steps) regardless of `compact` prop
    - Add `onMouseEnter`/`onMouseLeave` handlers to show/hide tooltip
    - Render tooltip `<div>` with `role="tooltip"` and `aria-label` matching the step label text
    - Add `aria-label` to the step number `<span>` for accessibility
    - _Requirements: 5.1, 5.2, 5.3_

  - [x] 7.2 Ensure close icon resets wizard state on close
    - In `frontend/components/data/connection-wizard/connection-wizard-panel.tsx`, update the close button `onClick` to also call `useConnectionWizardStore.getState().reset()`
    - Verify the close button has `aria-label="Close wizard"`
    - _Requirements: 5.4, 5.5, 5.6_

  - [x]* 7.3 Write property test for step indicator renders numbers only
    - **Property 9: Step Indicator Renders Numbers Only**
    - For any step configuration (any number of steps, any active/completed states, any compact prop value), verify only numeric indicators are rendered without text labels
    - **Validates: Requirements 5.1**

  - [x]* 7.4 Write property test for tooltip shows correct label with accessible attributes
    - **Property 10: Step Tooltip Shows Correct Label with Accessible Attributes**
    - For any step, verify the tooltip contains the step's label text and includes `role="tooltip"` and `aria-label`
    - **Validates: Requirements 5.2, 5.3**

- [x] 8. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document using Vitest + fast-check
- Unit tests validate specific examples and edge cases
- All implementation is TypeScript (Next.js 16 + React 19 + Zustand 5)
- The persist middleware changes (tasks 1.1, 1.2) must be completed before the background re-fetch work (task 2.1) since re-fetch results are persisted

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "4.1"] },
    { "id": 1, "tasks": ["1.3", "2.1", "5.1"] },
    { "id": 2, "tasks": ["2.2", "2.3", "2.4", "4.2", "5.2"] },
    { "id": 3, "tasks": ["2.5", "2.6", "5.3", "5.4", "5.5"] },
    { "id": 4, "tasks": ["7.1", "7.2"] },
    { "id": 5, "tasks": ["7.3", "7.4"] }
  ]
}
```
