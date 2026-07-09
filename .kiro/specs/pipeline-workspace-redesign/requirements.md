# Requirements Document

## Introduction

This document defines the requirements for a comprehensive redesign of the Pipeline Workspace in the DataAgentX frontend application. The redesign covers five major areas: replacing the top category bar with a canvas-triggered Add Node Sidebar, introducing a DDL/Transaction node category, adding per-node execution with a results drawer, overhauling the workspace layout with Chrome-like tabs and a dedicated chat area, and implementing a dynamic JSON-config-driven node configuration sidebar powered by Zustand.

## Glossary

- **Workspace**: The full-page pipeline builder environment containing the canvas, sidebars, top bar, and associated panels.
- **Canvas**: The React Flow-based visual area where pipeline nodes are placed and connected.
- **Add_Node_Sidebar**: A slide-out panel triggered from the canvas that displays node categories and their items for adding nodes to the pipeline.
- **Node_Category**: A grouping of related node types (e.g., SOURCE/TARGET, TRANSFORM, DDL/TRANSACTION).
- **Node_Card**: A visual card element representing a single node type within a category, displayed in a grid layout.
- **DDL_Transaction_Category**: A new node category containing DDL operations (CREATE, ALTER, DROP) and transaction control cards (BEGIN, COMMIT, ROLLBACK).
- **Node_Run_Drawer**: A bottom or side drawer that displays execution results after running a single node.
- **Top_Bar**: The horizontal bar at the top of the workspace containing navigation, pipeline metadata, and branch controls.
- **Pipeline_Tab**: A Chrome-style tab representing an open pipeline file or graph, supporting add and close actions.
- **Config_Sidebar**: The right-side panel that displays and edits configuration for the currently selected node.
- **Node_Config_Schema**: A JSON object that declaratively defines the form fields, types, validations, and layout for a specific node type's configuration.
- **Workspace_Store**: The Zustand store (`useWorkspaceStore`) managing all workspace state including nodes, connections, UI panels, and execution.
- **Pipeline_Builder_Store**: The Zustand store (`usePipelineBuilderStore`) managing pipeline list, creation, and per-pipeline canvas persistence.
- **View_Switch**: A toggle control that switches between file/graph view modes.

## Requirements

### Requirement 1: Add Node Sidebar Trigger

**User Story:** As a pipeline builder user, I want to add nodes via a sidebar triggered from the canvas, so that I have more screen space for the pipeline graph and a clearer node browsing experience.

#### Acceptance Criteria

1. THE Workspace SHALL display an "add node" icon button on the Canvas.
2. WHEN the user clicks the add node icon button, THE Add_Node_Sidebar SHALL open as a slide-out panel on the left side of the Canvas.
3. WHILE the Add_Node_Sidebar is open, THE Workspace SHALL display a search input at the top of the Add_Node_Sidebar.
4. THE Add_Node_Sidebar SHALL display all Node_Category names as collapsible header bars.
5. WHEN the user selects a Node_Category header, THE Add_Node_Sidebar SHALL expand that category and display its Node_Cards in a 2-column grid layout.
6. WHEN the user types in the search input, THE Add_Node_Sidebar SHALL filter Node_Cards across all categories to show only items matching the search query.
7. WHEN the user clicks a Node_Card, THE Workspace_Store SHALL add a new node of that type to the Canvas at a default position.
8. WHEN the user clicks outside the Add_Node_Sidebar or clicks the close button, THE Add_Node_Sidebar SHALL close.
9. THE Workspace SHALL remove the existing horizontal top category bar from the layout.

### Requirement 2: DDL/Transaction Category

**User Story:** As a data engineer, I want a dedicated DDL/Transaction category, so that I can manage schema changes and transaction boundaries within my pipeline.

#### Acceptance Criteria

1. THE Add_Node_Sidebar SHALL include a Node_Category named "DDL/Transaction".
2. THE DDL_Transaction_Category SHALL contain DDL operation cards: "Create Table", "Alter Table", and "Drop Table".
3. THE DDL_Transaction_Category SHALL contain transaction control cards: "Begin Transaction", "Commit", and "Rollback".
4. WHEN the user adds a DDL node from the DDL_Transaction_Category, THE Workspace_Store SHALL create a node with type "ddl" and the appropriate subtype in its config.
5. WHEN the user adds a transaction control node, THE Workspace_Store SHALL create a node with type "transaction" and the appropriate subtype (begin, commit, or rollback) in its config.
6. THE Add_Node_Sidebar SHALL remove DDL operations from the Transform category.

### Requirement 3: Per-Node Execution with Results Drawer

**User Story:** As a pipeline developer, I want to run individual nodes and see their results in a drawer, so that I can iteratively test and debug each step of my pipeline.

#### Acceptance Criteria

1. WHEN a node is selected on the Canvas, THE Workspace SHALL display a "Run" action button on the node or in the Config_Sidebar.
2. WHEN the user clicks the Run button on a node, THE Workspace_Store SHALL initiate execution for that single node using its current configuration.
3. WHILE a node execution is in progress, THE Node_Run_Drawer SHALL open and display a loading/progress indicator.
4. WHEN the node execution completes successfully, THE Node_Run_Drawer SHALL display the result data in a tabular preview format.
5. IF the node execution fails, THEN THE Node_Run_Drawer SHALL display the error message and relevant diagnostic information.
6. THE Node_Run_Drawer SHALL use the same visual style as the existing Pipeline_Runner drawer.
7. WHEN the user closes the Node_Run_Drawer, THE Workspace_Store SHALL update the drawer visibility state to closed.

### Requirement 4: Workspace Layout Overhaul

**User Story:** As a pipeline builder user, I want a reorganized workspace layout with a top bar, tabbed navigation, and dedicated chat area, so that I can work on multiple pipeline files efficiently with AI assistance always accessible.

#### Acceptance Criteria

1. THE Top_Bar SHALL display a back button, the pipeline name, a branch selector dropdown, and a schemas button.
2. THE Workspace SHALL display a secondary bar below the Top_Bar containing a View_Switch (file/graph toggle) and a Pipeline_Tab bar.
3. THE Pipeline_Tab bar SHALL display open pipeline files as Chrome-style tabs with close buttons.
4. WHEN the user clicks the add tab button, THE Workspace SHALL create a new empty pipeline tab.
5. WHEN the user clicks a Pipeline_Tab close button, THE Workspace SHALL close that tab and switch to the nearest remaining tab.
6. WHEN the user clicks a Pipeline_Tab, THE Workspace SHALL switch the Canvas to display that tab's pipeline content.
7. THE Workspace SHALL position a full-height chat area on the left side of the layout.
8. THE Workspace SHALL position the Canvas in the center of the layout between the chat area and the Config_Sidebar.
9. WHILE a node is selected, THE Workspace SHALL display the Config_Sidebar on the right side of the layout.
10. WHEN no node is selected, THE Workspace SHALL hide the Config_Sidebar.

### Requirement 5: Dynamic Config Sidebar — Schema-Driven Forms

**User Story:** As a pipeline builder user, I want the right sidebar to dynamically render configuration forms based on the selected node type, so that each node type presents its relevant options without hardcoded UI.

#### Acceptance Criteria

1. THE Config_Sidebar SHALL render form fields dynamically based on the Node_Config_Schema for the selected node's type.
2. THE Workspace SHALL define a Node_Config_Schema JSON object for each supported node type that specifies field names, field types, labels, validation rules, default values, and layout order.
3. WHEN the user selects a "source-table" node, THE Config_Sidebar SHALL render fields for authentication method, schema selection, table selection, and column multi-select as defined by the source-table Node_Config_Schema.
4. WHEN the user selects a "create-table" (DDL) node, THE Config_Sidebar SHALL render fields for database name, table type, column definitions, and table name as defined by the create-table Node_Config_Schema.
5. WHEN the user selects a "transform" node with a pipeline subtype, THE Config_Sidebar SHALL render a field to select a transformation pipeline as defined by the transform-pipeline Node_Config_Schema.
6. WHEN the user modifies a field in the Config_Sidebar, THE Workspace_Store SHALL update the selected node's config data in real-time (on each field change), so that the Canvas and all other UI components reflect the latest state immediately.
7. WHEN the user submits the Config_Sidebar form, THE Workspace_Store SHALL persist the final node config state (supporting both create and update operations).
8. THE Config_Sidebar form fields SHALL always render their current values by reading from the Workspace_Store — every single render cycle SHALL retrieve data from Zustand to keep the UI in sync.
9. THE Config_Sidebar SHALL support both creating new node configurations and updating existing node configurations using the same schema-driven form.
10. THE Workspace_Store SHALL be the single source of truth for all Node_Config_Schema definitions and node configuration state.
11. FOR ALL Node_Config_Schema definitions, serializing to JSON and parsing back SHALL produce an equivalent schema object (round-trip property).

### Requirement 6: Node Config Schema Definition and Mock Data

**User Story:** As a developer, I want all node configuration schemas defined in a single mock data file (following the existing `mock-data.ts` pattern), loaded via Zustand to UI components, so that adding new node types requires only adding an entry to the mock data without new UI components.

#### Acceptance Criteria

1. THE Workspace SHALL define a SINGLE mock data file (e.g., `node-configs-mock.ts`) that contains Node_Config_Schema definitions for ALL supported node types (source-table, create-table, alter-table, drop-table, begin-transaction, commit, rollback, transform-pipeline, join, merge, filter, aggregate, logic, rules, import, semantic-model, custom, and all other node types).
2. THE single mock data file SHALL also define the category groupings and card metadata (icon, label, description) for each node type, so that the Add_Node_Sidebar card listing is driven entirely from this file.
3. EACH Node_Config_Schema entry SHALL specify field names, field types, labels, validation rules, default values, conditional visibility rules, and layout order.
4. THE Node_Config_Schema SHALL support field types: text, number, select, multi-select, boolean, textarea, and column-definition-list.
5. THE Node_Config_Schema SHALL support field-level validation rules including required, min-length, max-length, pattern, and custom validators.
6. THE Node_Config_Schema SHALL support conditional field visibility based on the values of other fields in the same schema.
7. THE Workspace_Store SHALL load the entire mock data file on initialization and serve all Node_Config_Schema definitions and category/card data as the single source of truth to UI components.
8. WHEN a UI component needs a node's config schema or the node card listing, IT SHALL retrieve it from the Workspace_Store (not import directly from the mock data file).
9. WHEN a Node_Config_Schema includes a field with type "select", THE Config_Sidebar SHALL render a dropdown with options defined in the schema or fetched from the Workspace_Store.
10. WHEN a Node_Config_Schema includes a conditional visibility rule, THE Config_Sidebar SHALL show or hide the dependent field based on the current value of the controlling field.
11. FOR ALL valid Node_Config_Schema objects, serializing to JSON and parsing back SHALL produce an equivalent schema object (round-trip property).

### Requirement 7: Add Node Sidebar — Category and Card Data

**User Story:** As a pipeline builder user, I want all node categories and their items organized in the sidebar, so that I can quickly find and add any node type.

#### Acceptance Criteria

1. THE Add_Node_Sidebar SHALL include the following categories: "Source/Target", "Transform", "Join/Merge", "Logic", "Rules", "DDL/Transaction", "Import", "Source/Dest Mode", "Semantic Model", and "Custom".
2. EACH Node_Card SHALL display an icon, a label, and a brief description.
3. THE Node_Cards within each category SHALL be rendered in a 2-column grid with consistent card dimensions and spacing.
4. WHEN the search input is empty, THE Add_Node_Sidebar SHALL display all categories in their default collapsed state.
5. WHEN the search input matches cards across multiple categories, THE Add_Node_Sidebar SHALL expand all matching categories and highlight matched cards.
6. THE Workspace_Store SHALL provide the category and card data to the Add_Node_Sidebar component.

### Requirement 8: Resizable Drawers and Panels

**User Story:** As a pipeline builder user, I want all drawers (AI drawer, config drawer, node run results drawer) to be resizable, so that I can adjust them to my preferred size while respecting the workspace layout boundaries.

#### Acceptance Criteria

1. THE Node_Run_Drawer, AI chat drawer, and Config_Sidebar SHALL be resizable by dragging their edges.
2. ALL resizable drawers SHALL respect a minimum and maximum size constraint to prevent them from collapsing or overflowing.
3. ALL resizable drawers SHALL maintain an offset from the Top_Bar (not overlap the header).
4. THE Config_Sidebar SHALL maintain an offset from the Top_Bar and not overlap any top navigation elements.
5. WHEN a drawer is resized, THE Workspace_Store SHALL persist the drawer's size so it is retained across interactions.
6. THE Canvas SHALL dynamically adjust its available area when drawers are resized.

### Requirement 9: Pipeline Tabs State Management

**User Story:** As a developer, I want pipeline tabs managed through Zustand, so that tab state is consistent and predictable across the workspace.

#### Acceptance Criteria

1. THE Workspace_Store SHALL maintain an ordered list of open Pipeline_Tabs with each tab containing an id, label, pipeline reference, and active status.
2. WHEN a new tab is added, THE Workspace_Store SHALL append it to the tab list and set it as the active tab.
3. WHEN a tab is closed, THE Workspace_Store SHALL remove it from the tab list and activate the adjacent tab.
4. WHEN the last remaining tab is closed, THE Workspace_Store SHALL create a new empty default tab.
5. WHEN the user reorders tabs via drag, THE Workspace_Store SHALL update the tab order without changing the active tab.
6. FOR ALL tab operations (add, close, reorder, switch), THE Workspace_Store SHALL preserve the canvas state of inactive tabs.
