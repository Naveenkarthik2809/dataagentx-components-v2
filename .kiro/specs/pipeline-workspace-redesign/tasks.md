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

## Notes

- All node config schemas and category data live in a single mock file (`node-configs-mock.ts`) loaded via Zustand
- No component imports mock data directly — everything flows through the workspace store
- The existing `react-flow-adapter.ts` pattern continues; new node types get new React Flow node type mappings
- Config forms are entirely schema-driven — adding a new node type only requires adding an entry to the mock data file
- Panel sizes persist in the Zustand store across interactions
- Each task references specific requirements for traceability
