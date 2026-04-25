# Implementation Plan: Project Navigator and Management

## Overview

This plan implements two interconnected features for DataAgentX: (1) a Project Navigator right-side drawer accessible from the Pipeline Builder canvas, and (2) a full Project Management section with list, detail, and CRUD pages. All state is managed via Zustand stores, all mock data lives in dedicated generator files, and all UI uses existing design token CSS variables. The implementation is fully additive — no existing routes, layouts, or styles are modified.

## Tasks

- [x] 1. Create data models, types, and mock data generators
  - [x] 1.1 Create Project Navigator type definitions and mock data
    - Create `frontend/lib/mock/generators/project-navigator.ts` with typed interfaces (`NavigatorPipeline`, `NavigatorPipelineNode`, `NavigatorAgent`, `NavigatorAIModel`, `NavigatorSemanticModel`, `NavigatorDataSource`) and mock data arrays
    - Include 5 pipelines with child nodes (source, transform, target), 6 agents, 6 AI models, 5 semantic models, 3 data sources matching the exact names and statuses from the design
    - Use existing `mockId` and `daysAgo` helpers from `frontend/lib/mock/generators/helpers.ts`
    - _Requirements: 6.1, 7.1, 8.1, 9.1, 10.1, 12.1, 12.2_

  - [x] 1.2 Create Projects type definitions and mock data
    - Create `frontend/lib/mock/generators/projects.ts` with `Project`, `ProjectDetailTab`, and `ResourceDrawerItem` interfaces
    - Include 5 projects: "Healthcare Analytics", "Finance Ops", "Supply Chain", "Customer Data Platform", "SecOps" with exact metadata from Requirement 25.2
    - _Requirements: 25.1, 25.2, 25.3_

  - [x] 1.3 Re-export new mock generators from index
    - Update `frontend/lib/mock/generators/index.ts` to re-export from `project-navigator.ts` and `projects.ts`
    - _Requirements: 12.1, 25.1_

- [ ] 2. Create Zustand stores
  - [x] 2.1 Create Project Navigator store
    - Create `frontend/stores/project-navigator-store.ts` with `ProjectNavigatorState` and `ProjectNavigatorActions` interfaces from the design
    - Implement `open`, `close`, `toggle`, `setSearchQuery`, `toggleGroup`, `setHighlightedItem`, `setExpandedPipeline`, `reset` actions
    - Store manages: `isOpen`, `searchQuery`, `expandedGroups` (Set), `highlightedItemId`, `expandedPipelineId`
    - _Requirements: 2.1, 2.2, 4.2, 5.3, 11.1, 11.2_

  - [x] 2.2 Write property test for Project Navigator store — Drawer Mutual Exclusivity
    - **Property 1: Drawer Mutual Exclusivity**
    - Generate random sequences of open/close actions on Project Navigator and Copilot drawers, assert at most one drawer is open at any time
    - **Validates: Requirements 3.1, 3.2**

  - [ ] 2.3 Write property test for Project Navigator store — State Persistence Round-Trip
    - **Property 6: Navigator State Persistence Round-Trip**
    - Generate random expand/highlight actions, close/reopen, assert state preserved
    - **Validates: Requirements 11.2**

  - [ ] 2.4 Create Projects store
    - Create `frontend/stores/projects-store.ts` extending `BaseStoreState<Project>` and `BaseStoreActions<Project>` from `frontend/stores/types.ts`
    - Implement filters (status, owner, environment), searchQuery, sortBy, page, pageSize, activeTab, drawerItem state
    - Implement `setFilter`, `setSearchQuery`, `setSortBy`, `setPage`, `setPageSize`, `setActiveTab`, `openDrawer`, `closeDrawer`, `archiveProject` actions
    - Wire `fetch` to import mock data from `frontend/lib/mock/generators/projects.ts`
    - _Requirements: 26.1, 26.2, 26.3_

  - [ ] 2.5 Write property test for Projects store — Search Filtering
    - **Property 7: Projects Page Search Filtering**
    - Generate random projects + search queries, assert filtered list contains exactly those projects whose name or description includes the query (case-insensitive)
    - **Validates: Requirements 15.2**

  - [ ] 2.6 Write property test for Projects store — Create Project Adds to List
    - **Property 11: Create Project Adds to List**
    - Generate random valid form data (non-empty name, valid owner, valid environment), submit via store `create`, assert list grows by one with correct data
    - **Validates: Requirements 16.5**

- [ ] 3. Checkpoint — Stores and mock data
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 4. Implement Project Navigator components
  - [ ] 4.1 Create ProjectNavigatorItem component
    - Create `frontend/components/project-navigator/project-navigator-item.tsx`
    - Render resource item with name, status badge (using Status_Badge_Style: ACTIVE=green, DRAFT=amber, DEPRECATED/INACTIVE=grey, ERROR=red), and optional metadata
    - Pipeline items show expandable child nodes with type labels: "[name] — SOURCE TABLE", "[name] — [TRANSFORM_TYPE]", "[name] — TARGET TABLE"
    - Click handler dispatches navigation action based on resource type
    - _Requirements: 5.4, 6.2, 6.3, 6.4, 6.5, 6.6, 7.2, 8.2, 9.2, 10.2_

  - [ ] 4.2 Write property test for ProjectNavigatorItem — Status Badge Style Mapping
    - **Property 4: Status Badge Style Mapping**
    - Generate items with random statuses (ACTIVE, DRAFT, DEPRECATED, INACTIVE, ERROR), assert correct badge style class
    - **Validates: Requirements 5.4**

  - [ ] 4.3 Write property test for ProjectNavigatorItem — Pipeline Child Node Label Format
    - **Property 5: Pipeline Child Node Label Format**
    - Generate child nodes with random names/types, assert label follows "[name] — [TYPE_LABEL]" format
    - **Validates: Requirements 6.6**

  - [ ] 4.4 Create ProjectNavigatorGroup component
    - Create `frontend/components/project-navigator/project-navigator-group.tsx`
    - Collapsible section with header (group name + count badge), click to toggle expand/collapse
    - Filter items by search query from parent, hide group when zero matching items
    - _Requirements: 5.1, 5.2, 5.3, 4.3_

  - [ ] 4.5 Write property test for ProjectNavigatorGroup — Count Badge Accuracy
    - **Property 3: Group Count Badge Accuracy**
    - Generate random item counts per group, assert badge matches count
    - **Validates: Requirements 5.2**

  - [ ] 4.6 Write property test for ProjectNavigatorGroup — Search Filtering Correctness
    - **Property 2: Navigator Search Filtering Correctness**
    - Generate random item lists + search queries, assert filtered results contain exactly those items whose names include the query (case-insensitive), and groups with zero matches are hidden
    - **Validates: Requirements 4.2, 4.3**

  - [ ] 4.7 Create ProjectNavigatorDrawer component
    - Create `frontend/components/project-navigator/project-navigator-drawer.tsx`
    - Right-side sliding drawer matching Copilot drawer dimensions and animation (`width: var(--copilot-width)`, fixed position)
    - Header with title "Project Navigator" and close button (X icon)
    - Search input with placeholder "Search..." below header
    - Renders five `ProjectNavigatorGroup` sections: Pipelines, Agents, AI Models, Semantic Models, Data Sources
    - Closes on click-outside, close button, or Escape key
    - Uses design token CSS variables for automatic dark mode support
    - _Requirements: 2.1, 2.3, 2.4, 2.5, 4.1, 5.1, 13.1_

  - [ ] 4.8 Create ProjectNavigatorIcon component
    - Create `frontend/components/project-navigator/project-navigator-icon.tsx`
    - Rendered conditionally: visible only when `pathname === '/pipelines/builder'` AND `currentPipelineId !== null`
    - Uses Material Symbols icon `account_tree` (folder-tree style)
    - Clicking toggles the Project Navigator drawer open/closed
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_

- [ ] 5. Integrate Project Navigator into AppShell
  - [ ] 5.1 Add mutual exclusivity coordination to AppShell
    - Modify `frontend/components/layout/app-shell.tsx` to add Project Navigator context/coordination
    - `openProjectNavigator()` calls `setCopilotCollapsed(true)` then sets Project Navigator open
    - `openCopilot()` calls Project Navigator store's `close()` then opens Copilot
    - Conditionally render `ProjectNavigatorIcon` in the right sidebar icon area (above Copilot toggle)
    - Conditionally render `ProjectNavigatorDrawer` as a sibling to `AICopilotDrawer`
    - _Requirements: 3.1, 3.2, 3.3, 1.1, 1.2_

  - [ ] 5.2 Wire pipeline navigation from Project Navigator
    - When clicking a pipeline name in the navigator, call `usePipelineBuilderStore` to open that pipeline on the canvas
    - When clicking a child node, navigate to the parent pipeline's canvas AND highlight that specific node via `useWorkspaceStore.selectNode()`
    - _Requirements: 6.3, 6.4, 6.5_

  - [ ] 5.3 Wire external navigation from Project Navigator
    - Clicking an agent navigates to `/agents/library`
    - Clicking an AI model navigates to `/ai-models/registry`
    - Clicking a semantic model navigates to `/models/semantic`
    - Clicking a data source navigates to `/data/sources`
    - _Requirements: 7.2, 8.2, 9.2, 10.2_

- [ ] 6. Checkpoint — Project Navigator complete
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 7. Add Projects navigation item to SideNav
  - [ ] 7.1 Update navigation configuration
    - Add "Projects" item to `frontend/lib/navigation.ts` `navigationItems` array before the Operations item (index 8)
    - Use icon `folder_special`, href `/projects`, section `projects`, resource `projects.*`
    - Add child: `{ label: "All Projects", href: "/projects", resource: "projects.list" }`
    - Increment `SYSTEM_DIVIDER_INDEX` from 8 to 9
    - _Requirements: 14.1, 14.2, 14.3, 14.4_

- [ ] 8. Implement Projects List Page
  - [ ] 8.1 Create Projects page route and layout
    - Create `frontend/app/(authenticated)/projects/page.tsx` as the Projects List Page
    - Page title "Projects" + "New Project" primary button in the top bar
    - Wire to `useProjectsStore` for data fetching on mount
    - _Requirements: 15.1_

  - [ ] 8.2 Create SearchFilterBar component for Projects
    - Create `frontend/components/projects/search-filter-bar.tsx`
    - Search input with placeholder "Search projects..." that reactively filters by name and description
    - Filter dropdowns: Status (All, Active, Draft, Archived), Owner (All + owner names), Environment (All, DEV, STAGING, PROD)
    - Sort dropdown defaulting to "Last Updated" with options: Last Updated, Name A-Z, Name Z-A, Most Resources
    - _Requirements: 15.2, 15.3, 15.4_

  - [ ] 8.3 Create ProjectCard component for list rows
    - Create `frontend/components/projects/project-card.tsx`
    - Display: project name (bold), description (truncated 1 line), owner, environment badge, status badge (Status_Badge_Style), resource counts (icon + count), last updated, "Open" button, "..." overflow menu (Edit, Archive, Delete)
    - Use same card/table row pattern as other resource list pages
    - _Requirements: 15.5, 15.6_

  - [ ] 8.4 Write property test for ProjectCard — Row Completeness
    - **Property 8: Project List Row Completeness**
    - Generate random projects, assert all required fields are present in rendered row
    - **Validates: Requirements 15.5**

  - [ ] 8.5 Add pagination to Projects page
    - Use existing `Pagination` component at bottom of project list
    - Wire to `useProjectsStore` page/pageSize state
    - _Requirements: 15.7_

  - [ ] 8.6 Assemble Projects List Page
    - Wire `SearchFilterBar`, `ProjectCard` list, and `Pagination` together in the page component
    - Ensure all filters, search, sort, and pagination work reactively through the store
    - _Requirements: 15.1, 15.2, 15.3, 15.4, 15.5, 15.6, 15.7_

- [ ] 9. Implement Create Project Modal
  - [ ] 9.1 Create CreateProjectModal component
    - Create `frontend/components/projects/create-project-modal.tsx`
    - Modal using existing modal/dialog pattern
    - Fields: Project Name (text), Description (textarea), Owner (select: Alex Admin, Finance Ops, Supply Chain, Clinical Data Team, SecOps), Environment (select: DEV, STAGING, PROD), Tags (tag input)
    - Actions: Cancel (closes without creating), Create Project (adds to list via store and closes)
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5_

- [ ] 10. Checkpoint — Projects List Page and Create Modal complete
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 11. Implement Project Detail Page
  - [ ] 11.1 Create Project Detail page route
    - Create `frontend/app/(authenticated)/projects/[id]/page.tsx`
    - Header: project name (H1), status badge, environment badge, owner, last updated
    - Tab bar: Overview, Pipelines, Agents, Semantic Models, Data Sources, Settings
    - Default to Overview tab
    - Navigate here when clicking project name or "Open" button on Projects List
    - _Requirements: 17.1, 17.2, 17.3, 17.4_

  - [ ] 11.2 Write property test for Project Detail — Metadata Rendering
    - **Property 9: Project Detail Metadata Rendering**
    - Generate random projects, assert detail page renders project name as H1, correct status badge, environment badge, owner, last updated, and Overview tab MetricCard values match resource counts
    - **Validates: Requirements 17.2, 18.1**

  - [ ] 11.3 Create ProjectOverviewTab component
    - Create `frontend/components/projects/tabs/project-overview-tab.tsx`
    - MetricCard summary cards for pipelines, agents, semantic models, data sources counts
    - Recent Activity feed using existing activity feed pattern
    - _Requirements: 18.1, 18.2_

  - [ ] 11.4 Create ProjectPipelinesTab component
    - Create `frontend/components/projects/tabs/project-pipelines-tab.tsx`
    - List pipelines: name, type, version, status, last updated per row
    - "Open in Builder" button per row navigating to Pipeline Builder canvas
    - _Requirements: 19.1, 19.2, 19.3_

  - [ ] 11.5 Write property test for ProjectPipelinesTab — Row Completeness
    - **Property 10: Tab Resource Row Completeness (Pipelines)**
    - Generate random pipelines, assert each row contains name, type, version, status, last updated
    - **Validates: Requirements 19.1**

  - [ ] 11.6 Create ProjectAgentsTab component
    - Create `frontend/components/projects/tabs/project-agents-tab.tsx`
    - Agent cards matching Agents Library style (`/agents/library`)
    - _Requirements: 20.1_

  - [ ] 11.7 Create ProjectSemanticModelsTab component
    - Create `frontend/components/projects/tabs/project-semantic-models-tab.tsx`
    - Semantic model cards matching Semantic Architect style (`/models/semantic`)
    - _Requirements: 21.1_

  - [ ] 11.8 Create ProjectDataSourcesTab component
    - Create `frontend/components/projects/tabs/project-data-sources-tab.tsx`
    - List data sources: source name, type, connection status
    - _Requirements: 22.1_

  - [ ] 11.9 Write property test for ProjectDataSourcesTab — Row Completeness
    - **Property 10: Tab Resource Row Completeness (Data Sources)**
    - Generate random data sources, assert each row contains source name, type, connection status
    - **Validates: Requirements 22.1**

  - [ ] 11.10 Create ProjectSettingsTab component
    - Create `frontend/components/projects/tabs/project-settings-tab.tsx`
    - Editable form: project name, description, owner, environment, tags
    - "Save Changes" button to persist edits
    - Danger actions: "Archive Project" and "Delete Project" buttons
    - _Requirements: 23.1, 23.2, 23.3_

- [ ] 12. Implement Resource Drawer for Project Detail
  - [ ] 12.1 Create ResourceDrawer component
    - Create `frontend/components/projects/resource-drawer.tsx`
    - Right-side drawer opened when clicking a resource item (agent, semantic model, data source) in detail tabs
    - Shows item details without navigating away from Project Detail page
    - Does NOT apply to pipelines (those use "Open in Builder" navigation)
    - Uses same drawer pattern as elsewhere in the app
    - _Requirements: 24.1, 24.2_

- [ ] 13. Wire Project Detail Page together
  - [ ] 13.1 Assemble Project Detail Page with all tabs and drawer
    - Wire all tab components into the Project Detail page with tab switching via store `activeTab`
    - Wire ResourceDrawer to open on resource item clicks in Agents, Semantic Models, Data Sources tabs
    - Wire "Open in Builder" on Pipelines tab to navigate to Pipeline Builder canvas
    - Ensure all components use design token CSS variables for dark mode
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 24.1, 24.2, 29.1_

- [ ] 14. Register project routes in MockDataService
  - [ ] 14.1 Add project routes to MockDataService
    - Update `frontend/lib/mock/data-service.ts` to resolve `/projects` and `/projects/:id` routes using the projects mock data
    - Ensure the mock client can serve project list and detail data
    - _Requirements: 25.1, 26.2_

- [ ] 15. Final checkpoint — Full feature integration
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document using `fast-check`
- Unit tests validate specific examples and edge cases
- All new components use existing design token CSS variables — no new dependencies or style modifications (Requirements 27.1, 28.1, 28.2)
