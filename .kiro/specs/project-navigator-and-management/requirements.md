# Requirements Document

## Introduction

This document specifies requirements for two interconnected features in the DataAgentX application: a Global Project Context Panel (Project Navigator) accessible from the Pipeline Builder canvas, and a full Project Management section with list, detail, and CRUD pages integrated into the left sidebar navigation. Together these features provide users with cross-resource navigation from the canvas and a centralized project management experience.

## Glossary

- **Project_Navigator**: A right-side sliding drawer panel accessible exclusively from the Pipeline Builder canvas page, providing a collapsible tree view of all project resources grouped by type (Pipelines, Agents, AI Models, Semantic Models, Data Sources).
- **Project_Navigator_Icon**: A clickable icon rendered in the right sidebar icon area (above the Copilot icon) that toggles the Project_Navigator panel open and closed. This icon exists in the DOM only on the Pipeline Builder canvas route.
- **Copilot_Drawer**: The existing AI Copilot right-side drawer managed by the `useCopilotState` context in the AppShell component.
- **Pipeline_Builder_Canvas**: The page rendered at the `/pipelines/builder` route when a pipeline is selected, displaying the visual ETL canvas with the SOURCE / TRANSFORM / TARGET / MODEL / TEST / SNAPSHOT / BROWSE tab bar.
- **Side_Nav**: The existing left sidebar navigation component (`SideNav`) that renders expandable navigation sections based on the `navigationItems` configuration.
- **App_Shell**: The three-column layout shell (`AppShell`) wrapping all authenticated pages, containing the SideNav, TopBar, main content area, and Copilot_Drawer.
- **Projects_Page**: A full-page route in the main content area listing all projects with search, filters, sorting, and pagination.
- **Project_Detail_Page**: A full-page route showing a single project's metadata, tabbed resource views (Overview, Pipelines, Agents, Semantic Models, Data Sources, Settings), and inline detail drawers.
- **Resource_Drawer**: A right-side drawer panel opened from within the Project_Detail_Page tabs to show resource details without navigating away from the page.
- **Workspace_Store**: The existing Zustand store (`useWorkspaceStore`) managing Pipeline Builder canvas state including nodes, connections, selection, and UI toggles.
- **Project_Navigator_Store**: A new Zustand store slice managing the Project Navigator panel state (open/closed, search query, expanded groups, highlighted item).
- **Projects_Store**: A new Zustand store managing the Projects list page state (project data, filters, search, pagination, selected project, CRUD operations).
- **Mock_Data_File**: A dedicated file in the `frontend/lib/mock/generators/` directory containing mock data arrays, not hardcoded inside components.
- **Status_Badge_Style**: The existing visual badge convention in the app where ACTIVE uses green styling, DRAFT uses amber styling, DEPRECATED/INACTIVE uses grey styling, and ERROR uses red styling.

## Requirements

### Requirement 1: Project Navigator Icon Conditional Rendering

**User Story:** As a pipeline builder user, I want to see a Project Navigator icon only when I am on the Pipeline Builder canvas, so that the icon does not clutter other pages.

#### Acceptance Criteria

1. WHILE the user is on the Pipeline_Builder_Canvas route with a pipeline selected, THE App_Shell SHALL render the Project_Navigator_Icon in the right sidebar icon area positioned directly above the Copilot_Drawer toggle icon.
2. WHILE the user is on any route other than the Pipeline_Builder_Canvas with a selected pipeline, THE App_Shell SHALL completely remove the Project_Navigator_Icon from the rendered DOM.
3. WHEN the user navigates from the Pipeline_Builder_Canvas to another page, THE App_Shell SHALL remove the Project_Navigator_Icon from the DOM without requiring a full page reload.
4. WHEN the user navigates into the Pipeline_Builder_Canvas from another page, THE App_Shell SHALL render the Project_Navigator_Icon in the DOM without requiring a full page reload.
5. THE Project_Navigator_Icon SHALL use a folder-tree or project-grid icon from the Material Symbols icon set already used in the application.

### Requirement 2: Project Navigator Panel Toggle

**User Story:** As a pipeline builder user, I want to toggle the Project Navigator panel by clicking its icon, so that I can quickly access project resources while working on the canvas.

#### Acceptance Criteria

1. WHEN the user clicks the Project_Navigator_Icon while the Project_Navigator panel is closed, THE Project_Navigator SHALL open as a right-side sliding drawer with the same width, animation, and overlay behavior as the Copilot_Drawer.
2. WHEN the user clicks the Project_Navigator_Icon while the Project_Navigator panel is open, THE Project_Navigator SHALL close with a slide-out animation.
3. WHEN the user clicks outside the Project_Navigator panel while it is open, THE Project_Navigator SHALL close.
4. THE Project_Navigator panel SHALL display a header containing the title "Project Navigator" and a close button (X icon).
5. WHEN the user clicks the close button (X) in the Project_Navigator header, THE Project_Navigator SHALL close.

### Requirement 3: Mutual Exclusivity of Project Navigator and Copilot Drawer

**User Story:** As a pipeline builder user, I want only one right-side panel open at a time, so that the panels do not overlap or conflict.

#### Acceptance Criteria

1. WHEN the user opens the Project_Navigator while the Copilot_Drawer is open, THE App_Shell SHALL close the Copilot_Drawer before opening the Project_Navigator.
2. WHEN the user opens the Copilot_Drawer while the Project_Navigator is open, THE App_Shell SHALL close the Project_Navigator before opening the Copilot_Drawer.
3. THE Project_Navigator_Store SHALL coordinate panel open/close state through the application store so that both panels read from a shared source of truth for mutual exclusivity.

### Requirement 4: Project Navigator Search

**User Story:** As a pipeline builder user, I want to search across all resource groups in the Project Navigator, so that I can quickly find specific items.

#### Acceptance Criteria

1. THE Project_Navigator SHALL display a search input with placeholder text "Search..." below the header.
2. WHEN the user types in the search input, THE Project_Navigator SHALL reactively filter all items across all groups to show only items whose names contain the search query (case-insensitive).
3. WHILE a search filter is active, THE Project_Navigator SHALL display only matching items and their parent group headers, hiding groups that have zero matching items.

### Requirement 5: Project Navigator Collapsible Tree Structure

**User Story:** As a pipeline builder user, I want to browse project resources organized by type in a collapsible tree, so that I can navigate the project hierarchy efficiently.

#### Acceptance Criteria

1. THE Project_Navigator panel body SHALL display resources grouped into five collapsible sections: Pipelines, Agents, AI Models, Semantic Models, and Data Sources.
2. THE Project_Navigator SHALL display a count badge on each group header showing the number of items in that group (e.g., "Pipelines 5").
3. WHEN the user clicks a group header, THE Project_Navigator SHALL toggle that group between collapsed and expanded states.
4. THE Project_Navigator SHALL display status badges on items using the Status_Badge_Style convention (ACTIVE = green, DRAFT = amber, DEPRECATED/INACTIVE = grey, ERROR = red).

### Requirement 6: Pipeline Group Navigation and Node Highlighting

**User Story:** As a pipeline builder user, I want to click pipeline items and their child nodes in the Project Navigator to navigate to and highlight specific elements on the canvas, so that I can quickly locate resources.

#### Acceptance Criteria

1. THE Project_Navigator Pipelines group SHALL display five mock pipelines: "Customer ETL Pipeline" (ACTIVE), "Invoice Ingestion" (DRAFT), "Stock Sync" (ACTIVE), "User Identity Transform" (DEPRECATED), and "Claims Streaming" (ACTIVE).
2. WHEN the user clicks a pipeline name in the Project_Navigator, THE Project_Navigator SHALL expand that pipeline to show its child nodes (source nodes, transform nodes, target nodes) in an indented list.
3. WHEN the user clicks a pipeline name, THE Pipeline_Builder_Canvas SHALL navigate to and open that pipeline on the canvas.
4. WHEN the user clicks a child node (source, transform, or target) inside an expanded pipeline, THE Pipeline_Builder_Canvas SHALL navigate to the parent pipeline's canvas AND highlight that specific node with a selected visual state (blue border and slight shadow matching the existing selected node style).
5. WHEN the user clicks a child node, THE Project_Navigator SHALL NOT open any modal; the action SHALL only highlight the node on the canvas.
6. THE Project_Navigator SHALL display child nodes with type labels: source nodes as "[name] — SOURCE TABLE", transform nodes as "[name] — [TRANSFORM_TYPE]", and target nodes as "[name] — TARGET TABLE".

### Requirement 7: Agents Group Navigation

**User Story:** As a pipeline builder user, I want to click agent items in the Project Navigator to navigate to the Agents Library, so that I can quickly access agent details.

#### Acceptance Criteria

1. THE Project_Navigator Agents group SHALL display six mock agents: "Data Quality Checker" (ACTIVE), "Schema Validator" (ACTIVE), "Query Optimizer" (ACTIVE), "Anomaly Detector" (INACTIVE), "Report Generator" (ERROR), and "Pipeline Advisor" (ACTIVE).
2. WHEN the user clicks an agent item in the Project_Navigator, THE application SHALL navigate to the Agents Library page (`/agents/library`) and highlight that agent card.

### Requirement 8: AI Models Group Navigation

**User Story:** As a pipeline builder user, I want to click AI model items in the Project Navigator to navigate to the AI Models page, so that I can quickly access model details.

#### Acceptance Criteria

1. THE Project_Navigator AI Models group SHALL display six mock models: "GPT-4o", "GPT-4o-mini", "Claude-3.5-Sonnet", "Claude-3-Haiku", "Llama-3.1-70B", and "Mistral-Large".
2. WHEN the user clicks an AI model item in the Project_Navigator, THE application SHALL navigate to the AI Models page (`/ai-models/registry`).

### Requirement 9: Semantic Models Group Navigation

**User Story:** As a pipeline builder user, I want to click semantic model items in the Project Navigator to navigate to the Semantic Architect page, so that I can quickly access model definitions.

#### Acceptance Criteria

1. THE Project_Navigator Semantic Models group SHALL display five mock models: "Core Patient Schema" (V2.4.1, ACTIVE), "Global Invoice" (V1.1.0, DRAFT), "Inventory Ledger" (V3.0.2, ACTIVE), "Customer Dimension" (V2.0.0, ACTIVE), and "Sales Fact" (V1.5.0, ACTIVE).
2. WHEN the user clicks a semantic model item in the Project_Navigator, THE application SHALL navigate to the Semantic Models / Semantic Architect page (`/models/semantic`) and open that model.

### Requirement 10: Data Sources Group Navigation

**User Story:** As a pipeline builder user, I want to click data source items in the Project Navigator to navigate to the Data section, so that I can quickly access source configurations.

#### Acceptance Criteria

1. THE Project_Navigator Data Sources group SHALL display three mock sources: "Healthcare_DB" (PostgreSQL), "Patient_Analytics" (Snowflake), and "Legacy_Records" (MySQL).
2. WHEN the user clicks a data source item in the Project_Navigator, THE application SHALL navigate to the Data Sources page (`/data/sources`) and highlight that source.

### Requirement 11: Project Navigator State Persistence

**User Story:** As a pipeline builder user, I want the Project Navigator to remember its open/closed state and highlighted item, so that my context is preserved during a session.

#### Acceptance Criteria

1. THE Project_Navigator_Store SHALL persist the panel open/closed state, the currently highlighted item, and expanded group states in the Zustand store.
2. WHEN the user closes and reopens the Project_Navigator within the same session, THE Project_Navigator SHALL restore the previously expanded groups and highlighted item.

### Requirement 12: Project Navigator Mock Data Isolation

**User Story:** As a developer, I want all Project Navigator mock data stored in dedicated mock files, so that components remain clean and data is easy to maintain.

#### Acceptance Criteria

1. THE application SHALL store all Project Navigator mock data (pipelines with child nodes, agents, AI models, semantic models, data sources) in a dedicated Mock_Data_File in the `frontend/lib/mock/generators/` directory.
2. THE Project_Navigator component SHALL NOT contain hardcoded mock data arrays; all data SHALL be imported from the Mock_Data_File.

### Requirement 13: Project Navigator Dark Mode Support

**User Story:** As a user who prefers dark mode, I want the Project Navigator to render correctly in dark mode, so that the panel is visually consistent with the rest of the application.

#### Acceptance Criteria

1. THE Project_Navigator panel SHALL use the existing design token CSS variables (e.g., `bg-surface-container`, `text-on-surface`, `border-outline-variant`) so that dark mode is automatically supported via the ThemeProvider.

### Requirement 14: Projects Section in Left Sidebar Navigation

**User Story:** As a user, I want a "Projects" section in the left sidebar, so that I can access project management from the main navigation.

#### Acceptance Criteria

1. THE Side_Nav SHALL include a new "Projects" navigation item with an appropriate folder/project icon from the Material Symbols icon set.
2. THE "Projects" navigation item SHALL be added to the `navigationItems` configuration array following the same `NavItem` structure as existing items.
3. WHEN the user clicks the "Projects" navigation item, THE application SHALL navigate to the Projects_Page at a dedicated route (e.g., `/projects`).
4. THE "Projects" navigation item SHALL support expandable sub-items following the same pattern as other sidebar sections.

### Requirement 15: Projects List Page

**User Story:** As a user, I want a Projects page that lists all projects with search, filters, and sorting, so that I can find and manage projects efficiently.

#### Acceptance Criteria

1. THE Projects_Page SHALL display a page title "Projects" and a "New Project" primary button in the top bar.
2. THE Projects_Page SHALL display a search input with placeholder "Search projects..." that reactively filters the project list by name and description.
3. THE Projects_Page SHALL display filter dropdowns for Status ("All Statuses" with options: All, Active, Draft, Archived), Owner ("All Owners" with options: All plus owner names), and Environment ("All Environments" with options: All, DEV, STAGING, PROD).
4. THE Projects_Page SHALL display a sort dropdown defaulting to "Last Updated" with options: Last Updated, Name A-Z, Name Z-A, Most Resources.
5. THE Projects_Page SHALL display each project item showing: project name (bold), description (truncated to 1 line), owner, environment badge, status badge using Status_Badge_Style, resource counts (pipelines, agents, semantic models as icon + count pairs), last updated timestamp, an "Open" button, and a "..." overflow menu with Edit, Archive, and Delete options.
6. THE Projects_Page SHALL use the same card or table row pattern that other resource list pages in the application use.
7. THE Projects_Page SHALL include pagination below the project list using the existing `Pagination` component with the default page size matching other pages.

### Requirement 16: Create Project Modal

**User Story:** As a user, I want to create new projects via a modal form, so that I can organize resources into projects.

#### Acceptance Criteria

1. WHEN the user clicks the "New Project" button on the Projects_Page, THE application SHALL open a modal using the existing modal component pattern.
2. THE Create Project modal SHALL contain fields: Project Name (text input), Description (textarea), Owner (select with options: Alex Admin, Finance Ops, Supply Chain, Clinical Data Team, SecOps), Environment (select with options: DEV, STAGING, PROD), and Tags (tag input).
3. THE Create Project modal SHALL display "Cancel" and "Create Project" action buttons.
4. WHEN the user clicks "Cancel", THE modal SHALL close without creating a project.
5. WHEN the user clicks "Create Project" with valid form data, THE application SHALL add the new project to the project list and close the modal.

### Requirement 17: Project Detail Page Structure

**User Story:** As a user, I want a Project Detail page showing project metadata and tabbed resource views, so that I can manage all aspects of a project in one place.

#### Acceptance Criteria

1. WHEN the user clicks a project name or "Open" button on the Projects_Page, THE application SHALL navigate to the Project_Detail_Page for that project.
2. THE Project_Detail_Page SHALL display the project name as an H1 heading, along with status badge, environment badge, owner, and last updated timestamp.
3. THE Project_Detail_Page SHALL display a tab bar with tabs: Overview, Pipelines, Agents, Semantic Models, Data Sources, and Settings.
4. THE Project_Detail_Page SHALL default to the Overview tab.

### Requirement 18: Project Detail Overview Tab

**User Story:** As a user, I want the Overview tab to show resource summaries and recent activity, so that I can get a quick snapshot of the project.

#### Acceptance Criteria

1. THE Overview tab SHALL display resource count summary cards using the existing `MetricCard` component style for pipelines, agents, semantic models, and data sources counts.
2. THE Overview tab SHALL display a Recent Activity feed for the project using the same activity feed pattern from the dashboard.

### Requirement 19: Project Detail Pipelines Tab

**User Story:** As a user, I want the Pipelines tab to list project pipelines with an option to open them in the Builder, so that I can manage pipeline resources within the project context.

#### Acceptance Criteria

1. THE Pipelines tab SHALL list pipelines belonging to the project, showing pipeline name, type, version, status, and last updated for each row.
2. THE Pipelines tab SHALL display an "Open in Builder" button on each pipeline row.
3. WHEN the user clicks "Open in Builder", THE application SHALL navigate to the Pipeline_Builder_Canvas and open that pipeline.

### Requirement 20: Project Detail Agents Tab

**User Story:** As a user, I want the Agents tab to list project agents using the same card style as the Agents Library, so that the experience is consistent.

#### Acceptance Criteria

1. THE Agents tab SHALL list agents belonging to the project using the same card style as the Agents Library page (`/agents/library`).

### Requirement 21: Project Detail Semantic Models Tab

**User Story:** As a user, I want the Semantic Models tab to list project semantic models using the same style as the Semantic Architect dashboard, so that the experience is consistent.

#### Acceptance Criteria

1. THE Semantic Models tab SHALL list semantic models belonging to the project using the same style as the Semantic Architect dashboard page (`/models/semantic`).

### Requirement 22: Project Detail Data Sources Tab

**User Story:** As a user, I want the Data Sources tab to list connected data sources for the project, so that I can see what data the project uses.

#### Acceptance Criteria

1. THE Data Sources tab SHALL list connected data sources for the project, showing source name, type, and connection status.

### Requirement 23: Project Detail Settings Tab

**User Story:** As a user, I want the Settings tab to allow editing project metadata and performing danger actions, so that I can manage project configuration.

#### Acceptance Criteria

1. THE Settings tab SHALL display an editable form with fields for project name, description, owner, environment, and tags.
2. THE Settings tab SHALL display a "Save Changes" button that persists form edits.
3. THE Settings tab SHALL display danger action buttons "Archive Project" and "Delete Project".

### Requirement 24: Project Detail Inline Resource Drawer

**User Story:** As a user, I want clicking a resource item in Project Detail tabs to open a detail drawer instead of navigating away, so that I stay on the Project Detail page.

#### Acceptance Criteria

1. WHEN the user clicks a resource item (agent, semantic model, data source) inside a Project_Detail_Page tab, THE application SHALL open a Resource_Drawer on the right side showing the item's details, using the same drawer pattern used elsewhere in the application.
2. WHEN the user clicks a resource item, THE application SHALL NOT navigate away from the Project_Detail_Page (except for "Open in Builder" on pipelines, which explicitly navigates to the canvas).

### Requirement 25: Projects Mock Data Isolation

**User Story:** As a developer, I want all project mock data stored in a dedicated mock file, so that components remain clean and data is easy to maintain.

#### Acceptance Criteria

1. THE application SHALL store all project mock data in a dedicated Mock_Data_File in the `frontend/lib/mock/generators/` directory.
2. THE mock data SHALL include five projects: "Healthcare Analytics" (Clinical Data Team, PROD, Active, 3 pipelines, 2 agents, 2 semantic models, 2 hours ago), "Finance Ops" (Finance Ops, STAGING, Active, 1 pipeline, 1 agent, 1 semantic model, 1 day ago), "Supply Chain" (Supply Chain, PROD, Active, 1 pipeline, 0 agents, 1 semantic model, 3 hours ago), "Customer Data Platform" (Alex Admin, DEV, Draft, 1 pipeline, 1 agent, 2 semantic models, 5 days ago), and "SecOps" (SecOps, DEV, Archived, 0 pipelines, 0 agents, 1 semantic model, 2 weeks ago).
3. THE Projects_Page components SHALL NOT contain hardcoded mock data arrays; all data SHALL be imported from the Mock_Data_File.

### Requirement 26: Projects Store State Management

**User Story:** As a developer, I want all project-related state managed in a Zustand store following existing slice patterns, so that state management is consistent across the application.

#### Acceptance Criteria

1. THE Projects_Store SHALL follow the existing `BaseStoreState<T>` and `BaseStoreActions<T>` patterns defined in `frontend/stores/types.ts`.
2. THE Projects_Store SHALL manage project list data, loading state, error state, selected project, pagination metadata, active filters (status, owner, environment), search query, sort order, and active tab on the detail page.
3. THE Projects_Store SHALL be created in the `frontend/stores/` directory following the naming convention of existing stores.

### Requirement 27: No New Dependencies

**User Story:** As a developer, I want the implementation to use only existing npm packages, so that the bundle size and dependency tree are not affected.

#### Acceptance Criteria

1. THE implementation SHALL NOT introduce any new npm packages; all functionality SHALL use packages already installed in the project (Next.js, Zustand, next-themes, zod, and the existing component library).

### Requirement 28: No Modification of Existing Styles or Routes

**User Story:** As a developer, I want the new features to be additive without modifying existing routes, layout, design tokens, or component styles, so that existing functionality is not affected.

#### Acceptance Criteria

1. THE implementation SHALL NOT modify any existing route definitions, global layout structure (beyond adding the Projects navigation item to the Side_Nav), design tokens, or existing component styles.
2. THE implementation SHALL use existing UI components (buttons, modals, badges, inputs, drawers, pagination) and SHALL NOT create new base UI components.

### Requirement 29: Project Navigator Panel Dark Mode Consistency

**User Story:** As a user, I want all new components and pages to render correctly in both light and dark modes, so that the visual experience is consistent.

#### Acceptance Criteria

1. THE Projects_Page, Project_Detail_Page, Create Project modal, and all new components SHALL use existing design token CSS variables so that dark mode is automatically supported via the ThemeProvider.
