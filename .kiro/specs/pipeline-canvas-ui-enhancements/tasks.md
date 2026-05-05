# Implementation Plan: Pipeline Canvas UI Enhancements

## Overview

This plan implements five UI enhancements to the pipeline workspace: collapsible pipeline sidebar, agent chat sidebar, canvas dot grid visibility improvement, schema browser panel, and repositioning all sidebars to the right side. Tasks are ordered by dependency: types/state first, then components, then integration/wiring, then tests.

## Tasks

- [x] 1. Define new types and extend existing type definitions
  - [x] 1.1 Add `SchemaTreeNode` interface and extend `SidebarTab` type in `frontend/lib/pipeline-workspace/types.ts`
    - Add `SchemaTreeNode` interface with `id`, `name`, `type` (schema | tables-folder | views-folder | table | view), and optional `children` array
    - Add `"schemas"` to the `SidebarTab` union type
    - _Requirements: 4.1, 4.3_
  - [x] 1.2 Create `ChatMessage` and `AgentChatStore` interfaces in `frontend/stores/agent-chat-store.ts`
    - Define `ChatMessage` interface with `id`, `role` (user | assistant), `content`, `timestamp`
    - Define `AgentChatStore` interface with state (`isOpen`, `messages`, `activeModelId`, `inputValue`) and actions (`openChat`, `closeChat`, `toggleChat`, `sendMessage`, `setActiveModel`, `setInputValue`, `clearMessages`)
    - Implement the Zustand store with `create` following existing patterns
    - Default `activeModelId` to first LLM-type model from `@/lib/mock/generators`
    - _Requirements: 2.5, 2.8, 2.9, 2.10, 2.11_

- [x] 2. Extend workspace store with sidebar collapse state
  - [x] 2.1 Add `pipelineSidebarCollapsed` state and actions to `useWorkspaceStore`
    - Add `pipelineSidebarCollapsed: boolean` to state (default `false`)
    - Add `togglePipelineSidebar` and `setPipelineSidebarCollapsed` actions
    - Initialize from `localStorage` key `pipeline-sidebar-collapsed` on store creation
    - Persist state changes to `localStorage`
    - _Requirements: 1.1, 1.6_
  - [ ]* 2.2 Write property test: Sidebar toggle is an involution (Property 1)
    - **Property 1: Sidebar toggle is an involution**
    - For any initial boolean state, toggling twice returns to original state
    - **Validates: Requirements 1.1**
  - [ ]* 2.3 Write property test: Sidebar state persistence round-trip (Property 2)
    - **Property 2: Sidebar state persistence round-trip**
    - For any boolean value, persisting to localStorage and reading back produces the same value
    - **Validates: Requirements 1.6**

- [x] 3. Create schema browser mock data
  - [x] 3.1 Create `frontend/lib/pipeline-workspace/mock/mock-schema-browser.ts`
    - Export `mockSchemaTree: SchemaTreeNode[]` with sample schemas (PUBLIC, INFORMATION_SCHEMA)
    - Include tables-folder and views-folder children with sample table/view items
    - _Requirements: 4.3, 4.5, 4.6_

- [x] 4. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 5. Implement canvas dot grid visibility enhancement
  - [x] 5.1 Update `.canvas-dot-grid` CSS in `frontend/app/globals.css`
    - Change dot radius from `1px` to `1.5px`
    - Change color token from `--color-outline-variant` to `--color-on-surface-variant`
    - Preserve `24px 24px` grid spacing
    - _Requirements: 3.1, 3.2, 3.3, 3.4_

- [x] 6. Implement collapsible Pipeline Sidebar
  - [x] 6.1 Refactor `frontend/components/pipelines/pipeline-sidebar.tsx` for collapse/expand
    - Remove `fixed left-0` positioning; make it a flex child with `border-l`
    - Add collapsed state: `56px` width (icon-only) vs `240px` expanded
    - Add toggle button (chevron icon) at the bottom
    - Apply `transition-all duration-200 ease-in-out` on width
    - Show native `title` tooltips on nav items when collapsed
    - Hide text labels when collapsed, show only icons
    - Read `pipelineSidebarCollapsed` from `useWorkspaceStore`
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7_

- [x] 7. Implement Agent Chat Sidebar
  - [x] 7.1 Create `frontend/components/pipeline-workspace/agent-chat-sidebar.tsx`
    - Implement 360px-wide panel with `border-l` on the right side
    - Header with title ("Agent Chat") and close button
    - Model selector dropdown at top, populated from `aiModels` filtered by `type === "llm"`
    - Scrollable message history area (user messages right-aligned, assistant left-aligned)
    - Sticky bottom input area with multiline text input and send button
    - Prevent submission of empty/whitespace-only messages
    - Use `useAgentChatStore` for state management
    - Follow MD3 tokens, brutalist shadow style, uppercase tracking-widest labels
    - _Requirements: 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.10, 2.11, 2.12_
  - [ ]* 7.2 Write property test: Message submission appends to history (Property 3)
    - **Property 3: Message submission appends to history**
    - For any non-empty string, submitting increases message count by 1 and last message has role "user" with matching content
    - **Validates: Requirements 2.5**
  - [ ]* 7.3 Write property test: Model selector contains all LLM models (Property 4)
    - **Property 4: Model selector contains all LLM models**
    - For any list of AI models, selector options contain exactly those with `type === "llm"`
    - **Validates: Requirements 2.9**
  - [ ]* 7.4 Write property test: Model selection updates active model (Property 5)
    - **Property 5: Model selection updates active model**
    - For any model ID from available LLMs, `setActiveModel(id)` results in `activeModelId === id`
    - **Validates: Requirements 2.10**

- [x] 8. Implement Schema Browser Panel
  - [x] 8.1 Create a Zustand store for schema browser state at `frontend/stores/schema-browser-store.ts`
    - Store `schemaTree: SchemaTreeNode[]` initialized from `mockSchemaTree` data
    - Store `expandedNodes: Set<string>`, `searchQuery: string`, `contextMenuTarget: string | null`
    - Add `toggleNode(id)`, `setSearchQuery(query)`, `setContextMenuTarget(id | null)` actions
    - Add `createSchema(parentSchemaId: string, name: string)` action that creates a new `SchemaTreeNode` of type `"table"` and appends it to the "Tables" folder children of the specified schema, updating the tree in state
    - Add validation: prevent empty names and duplicate names within the same Tables folder
    - _Requirements: 4.9, 4.10_
  - [x] 8.2 Create `frontend/components/pipeline-workspace/schema-browser-panel.tsx`
    - Render inside `NodeSidebar` when `sidebarTab === "schemas"`
    - Display schemas as top-level expandable nodes with chevron icons
    - Show "Tables" and "Views" child folders on expand
    - Show individual table/view items on folder expand
    - Implement search/filter input (case-insensitive substring match, keep ancestor nodes visible)
    - Add context menu ("..." button) on tree items with "Create Schema" action on Tables folders
    - Show inline input for new schema name on "Create Schema" action
    - On submit of inline input, call `createSchema(parentSchemaId, name)` from `useSchemasBrowserStore` to persist the new table into the Zustand store — the tree should re-render showing the new item immediately
    - Use `useSchemasBrowserStore` for all tree data and state (not raw mock import)
    - Follow MD3 tokens, brutalist shadow style, folder/table/view icons
    - _Requirements: 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.10, 4.11, 4.12_
  - [ ]* 8.3 Write property test: Schema tree renders all schemas as top-level nodes (Property 6)
    - **Property 6: Schema tree renders all schemas as top-level nodes**
    - For any list of schema objects, renders exactly one top-level node per schema with matching name
    - **Validates: Requirements 4.3**
  - [ ]* 8.4 Write property test: Schema folder expansion shows all children (Property 7)
    - **Property 7: Schema folder expansion shows all children**
    - For any folder node with N children, expanding shows exactly N child items with matching names
    - **Validates: Requirements 4.5, 4.6**
  - [ ]* 8.5 Write property test: Schema search filter returns only matching items (Property 8)
    - **Property 8: Schema search filter returns only matching items**
    - For any search query and tree data, filtered tree only shows items whose names contain the query (case-insensitive) plus ancestor nodes
    - **Validates: Requirements 4.12**

- [x] 9. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 10. Reposition sidebars and integrate layout
  - [x] 10.1 Update `NodeSidebar` to include `"schemas"` tab rendering
    - Add `"schemas"` to `tabTitles` map with title "Schema Browser"
    - Render `<SchemaBrowserPanel />` when `sidebarTab === "schemas"`
    - _Requirements: 4.2_
  - [x] 10.2 Update `WorkspaceTopBar` to add "Schemas" button and "Agent" button
    - Add "Schemas" button (icon: `storage`) to the node-type toolbar row (Row 2)
    - Add "Agent" button (icon: `smart_toy`) to the right section of Row 1
    - "Schemas" button calls `setSidebarTab("schemas")`
    - "Agent" button calls `toggleChat()` from `useAgentChatStore`
    - _Requirements: 2.1, 4.1_
  - [x] 10.3 Refactor workspace layout to right-panel stack
    - Change layout from `[PipelineSidebar fixed left] [TopBar + Canvas + RightPanels]` to `[TopBar full width] [Canvas flex-1] [RightPanelStack]`
    - Remove `pl-[var(--sidenav-width)]` padding from page layout
    - RightPanelStack is a flex row containing: PipelineSidebar (always visible, collapsible), AgentChatSidebar (conditional), NodeSidebar/InspectorPanel/SchemaBrowser (mutually exclusive, conditional)
    - Ensure canvas has `min-width` to prevent collapsing to 0 when multiple panels open
    - Canvas controls remain at `bottom-3 left-3` relative to canvas container
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7_
  - [ ]* 10.4 Write property test: Canvas width adjusts for open panels (Property 9)
    - **Property 9: Canvas width adjusts for open panels**
    - For any combination of open right-side panels, canvas available width equals container width minus sum of all open panel widths
    - **Validates: Requirements 5.5**

- [x] 11. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties using `fast-check`
- Unit tests validate specific examples and edge cases
- The project uses TypeScript with React (Next.js), Zustand for state, and Tailwind CSS with MD3 design tokens
