# Implementation Plan: Pipeline Workspace Redesign

## Overview

This plan implements the comprehensive pipeline workspace redesign in incremental steps. Each task builds on the previous, starting with data models and state management, then building UI components, and finally wiring everything together. The implementation uses TypeScript, React (Next.js App Router), React Flow (`@xyflow/react`), and Zustand for state management.

## Tasks

- [ ] 1. Extend type definitions and data models
  - [x] 1.1 Add new node types, config schema types, and tab types to `frontend/lib/pipeline-workspace/types.ts`
    - Add `NodeType` union members: `"ddl"`, `"transaction"`, `"join"`, `"merge"`, `"filter"`, `"aggregate"`, `"logic"`, `"rules"`, `"import"`, `"custom"`
    - Add `DdlSubtype` type: `"create-table" | "alter-table" | "drop-table"`
    - Add `TransactionSubtype` type: `"begin" | "commit" | "rollback"`
    - Add `ConfigFieldType`, `ConfigFieldValidation`, `ConditionalVisibility`, `ConfigField`, `NodeConfigSchema` interfaces
    - Add `NodeCardMeta`, `NodeCategory` interfaces for sidebar card data
    - Add `PipelineTab` interface with `id`, `label`, `pipelineId`, `isActive`, `isDirty`
    - Add `NodeRunResult` interface with `columns`, `rows`, `rowCount`, `executionTimeMs`, `error`
    - Add `PanelSizes` interface and `PANEL_CONSTRAINTS` constant
    - _Requirements: 2.4, 2.5, 5.1, 5.2, 6.3, 6.4, 6.5, 6.6, 8.1, 8.2, 9.1_

  - [x] 1.2 Create the single mock data file `frontend/lib/pipeline-workspace/mock/node-configs-mock.ts`
    - Define `NodeConfigSchema` entries for all supported node types: source-table, create-table, alter-table, drop-table, begin-transaction, commit, rollback, transform-pipeline, join, merge, filter, aggregate, logic, rules, import, semantic-model, custom
    - Define `NodeCategory` array with all categories: "Source/Target", "Transform", "Join/Merge", "Logic", "Rules", "DDL/Transaction", "Import", "Source/Dest Mode", "Semantic Model", "Custom"
    - Each category entry includes `NodeCardMeta` items with icon, label, description, and defaultConfig
    - Each schema entry includes field definitions with types, labels, validation rules, default values, conditional visibility, and layout order
    - Support field types: text, number, select, multi-select, boolean, textarea, column-definition-list
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 7.1, 7.2_

- [ ] 2. Extend Zustand stores with new state and actions
  - [x] 2.1 Extend `useWorkspaceStore` with Add Node Sidebar, config schema, panel sizes, and node execution state
    - Add state: `addNodeSidebarOpen`, `addNodeSearchQuery`, `nodeConfigSchemas` (Map of nodeType → NodeConfigSchema), `nodeCategories` (NodeCategory[])
    - Add state: `nodeRunDrawerOpen`, `nodeRunDrawerHeight`, `nodeRunningNodeId`, `nodeRunStatus`, `nodeRunResult`
    - Add state: `panelSizes` (PanelSizes with aiChatWidth, configSidebarWidth, nodeRunDrawerHeight)
    - Add state: `configSidebarOpen` (derived from selected node)
    - Add actions: `toggleAddNodeSidebar`, `setAddNodeSearchQuery`, `loadNodeConfigData` (loads from mock file on init)
    - Add actions: `runNode(nodeId)`, `closeNodeRunDrawer`, `setNodeRunDrawerHeight`
    - Add actions: `setPanelSize(panel, size)`, `getNodeConfigSchema(nodeType)`
    - Ensure `loadNodeConfigData` is called on store initialization to load all schemas and categories from the mock file
    - _Requirements: 1.2, 1.8, 3.1, 3.2, 3.3, 3.7, 5.6, 5.7, 5.8, 5.10, 6.7, 6.8, 7.6, 8.5_

  - [x] 2.2 Extend `usePipelineBuilderStore` with tab management state and actions
    - Add state: `tabs` (PipelineTab[]) with initial default tab
    - Add actions: `addTab()` — appends new empty tab, sets as active
    - Add actions: `closeTab(tabId)` — removes tab, activates adjacent; if last tab, creates new default
    - Add actions: `switchTab(tabId)` — saves current canvas state, loads target tab's canvas state
    - Add actions: `reorderTabs(fromIndex, toIndex)` — reorders without changing active tab
    - Ensure canvas state is preserved for inactive tabs in `pipelineCanvasMap`
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6_

- [x] 3. Checkpoint — Ensure stores compile and state shape is correct
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 4. Build the Add Node Sidebar component
  - [x] 4.1 Create `frontend/components/pipeline-workspace/add-node-sidebar.tsx`
    - Slide-out panel on the left side of the canvas, triggered by `addNodeSidebarOpen` from store
    - Search input at the top that filters cards across all categories via `addNodeSearchQuery`
    - Collapsible category headers that expand to show a 2-column grid of NodeCards
    - When search is empty, all categories display in collapsed state
    - When search matches cards across multiple categories, expand matching categories and highlight matched cards
    - Close on click-outside or close button (sets `addNodeSidebarOpen: false`)
    - _Requirements: 1.2, 1.3, 1.4, 1.5, 1.6, 1.8, 7.1, 7.3, 7.4, 7.5_

  - [x] 4.2 Create `frontend/components/pipeline-workspace/node-card.tsx` (new version for Add Node Sidebar)
    - Displays icon, label, and brief description in a card format
    - On click, calls `addNode` on the workspace store with the node type, a default position, and defaultConfig from the card metadata
    - Consistent card dimensions for 2-column grid layout
    - _Requirements: 1.7, 7.2, 7.3_

  - [x] 4.3 Add the "+" icon button to the React Flow canvas that triggers the Add Node Sidebar
    - Place an "add node" icon button on the canvas (e.g., in the React Flow controls panel or as a floating button)
    - On click, toggle `addNodeSidebarOpen` in the workspace store
    - _Requirements: 1.1, 1.2_

- [ ] 5. Implement the DDL/Transaction category
  - [x] 5.1 Add DDL/Transaction entries to the mock data file
    - Add "DDL/Transaction" category with cards: "Create Table", "Alter Table", "Drop Table", "Begin Transaction", "Commit", "Rollback"
    - DDL cards create nodes with `type: "ddl"` and appropriate subtype in config
    - Transaction cards create nodes with `type: "transaction"` and subtype (begin, commit, rollback) in config
    - Remove any DDL operations from the Transform category
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6_

- [ ] 6. Build the Workspace Layout Overhaul
  - [x] 6.1 Refactor `frontend/components/pipeline-workspace/workspace-topbar.tsx` into the new Top Bar
    - Display: back button, pipeline name (editable), branch selector dropdown, schemas button
    - Remove the horizontal node-type toolbar (Row 2) — this is replaced by the Add Node Sidebar
    - Keep runtime environment selector, dry-run, run, and publish buttons
    - _Requirements: 4.1, 1.9_

  - [x] 6.2 Create the secondary bar with View Switch and Pipeline Tab Bar
    - Create `frontend/components/pipeline-workspace/pipeline-tab-bar.tsx`
    - Render below the Top Bar: View Switch (file/graph toggle) on the left, Pipeline Tabs on the right
    - Chrome-style tabs with close buttons, add-tab button
    - On tab click → `switchTab(tabId)`, on close → `closeTab(tabId)`, on add → `addTab()`
    - _Requirements: 4.2, 4.3, 4.4, 4.5, 4.6_

  - [x] 6.3 Reorganize the workspace layout with chat, canvas, and config sidebar
    - Modify the pipeline builder page layout to position: full-height AI chat panel on the left, React Flow canvas in the center, Config Sidebar on the right
    - Config Sidebar shows when a node is selected, hides when no node is selected
    - Canvas fills the remaining center space between chat and config sidebar
    - _Requirements: 4.7, 4.8, 4.9, 4.10_

- [x] 7. Checkpoint — Ensure layout renders correctly
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 8. Build the Dynamic Config Sidebar
  - [x] 8.1 Create `frontend/components/pipeline-workspace/dynamic-config-sidebar.tsx`
    - Reads `selectedNodeId` from the workspace store
    - Fetches `NodeConfigSchema` for the selected node's type via `getNodeConfigSchema(nodeType)` from the store
    - Dynamically renders form fields based on the schema: text, number, select, multi-select, boolean, textarea, column-definition-list
    - Each field reads its current value from the node's config in the workspace store
    - On each field change, calls `updateNodeConfig(nodeId, { fieldName: newValue })` for real-time updates
    - Supports conditional field visibility: shows/hides fields based on `visibleWhen` rules
    - Handles both create (new node with defaults) and update (existing node config) scenarios
    - If no schema found for node type, displays fallback message
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 5.10, 6.9, 6.10_

  - [x] 8.2 Create individual field renderer components
    - Create `frontend/components/pipeline-workspace/config-fields/text-field.tsx`
    - Create `frontend/components/pipeline-workspace/config-fields/number-field.tsx`
    - Create `frontend/components/pipeline-workspace/config-fields/select-field.tsx`
    - Create `frontend/components/pipeline-workspace/config-fields/multi-select-field.tsx`
    - Create `frontend/components/pipeline-workspace/config-fields/boolean-field.tsx`
    - Create `frontend/components/pipeline-workspace/config-fields/textarea-field.tsx`
    - Create `frontend/components/pipeline-workspace/config-fields/column-definition-list-field.tsx`
    - Each field component accepts the `ConfigField` schema, current value, and onChange handler
    - Each field applies validation rules (required, minLength, maxLength, pattern) and shows inline errors
    - _Requirements: 5.1, 5.6, 6.4, 6.5_

- [ ] 9. Build the Per-Node Execution with Results Drawer
  - [x] 9.1 Add a "Run" button to selected nodes (on the node or in the Config Sidebar)
    - When a node is selected, display a "Run" action button
    - On click, calls `runNode(nodeId)` on the workspace store
    - Disable Run button if another node is already executing
    - _Requirements: 3.1, 3.2_

  - [x] 9.2 Create `frontend/components/pipeline-workspace/node-run-drawer.tsx`
    - Bottom drawer that opens when `nodeRunDrawerOpen` is true
    - Shows loading/progress indicator while `nodeRunStatus === 'running'`
    - On success, displays result data in a tabular preview format (columns + rows)
    - On error, displays error message and diagnostic information
    - Uses the same visual style as the existing `pipeline-runner.tsx` drawer
    - Close button updates `nodeRunDrawerOpen: false` in the store
    - _Requirements: 3.3, 3.4, 3.5, 3.6, 3.7_

- [ ] 10. Implement Resizable Drawers and Panels
  - [x] 10.1 Create `frontend/components/pipeline-workspace/resizable-panel.tsx`
    - Generic wrapper component that adds a drag handle to any panel edge
    - Accepts `direction` (horizontal/vertical), `minSize`, `maxSize`, `currentSize`, `topOffset`, `onResize`
    - On drag, calculates new size respecting min/max constraints
    - Maintains offset from the Top Bar (panels never overlap the header)
    - _Requirements: 8.1, 8.2, 8.3, 8.4_

  - [x] 10.2 Wrap AI chat panel, Config Sidebar, and Node Run Drawer with ResizablePanel
    - AI chat panel: horizontal resize (left edge), min 240px, max 480px
    - Config Sidebar: horizontal resize (left edge), min 280px, max 520px
    - Node Run Drawer: vertical resize (top edge), min 150px, max 600px
    - On resize, persist size to workspace store via `setPanelSize`
    - Canvas dynamically adjusts its available area when panels resize
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6_

- [ ] 11. Wire everything together and integrate into the pipeline builder page
  - [x] 11.1 Update `frontend/app/(authenticated)/pipelines/builder/page.tsx` with the new layout
    - Compose: WorkspaceTopBar → SecondaryBar (ViewSwitch + TabBar) → Main area (AI Chat | Canvas + AddNodeSidebar | ConfigSidebar) → NodeRunDrawer (bottom)
    - Ensure the Add Node Sidebar overlays/slides over the canvas from the left
    - Ensure all panels respect the top-bar offset
    - Connect all components to their respective store slices
    - _Requirements: 4.1, 4.2, 4.7, 4.8, 4.9, 4.10, 8.3, 8.4_

  - [x] 11.2 Ensure store initialization loads mock data on workspace mount
    - Call `loadNodeConfigData()` when the workspace mounts (or use Zustand middleware for lazy init)
    - Verify that `getNodeConfigSchema` returns correct schemas for all node types
    - Verify that category/card data flows from store to Add Node Sidebar
    - _Requirements: 6.7, 6.8, 5.10_

  - [x] 11.3 Connect tab switching to canvas state persistence
    - When switching tabs, save current canvas (nodes, connections) to `pipelineCanvasMap`
    - Load target tab's canvas state into the workspace store
    - Ensure the Config Sidebar updates when the active tab changes (new selected node or none)
    - _Requirements: 9.2, 9.3, 9.6_

- [x] 12. Final checkpoint — Ensure all components render and interact correctly
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 13. Fix back navigation button in pipeline builder workspace
  - [x] 13.1 Update the back button in `workspace-topbar.tsx` to use Next.js router navigation
    - Import `useRouter` from `next/navigation`
    - Replace `usePipelineBuilderStore.getState().closePipeline()` with `router.push("/pipelines/dashboard")` followed by `closePipeline()`
    - Ensure the pipeline canvas state is saved before navigating away
    - The back button should navigate the user to the pipelines dashboard page (`/pipelines/dashboard`)

- [ ] 14. Make Agent Chat take full height and width of resizable sidebar
  - [x] 14.1 Update `agent-chat-sidebar.tsx` to fill the entire resizable panel
    - Remove the hardcoded `w-[360px]` width class from the root container
    - Replace with `w-full h-full` so the component fills whatever size the parent `ResizablePanel` provides
    - Ensure the flex column layout stretches to fill the full height (already uses `flex flex-col` but verify `h-full` is applied)
    - The messages area should remain `flex-1 overflow-y-auto` to fill available vertical space
    - The input area should remain `shrink-0` at the bottom

- [ ] 15. Move Pipeline Tabs to the left end of the tab bar
  - [x] 15.1 Update `pipeline-tab-bar.tsx` layout to show tabs on the left
    - Change the tab bar layout from `justify-between` to `justify-start` (or use a left-aligned flex layout)
    - Move the Pipeline Tabs to the left side (before or alongside the View Switch)
    - Keep the View Switch on the far left, then tabs immediately after
    - Ensure tabs still support overflow scrolling when many tabs are open
    - The add-tab "+" button should remain at the end of the tab list

- [ ] 16. Add inline pipeline name editor in the top bar
  - [x] 16.1 Improve the existing inline name editor in `workspace-topbar.tsx`
    - The inline editor already exists (click pipeline name to edit) — verify it works correctly
    - Ensure the edit input has proper styling: visible border, adequate width, and clear focus state
    - On blur or Enter, save the name; on Escape, cancel editing
    - Show a subtle edit icon or underline hint on hover to indicate the name is editable
    - Ensure the name updates in the active tab label when changed (sync with `usePipelineBuilderStore` tab label)

- [ ] 17. Fix dual sidebar issue — show only one sidebar when clicking a node
  - [x] 17.1 Update node selection logic to close conflicting sidebars
    - When a node is selected and `configSidebarOpen` becomes true, ensure `sidebarOpen` (NodeSidebar) and `inspectorOpen` are set to false
    - Update the `selectNode` action in `workspace-store.ts` to explicitly close the NodeSidebar and Inspector when opening the Config Sidebar
    - When `setSidebarTab` or `toggleInspector` is called, close the Config Sidebar (`configSidebarOpen: false`) and deselect nodes
    - Only ONE right-side panel should be visible at a time: either Config Sidebar OR NodeSidebar OR Inspector
  - [x] 17.2 Update the page layout to enforce mutual exclusivity of right panels
    - In `page.tsx`, ensure the rendering conditions are mutually exclusive:
      - Show `DynamicConfigSidebar` when `configSidebarOpen && !sidebarOpen && !inspectorOpen`
      - Show `NodeSidebar` when `sidebarOpen && !configSidebarOpen`
      - Show `InspectorPanel` when `inspectorOpen && !sidebarOpen && !configSidebarOpen`
    - Remove the current condition `{inspectorOpen && !sidebarOpen && <InspectorPanel />}` and replace with the mutually exclusive logic

- [ ] 18. Integrate connection wizard auth config flow into the Config Sidebar
  - [x] 18.1 Add connection wizard mock data to the pipeline workspace node config
    - Import the `ConnectorAuthConfig` data from `frontend/lib/mock/generators/connection-wizard.ts`
    - For source-table and destination node types, add an "Authentication" section to the config sidebar that renders the same auth fields as the connection wizard
    - Map the connection wizard `AuthField` types to the existing `ConfigField` types used by the dynamic config sidebar
    - Create a utility function `mapAuthFieldsToConfigFields(authFields: AuthField[]): ConfigField[]` in `frontend/lib/pipeline-workspace/mock/node-configs-mock.ts`
  - [x] 18.2 Render connector-specific auth forms in the Config Sidebar
    - When a source-table or destination node is selected, show a "Connection" section at the top of the config sidebar
    - Display a connector type selector (e.g., BigQuery, Postgres, Snowflake) that loads the corresponding `ConnectorAuthConfig`
    - Dynamically render the auth method selector and auth fields based on the selected connector
    - Reuse the `buildZodSchema` and `buildDefaultValues` utilities from `frontend/lib/schemas/connection-wizard.ts` for validation
    - Store the auth config values in the node's config under a `connectionAuth` key

- [ ] 19. Redesign Source Table Config Sidebar as a 3-stage wizard
  - [x] 19.1 Create `frontend/components/pipeline-workspace/source-config-wizard.tsx` with 3-stage stepper
    - Replace the current `ConnectionAuthSection` in the Config Sidebar for source-table nodes with a full 3-stage wizard
    - Stage indicator/breadcrumb at the top showing: 1. Configure Auth → 2. Discover Schemas → 3. Preview
    - Wizard state managed locally: `currentStage`, `authConfig`, `selectedTables`, `selectedColumns`
    - Render inside the Config Sidebar (right panel) when a source-table node is selected
  - [x] 19.2 Implement Stage 1: Configure Auth
    - Show dynamic auth form based on the node's connector type (from `canvasNode.config.connector`)
    - Load the matching `ConnectorAuthConfig` from `connectorAuthConfigs` using the connector ID
    - Render auth method selector (if multiple methods available) and dynamic auth fields using `mapAuthFieldsToConfigFields`
    - Add a "Select Existing" button at the top of the stage
    - When "Select Existing" is clicked, show a dropdown/list of existing connections from the connections store (`useConnectionWizardStore` or connections data) filtered by the selected connector type
    - If user selects an existing connection, auto-fill all auth fields from that connection's `wizardSnapshot.authConfig` and auto-advance to Stage 2
    - "Next" button validates required fields and advances to Stage 2
    - Store auth values in node config under `connectionAuth` key
  - [x] 19.3 Implement Stage 2: Discover Schemas (table/column selection with checkboxes)
    - After auth is configured, show a tree browser: databases → schemas → tables → columns
    - Reuse the mock data pattern from `DatabaseTreeBrowser` (databases, schemas, tables with columns)
    - Tables are selectable via checkboxes (multi-select)
    - When a table is expanded, show its columns as checkboxes (select/deselect individual columns)
    - "Select All" / "Deselect All" buttons for convenience
    - Show selected count summary (e.g., "3 tables, 12 columns selected")
    - "Next" button advances to Stage 3
    - Store selections in node config under `selectedTables` and `selectedColumns` keys
  - [x] 19.4 Implement Stage 3: Preview
    - Show a read-only summary of the configuration:
      - Connector type and auth method
      - Selected tables with their column counts
      - Total rows estimate (from mock data)
    - "Confirm" button saves all config to the node and closes the wizard (returns to normal config view)
    - "Back" button returns to Stage 2
  - [x] 19.5 Integrate the wizard into `DynamicConfigSidebar`
    - When a source-table node is selected, render `SourceConfigWizard` instead of the generic `ConnectionAuthSection` + schema fields
    - If the node already has a completed config (all 3 stages done), show a summary view with an "Edit" button to re-enter the wizard
    - Other node types continue to use the existing `DynamicConfigSidebar` behavior

- [ ] 20. Make NodeSidebar (old right panel) resizable
  - [x] 20.1 Add resize handle to `frontend/components/pipeline-workspace/node-sidebar.tsx`
    - Add a drag handle on the left edge of the NodeSidebar (same pattern as AddNodeSidebar)
    - Min width: 360px, Max width: 600px
    - Store width in local state (or workspace store under `panelSizes.nodeSidebarWidth`)
    - Replace the hardcoded `w-[480px]` with dynamic width via inline style

- [ ] 21. Fix source-table node click to show SourceConfigWizard instead of InspectorPanel
  - [x] 21.1 Update `PipelineRectNode` click handler to not open Inspector
    - In `frontend/components/pipeline-workspace/flow-nodes/pipeline-rect-node.tsx`, modify `handleClick`:
      - Remove the `toggleInspector(canvasNode.id)` call from the click handler
      - Only call `selectNode(canvasNode.id)` — this opens the Config Sidebar which renders the SourceConfigWizard for source-table nodes and DynamicConfigSidebar for others
      - The Inspector can still be accessed via double-click or hover toolbar if needed
    - This ensures clicking any node opens the Config Sidebar (right panel) with the appropriate content:
      - source-table → SourceConfigWizard (3-stage wizard)
      - other nodes → DynamicConfigSidebar (schema-driven form)
  - [x] 21.2 Ensure the Config Sidebar is properly resizable for the wizard
    - Verify the existing ResizablePanel wrapper in `page.tsx` works correctly
    - The Config Sidebar already uses `ResizablePanel` with min 280px / max 520px — confirm this applies when the wizard is shown

- [ ] 22. Fix "No auth configuration found" for most connectors
  - [x] 22.1 Update connector IDs in `nodeCategories` (Source/Target) to match `connectorAuthConfigs` IDs
    - In `frontend/lib/pipeline-workspace/mock/node-configs-mock.ts`, update the `defaultConfig.connector` values:
      - `"postgres"` → `"postgresql"`
      - `"mssql"` → `"mysql"` (or add a new auth config for MSSQL)
      - `"oracle"` → add auth config or map to generic
      - `"hana"` → add auth config or map to generic
      - `"synapse"` → add auth config or map to generic
      - `"google-analytics"` → add auth config or map to generic
      - `"quickbooks"` → add auth config or map to generic
      - `"adls"` → map to `"azure blob"`
      - `"onedrive"` → add auth config or map to generic
      - `"sharepoint"` → add auth config or map to generic
      - `"smartsheet"` → add auth config or map to generic
      - `"google-sheets"` → add auth config or map to generic
      - `"excel"` → add auth config or map to generic
      - `"kafka"` → `"apache kafka"`
      - `"s3"` → `"amazon s3"`
      - `"rest-api"` → `"rest api"`
    - For connectors without a matching auth config, either:
      - Add a new `ConnectorAuthConfig` entry in `connection-wizard.ts`, OR
      - Create a generic fallback auth config (host/port/username/password) in the wizard component
  - [x] 22.2 Add fallback auth config in `SourceConfigWizard` for unmatched connectors
    - If `connectorAuthConfigs.find(c => c.connectorId === connectorId)` returns null, show a generic auth form with: host, port, username, password, SSL toggle
    - This ensures every connector can at least show a basic auth form

- [ ] 23. Remove duplicate View Switch toggle from the top bar
  - [x] 23.1 Remove the View Switch (Graph/Files toggle) from `workspace-topbar.tsx`
    - The View Switch already exists in `pipeline-tab-bar.tsx` (the secondary bar below)
    - Remove the `{/* View toggle */}` section from the top bar's left section in `frontend/components/pipeline-workspace/workspace-topbar.tsx`
    - Keep only the back button and pipeline name in the top bar's left section

- [ ] 24. Change onboarding from "ETL" to "ELT" and lock runtime after selection
  - [x] 24.1 Update the pipeline onboarding page to show "ELT" instead of "ETL"
    - In the pipeline onboarding component, change "Standard ETL Pipeline" to "Standard ELT Pipeline"
    - Change the template ID from `"etl-standard"` to `"elt-standard"` (or just update the label)
    - Update the description text accordingly
  - [x] 24.2 Lock the runtime selector in the workspace top bar after initial selection
    - The runtime chosen on the onboarding page should be set and then disabled/locked in the workspace header
    - In `workspace-topbar.tsx`, make the runtime dropdown disabled (non-clickable) — show the selected runtime but don't allow changing it
    - Add a visual indicator that it's locked (e.g., a lock icon or grayed-out state)
    - The runtime can only be changed by going back to the onboarding/creation flow

- [ ] 25. Add Begin/Commit/Rollback to DDL/Transaction sidebar and create full config schemas for all DDL/Transaction nodes
  - [x] 25.1 Update `NodeConfigSchema` entries in `node-configs-mock.ts` for all DDL/Transaction node types
    - Replace the existing minimal schemas with full field definitions matching the reference UI:
    - **Create Table**: Database (select), Schema (select), Table (text, editable), Table Type (select: Permanent/Temporary/Transient), Columns (column-definition-list), Default DDL Collation (text, optional), Primary Keys (text, optional), Clustering Keys (text, optional), IF NOT EXISTS (boolean)
    - **Alter Table**: Database (select), Schema (select), Table (text), Operation (select: Add Column/Drop Column/Rename Column/Modify Type/Add Constraint/Drop Constraint), Column Name (text), Column Type (text, visible when operation is add/modify), New Name (text, visible when operation is rename), Constraint (text, visible when operation is add-constraint)
    - **Drop Table**: Database (select), Schema (select), Table (text), IF EXISTS (boolean), CASCADE (boolean)
    - **Create External Table**: Database (select), Schema (select), Table (text), Location (text — S3/GCS/Azure path), File Format (select: CSV/JSON/Parquet/Avro/ORC), Partition Columns (text, optional), Auto Refresh (boolean)
    - **Create Stream**: Database (select), Schema (select), Stream Name (text), Source Object (text — table or view name), Append Only (boolean), Show Initial Rows (boolean)
    - **Delete Tables**: Database (select), Schema (select), Tables (multi-select or text — comma-separated list), IF EXISTS (boolean)
    - **Refresh External Table**: Database (select), Schema (select), Table (text), Subpath (text, optional)
    - **SQL Script**: Database (select, optional), Schema (select, optional), SQL Code (textarea), Execution Mode (select: Sequential/Parallel)
    - **Truncate Table**: Database (select), Schema (select), Table (text), IF EXISTS (boolean)
    - **Begin Transaction**: Isolation Level (select: Read Committed/Repeatable Read/Serializable), Read Only (boolean), Timeout in seconds (number)
    - **Commit**: Comment (text, optional — for audit logging)
    - **Rollback**: Savepoint (text, optional), Reason (textarea, optional — for audit logging)
    - All schemas should use shared Database/Schema select options: Database options = ["SNOWFLAKE", "ANALYTICS_DB", "RAW_DB", "STAGING_DB"], Schema options = ["[Environment Default]", "PUBLIC", "STAGING", "RAW", "ANALYTICS", "MARTS"]
  - [x] 25.2 Ensure the `DynamicConfigSidebar` renders these fields correctly for DDL/Transaction nodes
    - When a DDL or Transaction node is selected, the Config Sidebar should render the full schema-driven form (not the source wizard)
    - Verify conditional visibility works (e.g., Column Type only shows when Operation is "Add Column" or "Modify Type")
    - Verify column-definition-list field type renders properly for Create Table's Columns field
  - [x] 25.3 Make Database dropdown options runtime-aware
    - The Database select field options should be based on the selected runtime environment (from workspace store `runtimeEnvironment`)
    - If runtime is "snowflake": show Snowflake databases ["SNOWFLAKE", "ANALYTICS_DB", "RAW_DB", "STAGING_DB"]
    - If runtime is "databricks": show Databricks catalogs ["hive_metastore", "unity_catalog", "analytics", "raw"]
    - If runtime is "dataagentx": show DataAgentX databases ["default", "analytics", "staging", "raw"]
    - Read `runtimeEnvironment` from the workspace store in the DynamicConfigSidebar and pass it to the schema or use it to filter options
    - Create a helper `getRuntimeDatabases(runtime: string)` and `getRuntimeSchemas(runtime: string)` in `node-configs-mock.ts`

- [ ] 26. Add Target Table + Column Mapping stage to Source Config Wizard
  - [x] 26.1 Add Stage 2.5 (Target Table Selection) between Discover Schemas and Preview
    - Update the wizard to have 4 stages: 1. Configure Auth → 2. Discover Schemas → 3. Target & Mapping → 4. Preview
    - Stage 3 (Target & Mapping) shows:
      - **Target Table** dropdown — lists available tables from the selected runtime (use mock data based on runtime)
      - **Load Columns** button — when clicked, opens a mapping drawer/modal
    - The mapping drawer shows a dual-list transfer UI (like the screenshot):
      - Left panel: "Load columns" — available source columns from selected tables (from Stage 2)
      - Right panel: "Selected Load columns" — columns mapped to target
      - Transfer buttons (>>, >, <, <<) to move columns between lists
      - Search in both panels
      - Save/Cancel buttons
    - Store target table and column mappings in node config under `targetTable` and `columnMappings` keys
  - [x] 26.2 Update Stage 4 (Preview) to include target table and mapping info
    - Show target table name in the preview summary
    - Show mapped column count (e.g., "5 of 12 columns mapped to HIVE_STAGING_TABLE")
    - Show Format and File Type if applicable
  - [x] 26.3 Create the column mapping drawer component
    - Create `frontend/components/pipeline-workspace/column-mapping-drawer.tsx`
    - Dual-list transfer UI with:
      - Left: available source columns (from selected tables in Stage 2)
      - Right: selected/mapped columns for the target
      - Transfer buttons: move right (>), move all right (>>), move left (<), move all left (<<)
      - Reorder buttons: move up (^), move down (v)
      - Search filter in both panels
      - "Use Grid Variable" toggle at top (optional)
    - Props: `sourceColumns: Column[]`, `selectedColumns: Column[]`, `onSave: (selected: Column[]) => void`, `onCancel: () => void`

- [x] 27. Replace "Run" button with "Save" in Config Sidebar and Source Wizard
  - [x] 27.1 Replace "Run" with "Save" in `DynamicConfigSidebar`
    - Change the bottom button from "Run" to "Save" for all node types
    - On click, save the current config to the node (already happens via `updateNodeConfig`) and close the sidebar
    - Run is only available via the node hover toolbar on the canvas
  - [x] 27.2 Add close button (×) to the top of the Config Sidebar
    - Add a close/× button in the header area of `DynamicConfigSidebar` and `SourceConfigWizard`
    - On click, deselect the node and close the config sidebar (`deselectAll()`)

- [x] 28. Fix "+" Add Node button visibility — always show on canvas
  - [x] 28.1 Move the "+" Add Node button outside the `!agentChatOpen` conditional
    - Currently the "+" button is inside the `{!agentChatOpen && (...)}` block in `page.tsx`, so it only shows when agent chat is closed
    - Move it outside that block so it always renders on the canvas (top-left corner)
    - The Agent toggle button should remain inside the `!agentChatOpen` conditional (only shows when chat is closed)
    - The "+" Add Node button should always be visible regardless of chat state

- [x] 29. Auto-save pipeline state as draft and persist to pipeline listing
  - [x] 29.1 Implement auto-save on every workspace action
    - After any node add/remove/move, connection change, or config update, auto-save the current canvas state to `pipelineCanvasMap` in `usePipelineBuilderStore`
    - Use a debounced save (300ms) to avoid excessive writes
    - Add a `lastSavedAt` timestamp to the pipeline state
    - Show a subtle "Saved" indicator in the top bar (auto-dismiss after 2s)
  - [x] 29.2 Ensure new pipelines appear in the pipeline listing store
    - When a pipeline is created (from onboarding), it should immediately appear in `usePipelineBuilderStore.pipelines` with status "DRAFT"
    - When the user navigates back to the pipeline dashboard, the new pipeline should be visible in the list
    - Store all workspace state (nodes, connections, config) so when the user re-opens the pipeline, everything is restored
  - [x] 29.3 Restore workspace state when re-opening a pipeline
    - When `openPipeline(id)` is called, load the saved canvas state from `pipelineCanvasMap`
    - Restore all nodes with their configs, connections, and positions
    - Restore the pipeline name, runtime environment, and draft status
    - The user should see exactly where they left off

- [x] 30. Make runtime environment the destination — dynamic schema browser
  - [x] 30.1 Create runtime-aware schema data in mock
    - In `node-configs-mock.ts`, add mock data for each runtime's full schema tree:
      - Snowflake: databases → schemas → tables → columns (with types)
      - Databricks: catalogs → schemas → tables → columns
      - DataAgentX: databases → schemas → tables → columns
    - Each table should have: name, columns (name + type), row count estimate
    - This data is used by the Schema Browser, DDL operations, and Target Table selection
  - [x] 30.2 Update the Schema Browser panel (`SchemaBrowserPanel`) to show runtime-specific data
    - Read `runtimeEnvironment` from workspace store
    - Show the selected runtime's databases, schemas, tables, and columns in a tree view
    - When clicking a table, expand to show table info (columns, types, row count)
    - Add inline "add" placeholder rows at the end of tables list and columns list — clicking the placeholder creates a new item with an inline editor
    - Double-clicking an existing table or column name opens an inline editor to rename/update it
    - Follow the same inline-edit pattern used in the schema discovery tree (click to add, double-click to edit)
    - **Create provision**: At the end of each schema's table list, show a "+ New Table" link. Clicking it shows an inline form to enter table name and confirm. At the end of each table's column list, show an "ADD COLUMN" inline form with: Column name (text input), Type (select: STRING/INTEGER/TIMESTAMP/DECIMAL/BOOLEAN/JSONB), Nullable (checkbox), Add/Cancel buttons
    - **Update provision**: Double-clicking a table name opens inline rename editor. Double-clicking a column shows inline editor to change name/type/nullable. Changes are saved to the runtime schema mock data in the store
    - Tables should be expandable to show column details
  - [x] 30.3 Update all DDL node config schemas to use dynamic runtime data
    - The Database dropdown in DDL nodes should call `getRuntimeDatabases(runtime)` dynamically
    - The Schema dropdown should call `getRuntimeSchemas(runtime)` dynamically
    - The Table field should show available tables from the selected database/schema (from the runtime mock data)
    - For "Create Table" — user can type a new table name (text field)
    - For "Alter Table", "Drop Table", "Truncate Table" — show existing tables as select options
  - [x] 30.4 Update Source Config Wizard target table selection to use runtime schema data
    - In Stage 3 (Target & Mapping), the target table dropdown should show tables from the selected runtime's schema
    - First show Database selector, then Schema selector, then Table selector (cascading)
    - Columns for mapping should come from the selected target table's column definitions
    - All data is dynamic based on the selected runtime environment

## Notes

- All node config schemas and category data live in a single mock file (`node-configs-mock.ts`) loaded via Zustand
- No component imports mock data directly — everything flows through the workspace store
- The existing `react-flow-adapter.ts` pattern continues; new node types get new React Flow node type mappings
- Config forms are entirely schema-driven — adding a new node type only requires adding an entry to the mock data file
- Panel sizes persist in the Zustand store across interactions
- Each task references specific requirements for traceability
