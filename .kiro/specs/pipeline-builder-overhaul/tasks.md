# Implementation Plan: Pipeline Builder Overhaul

## Overview

This plan implements five targeted changes to the Pipeline Builder: a landing page with create form + pipeline list, replacing modal-based node selection with a right sidebar, multi-step source/target connector pickers, renaming "Model" to "Semantic Models", and wiring full canvas state with mock data via Zustand. All tasks use TypeScript, React 19, Zustand 5, TanStack React Table, and Tailwind CSS with existing design tokens.

## Tasks

- [x] 1. Create PipelineBuilderStore and extend mock data
  - [x] 1.1 Define new types in `frontend/lib/pipeline-workspace/types.ts`
    - Add `PipelineListItem`, `CreatePipelineFormData`, `ConnectorDef`, `SemanticModelDef`, and `SidebarTab` types
    - _Requirements: 5.1, 5.2_
  - [x] 1.2 Add mock data to `frontend/lib/pipeline-workspace/mock-data.ts`
    - Add `mockPipelineList` array with 5 pipelines (Customer ETL Pipeline, Invoice Ingestion, Stock Sync, User Identity Transform, Claims Streaming)
    - Add `mockConnectors` array with table connectors (Bigquery, Databricks, Hana, Mongodb, Mssql, Oracle, Postgres, Redshift, Salesforce, Snowflake, Synapse), file connectors (Adls, Databricks, Gcs, Onedrive, S3, Sftp, Sharepoint, Smartsheet, Snowflake), and semantic model connectors
    - Add `mockSemanticModels` array with 5 models (Core Patient Schema, Global Invoice, Inventory Ledger, Customer Dimension, Sales Fact)
    - _Requirements: 5.3, 3.2, 4.4, 5.8, 6.2_
  - [x] 1.3 Create `frontend/stores/pipeline-builder-store.ts`
    - Implement `PipelineBuilderStore` with state: `pipelines`, `currentPipelineId`, `loading`, `error`
    - Implement actions: `loadPipelines`, `createPipeline`, `deletePipeline`, `openPipeline`, `closePipeline`
    - Follow existing Zustand store pattern from `frontend/stores/types.ts` (`BaseStoreState<T>`, `BaseStoreActions<T>`)
    - Initialize with mock pipeline list data on `loadPipelines`
    - `createPipeline` should generate an ID, add to list, and set `currentPipelineId`
    - `openPipeline` should set `currentPipelineId` and load the pipeline's nodes/connections into the workspace store
    - _Requirements: 5.1, 5.2, 5.3, 6.3_
  - [x] 1.4 Extend `WorkspaceStore` with sidebar state in `frontend/lib/pipeline-workspace/workspace-store.ts`
    - Add `sidebarOpen: boolean` and `sidebarTab: SidebarTab | null` to state
    - Add `setSidebarTab(tab)` action: if same tab and open → close; otherwise open with new tab and close inspector
    - Add `closeSidebar()` action
    - _Requirements: 2.3, 2.4_

- [x] 2. Checkpoint — Verify stores compile
  - Ensure all tests pass, ask the user if questions arise.

- [x] 3. Build the Builder Landing Page
  - [x] 3.1 Create `frontend/components/pipeline-workspace/builder-landing-page.tsx`
    - Render `CreatePipelineForm` section at top and `PipelineListTable` section below
    - Read pipeline list from `PipelineBuilderStore`
    - Call `loadPipelines()` on mount
    - Use existing design tokens and Tailwind classes for dark mode compatibility
    - _Requirements: 1.1, 1.7, 6.1, 6.4_
  - [x] 3.2 Implement `CreatePipelineForm` inline within `BuilderLandingPage`
    - Fields: Project dropdown (Healthcare Analytics, Finance Ops, Supply Chain, Customer Data Platform), Pipeline Name text input, Type dropdown (ETL, ELT, Ingestion, Transformation, Streaming), Version text input (default "1.0"), Environment dropdown (DEV, STAGING, PROD)
    - "Create Pipeline" button calls `PipelineBuilderStore.createPipeline()` which adds to list and sets `currentPipelineId`
    - _Requirements: 1.2, 1.3_
  - [x] 3.3 Implement `PipelineListTable` inline within `BuilderLandingPage`
    - Use existing `DataTable` component with TanStack Table column definitions
    - Columns: Pipeline Name, Project, Type, Version, Environment, Status (using `StatusBadge` with mapping: ACTIVE→healthy, DRAFT→pending, DEPRECATED→stopped), Last Updated
    - Row actions: "Open" button calls `openPipeline(id)`, "Delete" button triggers `ConfirmDialog` then calls `deletePipeline(id)`
    - _Requirements: 1.4, 1.5, 1.6, 1.7, 6.6_
  - [x] 3.4 Update `frontend/app/(authenticated)/pipelines/builder/page.tsx`
    - Add conditional rendering: if `currentPipelineId` is null → render `BuilderLandingPage`; otherwise render existing `PipelineWorkspacePage` layout
    - Import and use `PipelineBuilderStore` for the conditional check
    - _Requirements: 1.1, 1.3, 1.5_

- [x] 4. Checkpoint — Verify landing page renders
  - Ensure all tests pass, ask the user if questions arise.

- [x] 5. Build the right sidebar (NodeSidebar) and update TopBar
  - [x] 5.1 Create `frontend/components/pipeline-workspace/node-sidebar.tsx`
    - Layout: `w-80 border-l border-outline-variant bg-surface-container-lowest flex flex-col shrink-0` matching `InspectorPanel` pattern
    - Header: active tab title + close button
    - Body: render content based on `sidebarTab` from `WorkspaceStore` (source → SourceConnectorPicker, transform → TransformPicker, target → TargetConnectorPicker, semantic-models → SemanticModelsPicker)
    - _Requirements: 2.3, 2.6_
  - [x] 5.2 Update `frontend/components/pipeline-workspace/workspace-topbar.tsx`
    - Rename "Model" label to "SEMANTIC MODELS" in `nodeTypeItems`
    - Change tab click behavior: instead of opening modals, call `setSidebarTab()` on the workspace store
    - Add active tab visual highlight (`bg-primary text-on-primary`) when sidebar is open for that tab
    - Clicking active tab again closes sidebar (handled by `setSidebarTab` toggle logic)
    - _Requirements: 2.2, 2.3, 2.4, 4.1_
  - [x] 5.3 Remove existing modal components from the builder page
    - Remove `SourceSelectorModal`, `TransformSelectorModal`, and `TargetSelectorModal` imports and JSX from `frontend/app/(authenticated)/pipelines/builder/page.tsx`
    - Remove `sourceModalOpen`, `transformModalOpen`, `targetModalOpen` state fields and their setters (`setSourceModalOpen`, `setTransformModalOpen`, `setTargetModalOpen`) from `WorkspaceStore` in `frontend/lib/pipeline-workspace/workspace-store.ts`
    - Clean up any references to the removed modal state in `workspace-topbar.tsx` (already replaced by `setSidebarTab` in task 5.2)
    - _Requirements: 2.1_
  - [x] 5.4 Update `frontend/app/(authenticated)/pipelines/builder/page.tsx` workspace layout
    - Add `NodeSidebar` alongside `InspectorPanel` in the main content flex row
    - Ensure mutual exclusivity: opening sidebar closes inspector and vice versa (handled by store logic)
    - _Requirements: 2.1, 2.6_

- [x] 6. Implement Source/Target connector multi-step picker
  - [x] 6.1 Create `frontend/components/pipeline-workspace/source-connector-picker.tsx`
    - Multi-step flow with breadcrumb: "1. Type", "2. Source Location", "3. Properties", "4. Preview"
    - Step 1 (Type): Connector grid grouped by category (Table, File, Semantic Models) with filter dropdown ("All Types") and search input
    - Selected connector highlighted with blue border
    - Footer: Cancel + Next buttons; Next disabled until connector selected
    - Step 2 (Source Location): Placeholder form (reuse `DatabaseTreeBrowser` for table connectors)
    - Step 3 (Properties): Placeholder configuration form
    - Step 4 (Preview): Summary + confirm button
    - On confirm: add source node to canvas via `WorkspaceStore.addNode()` and close sidebar
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8_
  - [x] 6.2 Create `frontend/components/pipeline-workspace/target-connector-picker.tsx`
    - Same multi-step structure as `SourceConnectorPicker`
    - Rendered when Target tab is active in `NodeSidebar`
    - On confirm: add target node to canvas and close sidebar
    - _Requirements: 3.9_
  - [x] 6.3 Implement `TransformPicker` inline within `NodeSidebar`
    - Single-step grid of transform operations: Deduplication, Null Handling, Join, PII Masking, Aggregation, Filter, Rename Columns, Type Cast, Pivot, Unpivot
    - Reuse card layout pattern from existing `TransformSelectorModal`
    - On select + confirm: add transform node to canvas and close sidebar
    - _Requirements: 3.10, 2.5_

- [x] 7. Implement Semantic Models picker
  - [x] 7.1 Implement `SemanticModelsPicker` within `NodeSidebar`
    - Display list of semantic models from mock data with: model name, version, status badge (ACTIVE or DRAFT), entity count
    - "Add to Canvas" button per model: adds a model node to canvas via `WorkspaceStore.addNode()` and closes sidebar
    - _Requirements: 4.2, 4.3, 4.4, 4.5_

- [x] 8. Checkpoint — Verify sidebar, pickers, and semantic models work
  - Ensure all tests pass, ask the user if questions arise.

- [x] 9. Wire full pipeline canvas state with mock data
  - [x] 9.1 Wire `openPipeline` to load nodes and connections into `WorkspaceStore`
    - When "Customer ETL Pipeline" is opened, load the 7 default nodes and 6 connections from existing `defaultNodes`/`defaultConnections` mock data
    - For other pipelines, initialize with empty canvas
    - _Requirements: 5.4_
  - [x] 9.2 Verify existing canvas interactions work with new store wiring
    - Node click opens inspector in right sidebar (existing behavior preserved)
    - Node hover shows delete button (existing behavior preserved)
    - Edges render as smooth curved lines between connected nodes (existing behavior preserved)
    - Node deletion removes node and all associated connections from state (existing `removeNode` action)
    - New connections validated for cycles before adding (existing `addConnection` action)
    - _Requirements: 5.5, 5.6, 5.7, 5.9, 5.10_
  - [x] 9.3 Add "Back to Pipelines" navigation in workspace topbar
    - Add a back button/link in the workspace topbar that calls `PipelineBuilderStore.closePipeline()` to return to landing page
    - _Requirements: 1.1_

- [x] 10. Final checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- No new npm packages are introduced; all work uses existing dependencies (React 19, Zustand 5, TanStack React Table, Tailwind CSS)
- All components use existing design tokens and CSS custom properties for dark mode compatibility
- Existing UI components reused: `DataTable`, `StatusBadge`, `ConfirmDialog`, `Icon`, `WorkspaceModal`
- `NodeSidebar` and `InspectorPanel` are mutually exclusive — store logic ensures only one is open at a time
- The sidebar closes automatically after a node is added to the canvas
- The builder page URL (`/pipelines/builder`) is preserved; conditional rendering handles landing vs workspace view
