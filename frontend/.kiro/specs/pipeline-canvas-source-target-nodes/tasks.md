# Implementation Plan: Pipeline Canvas Source/Target Nodes

## Overview

Replace the mock-data-driven `SourceTargetPicker` and `ConnectorPicker` components on the pipeline canvas with a real-data implementation that reads from `useDataSourcesStore` and `useConnectorsStore`, embeds the Connection Wizard inline, and removes all mock data dependencies. The implementation follows the established API → Zustand → UI data flow pattern.

## Tasks

- [x] 1. Create filtering utility and DataSourceCard component
  - [x] 1.1 Create the `filterDataSources` pure function in `lib/pipeline-workspace/source-target-filter.ts`
    - Implement case-insensitive substring match on `source.name` against `searchQuery`
    - Implement connector type filtering by resolving `source.type` or `source.connectorType` against the connector catalog's `category` field
    - Return the intersection of both filters (AND logic)
    - Return all records when filter is "all" and search is empty
    - _Requirements: 2.1, 2.2, 2.4, 2.5, 2.6_

  - [x]* 1.2 Write property test for `filterDataSources`
    - **Property 2: Combined search and filter correctness**
    - **Validates: Requirements 2.1, 2.2, 2.4**

  - [x] 1.3 Create the `DataSourceCard` component in `components/pipeline-workspace/data-source-card.tsx`
    - Accept `dataSource`, `connectorInfo`, and `onClick` props
    - Display connection name, resolved connector type (name + icon), and status badge
    - Emit click event for node creation
    - Handle null `connectorInfo` by showing a generic "Unknown" connector icon
    - _Requirements: 1.4, 6.2_

  - [x]* 1.4 Write property test for connector catalog lookup
    - **Property 4: Connector catalog lookup correctness**
    - **Validates: Requirements 6.2**

- [x] 2. Refactor SourceTargetPicker to use real data
  - [x] 2.1 Refactor `components/pipeline-workspace/source-target-picker.tsx` to read from stores
    - Remove `mockConnectors` import
    - Import and use `useDataSourcesStore` for connection listing
    - Import and use `useConnectorsStore` for connector metadata resolution
    - Call `Data_Sources_Store.fetch()` on mount when store data is empty; skip fetch when data already exists
    - Call `Connectors_Store.fetch()` on mount if not yet initialized
    - Display loading indicator while `loading` is true
    - Display error message with retry button when `error` is set
    - Display empty-state message when data array is empty after successful fetch
    - _Requirements: 1.1, 1.2, 1.3, 1.5, 1.6, 1.7, 8.1, 8.2_

  - [x] 2.2 Implement source/target mode toggle in the refactored `SourceTargetPicker`
    - Render toggle with "Source" and "Target" options, defaulting to "Source"
    - Apply primary color accent for active source mode, secondary for active target mode
    - Preserve search query and filter state when switching modes
    - Use selected mode to determine node type on card click ("source" vs "destination")
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_

  - [x] 2.3 Integrate `filterDataSources` and search/filter UI into the refactored `SourceTargetPicker`
    - Add text search input that filters Data_Source records by name (case-insensitive substring)
    - Add connector type filter dropdown with options derived from `useConnectorsStore` categories
    - Apply filtering client-side within 300ms of last keystroke (no API calls)
    - Show empty-state message when no records match active filters
    - Reset to full list when search and filter are cleared
    - Render `DataSourceCard` for each filtered Data_Source
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6_

  - [x]* 2.4 Write property test for card rendering completeness
    - **Property 5: Data source card rendering completeness**
    - **Validates: Requirements 1.4**

- [x] 3. Implement node creation logic
  - [x] 3.1 Implement source node creation in `SourceTargetPicker`
    - On card click in source mode, create a Canvas_Node of type "source"
    - Set initial position: x=80, y = max(existingNodes.y) + 80 (or 40 if no nodes)
    - Apply `findNonOverlappingPosition` to avoid overlap with minimum 20px gap
    - Set node config: `connector` = Data_Source ID, `subtype` = Data_Source type/connectorType
    - Set node label to Data_Source connection name
    - Close sidebar automatically after node creation
    - Open node inspector for the newly created node
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_

  - [x] 3.2 Implement target node creation in `SourceTargetPicker`
    - On card click in target mode, create a Canvas_Node of type "destination"
    - Set initial position: x = max(existingNodes.x + width) + 40 (or 1240 if no nodes), y = vertical midpoint (or 180 if no nodes)
    - Apply `findNonOverlappingPosition` to avoid overlap
    - Set node config: `connector` = Data_Source ID, `subtype` = Data_Source type/connectorType, `nodeMode` = "input-only"
    - Set node label to Data_Source connection name
    - Close sidebar and open inspector
    - Allow multiple target nodes referencing the same Data_Source ID
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_

  - [x]* 3.3 Write property test for non-overlapping node placement
    - **Property 1: Non-overlapping node placement**
    - **Validates: Requirements 3.1, 4.1**

  - [x]* 3.4 Write property test for node creation config mapping
    - **Property 3: Node creation config mapping by mode**
    - **Validates: Requirements 3.2, 4.2, 7.5**

- [x] 4. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 5. Embed Connection Wizard in the sidebar
  - [x] 5.1 Add "New Connection" button and wizard view state to `SourceTargetPicker`
    - Add a "New Connection" button visible in the listing view
    - Track `view` state: "listing" | "wizard"
    - When "New Connection" is clicked, switch to wizard view and call `Connection_Wizard_Store.openWizard()`
    - Render the existing Connection Wizard steps inline within the sidebar panel
    - _Requirements: 5.1, 5.2_

  - [x] 5.2 Handle wizard completion and cancellation
    - On successful wizard submission: create a Canvas_Node matching the current sidebar mode with the new Data_Source's ID, name, and connector type in config; close sidebar; open inspector
    - Verify `Data_Sources_Store` contains the new record without manual re-fetch (store's `create` action appends it)
    - On wizard cancellation: return to listing view, preserve search query and filter state
    - On wizard submission failure: display error from `Connection_Wizard_Store.submitError`, remain on review step for retry
    - _Requirements: 5.3, 5.4, 5.5, 5.6, 8.3_

  - [x]* 5.3 Write unit tests for wizard integration
    - Test "New Connection" button opens wizard view
    - Test cancel returns to listing with preserved filters
    - Test successful submission creates node and closes sidebar
    - Test submission failure displays error and stays on review step
    - _Requirements: 5.1, 5.2, 5.3, 5.5, 5.6_

- [x] 6. Refactor ConnectorPicker to remove mock dependencies
  - [x] 6.1 Refactor `components/pipeline-workspace/connector-picker.tsx` to use stores
    - Remove `mockConnectors` import, replace with `useConnectorsStore().data`
    - Remove `mockSemanticModels` import, replace with data from the semantic model store/API
    - Map `Connector` records from the catalog store to `ConnectorDef`-compatible objects
    - Display empty-state message when connector catalog data is empty
    - _Requirements: 6.1, 6.3, 6.4, 6.5_

  - [x]* 6.2 Write unit tests for ConnectorPicker refactoring
    - Test that no mock imports remain
    - Test empty-state rendering when connector catalog is empty
    - Test correct mapping of Connector records to display
    - _Requirements: 6.1, 6.3, 6.4, 6.5_

- [x] 7. Remove mock data references and ensure data flow consistency
  - [x] 7.1 Remove unused mock data from pipeline-workspace modules
    - Verify and remove any remaining imports of `mockConnectors` or `mockSemanticModels` from `source-target-picker.tsx` and `connector-picker.tsx`
    - Clean up `lib/pipeline-workspace/mock/pipeline-builder-mock.ts` if no other consumers reference the removed exports
    - Ensure `useDataSourcesStore` is the sole data source for the sidebar's connection list
    - _Requirements: 6.1, 6.5, 8.1_

  - [x] 7.2 Verify store-driven data flow and error handling
    - Ensure sidebar invokes `Data_Sources_Store.fetch()` (not `apiClient` directly)
    - Ensure error state displays error indication with retry mechanism
    - Ensure new Data_Source created via wizard is appended to store and visible to all subscribers without page reload
    - _Requirements: 8.2, 8.3, 8.4_

  - [x]* 7.3 Write integration tests for store consistency
    - Test that creating a connection via wizard updates `Data_Sources_Store.data`
    - Test end-to-end flow: open sidebar → search → click card → verify node config → verify inspector opens
    - _Requirements: 8.3, 8.4_

- [x] 8. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document using `fast-check`
- Unit tests validate specific examples and edge cases
- The `findNonOverlappingPosition` utility already exists in `workspace-store.ts` and is reused directly
- Existing stores (`useDataSourcesStore`, `useConnectorsStore`, `useConnectionWizardStore`) are reused without modification

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.3"] },
    { "id": 1, "tasks": ["1.2", "1.4", "2.1"] },
    { "id": 2, "tasks": ["2.2", "2.3"] },
    { "id": 3, "tasks": ["2.4", "3.1", "3.2"] },
    { "id": 4, "tasks": ["3.3", "3.4", "5.1"] },
    { "id": 5, "tasks": ["5.2", "6.1"] },
    { "id": 6, "tasks": ["5.3", "6.2", "7.1"] },
    { "id": 7, "tasks": ["7.2"] },
    { "id": 8, "tasks": ["7.3"] }
  ]
}
```
