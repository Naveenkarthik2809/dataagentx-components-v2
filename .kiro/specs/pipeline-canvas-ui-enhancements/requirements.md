# Requirements Document

## Introduction

This document defines the requirements for enhancing the pipeline canvas workspace UI. The enhancements include making the left sidebar collapsible, adding an agent chat sidebar, improving canvas dot grid visibility, introducing a schema browser panel for destination schemas, and repositioning all left-side sidebars to the right side of the canvas.

## Glossary

- **Pipeline_Sidebar**: The navigation sidebar component (`PipelineSidebar`) that displays the "Pipelines" title, navigation items (Dashboard, Scheduling), branding, and a "New Pipeline" button.
- **Agent_Chat_Sidebar**: A new sidebar panel providing agent chat functionality within the pipeline workspace.
- **Canvas**: The main pipeline workspace area where nodes are placed and connected, using a dot-grid background pattern.
- **Canvas_Dot_Grid**: The CSS utility class (`.canvas-dot-grid`) that renders a repeating radial-gradient dot pattern as the canvas background.
- **Schema_Browser**: A tree-view panel that displays destination database schemas, tables, and views in a hierarchical folder structure.
- **Workspace_TopBar**: The top toolbar component (`WorkspaceTopBar`) containing pipeline controls, node-type toolbar items, and action buttons.
- **Node_Sidebar**: The right-side panel (`NodeSidebar`) that opens when toolbar items are clicked, displaying source/target pickers and transform options.
- **Inspector_Panel**: The right-side panel (`InspectorPanel`) that shows node properties, columns, code, and AI generation options.
- **Schema_Node**: A tree item representing a database schema (e.g., INFORMATION_SCHEMA, PUBLIC) within the Schema_Browser.
- **Table_Node**: A tree item representing a database table within a schema in the Schema_Browser.
- **View_Node**: A tree item representing a database view within a schema in the Schema_Browser.

## Requirements

### Requirement 1: Collapsible Pipeline Sidebar

**User Story:** As a pipeline developer, I want to collapse the Pipeline_Sidebar to show only icons, so that I can maximize canvas workspace area when I do not need navigation labels.

#### Acceptance Criteria

1. THE Pipeline_Sidebar SHALL provide a toggle control that switches between expanded and collapsed states.
2. WHILE the Pipeline_Sidebar is in collapsed state, THE Pipeline_Sidebar SHALL display only navigation icons without text labels.
3. WHILE the Pipeline_Sidebar is in expanded state, THE Pipeline_Sidebar SHALL display navigation icons with their corresponding text labels.
4. WHILE the Pipeline_Sidebar is in collapsed state, THE Pipeline_Sidebar SHALL reduce its width to accommodate icon-only display.
5. WHEN the user clicks the collapse toggle, THE Pipeline_Sidebar SHALL animate the transition between expanded and collapsed states.
6. THE Pipeline_Sidebar SHALL persist the collapsed or expanded state across page navigations within the pipeline section.
7. WHILE the Pipeline_Sidebar is in collapsed state, THE Pipeline_Sidebar SHALL display a tooltip on hover over each icon showing the navigation label.

### Requirement 2: Agent Chat Sidebar

**User Story:** As a pipeline developer, I want an agent chat sidebar in the pipeline workspace, so that I can interact with an AI assistant while building pipelines without leaving the canvas.

#### Acceptance Criteria

1. THE Workspace_TopBar SHALL provide a button to open the Agent_Chat_Sidebar.
2. WHEN the user clicks the agent chat button, THE Agent_Chat_Sidebar SHALL open as a panel adjacent to the Pipeline_Sidebar.
3. THE Agent_Chat_Sidebar SHALL display a message input field at the bottom for the user to type messages.
4. THE Agent_Chat_Sidebar SHALL display a scrollable message history area showing previous messages.
5. WHEN the user submits a message, THE Agent_Chat_Sidebar SHALL display the user message in the message history.
6. THE Agent_Chat_Sidebar SHALL provide a close button to dismiss the panel.
7. WHEN the Agent_Chat_Sidebar is closed, THE Canvas SHALL reclaim the space previously occupied by the panel.
8. THE Agent_Chat_Sidebar SHALL display a model selector dropdown at the top of the panel allowing the user to switch between available AI models.
9. THE Agent_Chat_Sidebar SHALL populate the model selector with AI model data from the AI Models registry mock data (including model name, provider, and type).
10. WHEN the user selects a different model from the model selector, THE Agent_Chat_Sidebar SHALL update the active model and display the selected model name in the selector.
11. THE Agent_Chat_Sidebar SHALL default to the first available LLM-type model in the model selector.
12. THE Agent_Chat_Sidebar SHALL follow the design system using Material Design 3 tokens, brutalist shadow style, uppercase tracking-widest labels, and the consistent color scheme.

### Requirement 3: Canvas Dot Grid Visibility Enhancement

**User Story:** As a pipeline developer, I want the canvas dot grid pattern to be more clearly visible, so that I can better orient myself and align nodes on the canvas.

#### Acceptance Criteria

1. THE Canvas_Dot_Grid SHALL render dots with increased size compared to the current 1px radius.
2. THE Canvas_Dot_Grid SHALL render dots with increased opacity or contrast relative to the canvas background.
3. THE Canvas_Dot_Grid SHALL maintain consistent dot visibility across both light (Alabaster) and dark (Obsidian) themes.
4. THE Canvas_Dot_Grid SHALL preserve the 24px grid spacing between dots.

### Requirement 4: Schema Browser Panel

**User Story:** As a pipeline developer, I want a schema browser in the workspace top bar, so that I can explore destination database schemas, tables, and views in a familiar tree structure and create schemas within tables.

#### Acceptance Criteria

1. THE Workspace_TopBar SHALL display a "Schemas" button in the node-type toolbar row.
2. WHEN the user clicks the "Schemas" button, THE Schema_Browser SHALL open as a sidebar panel.
3. THE Schema_Browser SHALL display schemas as top-level expandable folder nodes (e.g., INFORMATION_SCHEMA, PUBLIC).
4. WHEN the user expands a Schema_Node, THE Schema_Browser SHALL display "Tables" and "Views" as child folder groups.
5. WHEN the user expands the "Tables" folder, THE Schema_Browser SHALL display individual Table_Node items (e.g., ENGINEERING_METRICS, ISSUE_TYPE, TEAM).
6. WHEN the user expands the "Views" folder, THE Schema_Browser SHALL display individual View_Node items.
7. THE Schema_Browser SHALL display expand/collapse chevron icons for each folder node.
8. THE Schema_Browser SHALL display a context menu trigger ("..." button) on each tree item for additional actions.
9. WHEN the user activates the context menu on a "Tables" folder, THE Schema_Browser SHALL provide a "Create Schema" action.
10. WHEN the user selects "Create Schema", THE Schema_Browser SHALL display an inline input or modal for entering the new schema name.
11. THE Schema_Browser SHALL follow the design system using Material Design 3 tokens, brutalist shadow style, uppercase tracking-widest labels, and folder/table/view icons consistent with the existing icon system.
12. THE Schema_Browser SHALL provide a search or filter input to locate schemas, tables, or views by name.

### Requirement 5: Reposition Sidebars to Right Side

**User Story:** As a pipeline developer, I want all pipeline workspace sidebars positioned on the right side of the canvas, so that the layout is consistent and the left side remains unobstructed for canvas work.

#### Acceptance Criteria

1. THE Pipeline_Sidebar SHALL render on the right side of the viewport with a left border instead of a right border.
2. THE Agent_Chat_Sidebar SHALL render on the right side of the viewport adjacent to the Pipeline_Sidebar.
3. THE Node_Sidebar SHALL continue to render on the right side of the viewport.
4. THE Inspector_Panel SHALL continue to render on the right side of the viewport.
5. WHEN multiple right-side panels are open simultaneously, THE Canvas SHALL adjust its available width to accommodate all open panels.
6. THE Canvas controls (zoom in, zoom out, minimap toggle) SHALL reposition from bottom-left to bottom-left of the remaining canvas area (not overlapping sidebars).
7. THE Workspace_TopBar SHALL span the full viewport width above all sidebars and the canvas.
