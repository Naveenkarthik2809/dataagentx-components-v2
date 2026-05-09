# Requirements Document

## Introduction

The Next-Gen Pipeline Builder is a comprehensive overhaul of the existing visual ETL/ELT pipeline builder within the DataAgentX platform. The current custom canvas implementation is replaced with React Flow for a production-grade node graph experience. The feature introduces new first-class node types (semantic models, domain models), a multi-stage node inspector with selection-driven mock data, dual-sync config-to-code generation, and multi-runtime environment support with pre-run validation. All data flows through Zustand stores using mock data generators, following the established architecture patterns. The Stitch Brutalist Design System (Alabaster/Obsidian themes) is applied throughout.

## Glossary

- **Pipeline_Builder**: The top-level visual ETL/ELT workspace where users design, configure, and execute data pipelines by arranging nodes on a canvas and connecting them.
- **React_Flow_Canvas**: The interactive node graph surface powered by the React Flow library, replacing the current custom canvas implementation. Provides pan, zoom, minimap, node rendering, and edge rendering.
- **Canvas_Node**: A visual element on the React_Flow_Canvas representing a pipeline step. Types include source, source-table, transform, model, virtual-object, test, snapshot, exposure, semantic-model, and domain-model.
- **Node_Palette**: A sidebar panel from which users drag-and-drop Canvas_Nodes onto the React_Flow_Canvas.
- **Node_Inspector**: A drawer panel that opens when a user clicks a Canvas_Node, displaying configuration stages including type, source location, properties, data preview, and stage-specific settings.
- **Semantic_Model_Node**: A first-class Canvas_Node type representing a semantic model entity that can be browsed, dropped onto the canvas, and configured through all pipeline stages.
- **Domain_Model_Node**: A first-class Canvas_Node type representing a domain model from the domain-models mock generator, browsable and droppable onto the canvas.
- **Config_Code_Engine**: The subsystem responsible for auto-generating code files (SQL or Python) from Canvas_Node configurations and maintaining dual-sync between config state and generated file content.
- **Runtime_Environment**: One of three execution targets for a pipeline: Databricks (SQL only), Snowflake (SQL only), or DataAgentX_Runtime (SQL and Python).
- **Environment_Validator**: The pre-run validation subsystem that checks pipeline node language compatibility against the selected Runtime_Environment before execution.
- **Workspace_Store**: The Zustand store (`workspace-store.ts`) managing canvas state, nodes, connections, execution, and UI toggles.
- **Pipeline_Builder_Store**: The Zustand store (`pipeline-builder-store.ts`) managing the pipeline list, creation, deletion, and per-pipeline canvas state persistence.
- **Mock_Data_Layer**: The collection of Zustand stores and mock data generators in `frontend/lib/pipeline-workspace/mock/` and `frontend/lib/mock/generators/` that supply all data to the Pipeline_Builder without backend calls.
- **Stitch_Design_System**: The brutalist design system defined in `globals.css` with Alabaster (light) and Obsidian (dark) themes, using Space Grotesk, Manrope, and JetBrains Mono font tokens and brutalist shadow tokens.
- **Dual_Sync**: The bidirectional synchronization mechanism where changes to a Canvas_Node configuration update the corresponding generated code file, and edits to the code file update the Canvas_Node configuration.
- **Context_Menu**: A right-click menu on Canvas_Nodes or the React_Flow_Canvas providing contextual actions such as delete, duplicate, configure, and connect.
- **Selection_Driven_Mock_Data**: Mock data that dynamically changes based on user selections within the Node_Inspector, reflecting the chosen source, table, columns, or configuration at each stage.
- **File_Tree_View**: The existing file navigation panel (`file-tree-view.tsx`) that displays auto-generated code files organized by pipeline structure.
- **Virtual_Object_Builder**: The inline builder component within the Node_Inspector that allows users to define field mappings, join definitions, and view a live SQL preview for virtual-object Canvas_Nodes.
- **Column_Mapping_Drawer**: A modal overlay component (`column-mapper.tsx`) that displays source-to-destination column mappings, supports per-column toggle, load type selection (append, overwrite, incremental), and draft-then-apply editing.
- **Pipeline_Runner**: The collapsible bottom panel component (`pipeline-runner.tsx`) that displays pipeline execution progress for both dry-run and full-run modes, including execution phases, task statuses, elapsed time, live logs, and metrics.

## Requirements

### Requirement 1: React Flow Canvas Integration

**User Story:** As a pipeline engineer, I want the canvas to use React Flow so that I get a production-grade node graph experience with reliable pan, zoom, minimap, and edge rendering.

#### Acceptance Criteria

1. THE React_Flow_Canvas SHALL render all Canvas_Nodes using the React Flow library as the underlying graph engine.
2. THE React_Flow_Canvas SHALL support pan and zoom interactions via mouse drag and scroll wheel.
3. THE React_Flow_Canvas SHALL display a toggleable minimap showing all Canvas_Nodes and the current viewport position.
4. WHEN a user drags a node type from the Node_Palette onto the React_Flow_Canvas, THE Pipeline_Builder SHALL create a new Canvas_Node at the drop position.
5. WHEN a user draws an edge between two Canvas_Nodes on the React_Flow_Canvas, THE Workspace_Store SHALL create a new connection record with source and target node identifiers.
6. THE React_Flow_Canvas SHALL render edges as curved bezier paths with directional arrow markers between connected Canvas_Nodes.
7. IF a user attempts to create a connection that would form a cycle in the directed graph, THEN THE Workspace_Store SHALL reject the connection and leave the graph unchanged.
8. THE React_Flow_Canvas SHALL support multi-select of Canvas_Nodes via shift-click or box selection.
9. WHEN a user right-clicks on a Canvas_Node, THE React_Flow_Canvas SHALL display a Context_Menu with actions including delete, duplicate, and configure.
10. WHEN a user right-clicks on an empty area of the React_Flow_Canvas, THE React_Flow_Canvas SHALL display a Context_Menu with actions including add node, paste, and reset view.

### Requirement 2: Extended Node Type System

**User Story:** As a data architect, I want semantic models and domain models as first-class node types so that I can incorporate them directly into pipeline designs.

#### Acceptance Criteria

1. THE Pipeline_Builder SHALL support the following Canvas_Node types: source, source-table, transform, model, virtual-object, test, snapshot, exposure, semantic-model, and domain-model.
2. WHEN a user adds a Semantic_Model_Node to the React_Flow_Canvas, THE Pipeline_Builder SHALL render the node with a distinct visual style differentiating it from other node types.
3. WHEN a user adds a Domain_Model_Node to the React_Flow_Canvas, THE Pipeline_Builder SHALL render the node with a distinct visual style differentiating it from other node types.
4. THE Node_Palette SHALL include browsable sections for semantic models and domain models alongside existing source, transform, and target sections.
5. WHEN a user selects a domain model from the Node_Palette, THE Pipeline_Builder SHALL load the domain model data from the Mock_Data_Layer using the domain-models generator.
6. THE Workspace_Store SHALL store Semantic_Model_Node and Domain_Model_Node configurations using the same node config pattern as existing node types.

### Requirement 3: Node Palette and Drag-Drop

**User Story:** As a pipeline engineer, I want a node palette with categorized node types so that I can quickly find and add nodes to my pipeline.

#### Acceptance Criteria

1. THE Node_Palette SHALL display node types organized into categories: Sources, Transforms, Targets, Semantic Models, Domain Models, Tests, and Snapshots.
2. WHEN a user drags a node type from the Node_Palette, THE Pipeline_Builder SHALL show a visual drag preview following the cursor.
3. WHEN a user drops a node type onto the React_Flow_Canvas, THE Workspace_Store SHALL add a new Canvas_Node at the calculated canvas position adjusted for current pan offset and zoom level.
4. THE Node_Palette SHALL include a search input that filters displayed node types by name.
5. WHEN the Node_Palette is open, THE Pipeline_Builder SHALL close the Node_Inspector to avoid overlapping panels.

### Requirement 4: Node Inspector with Configuration Stages

**User Story:** As a pipeline engineer, I want a multi-stage node inspector so that I can configure every aspect of a node with live data previews at each stage.

#### Acceptance Criteria

1. WHEN a user clicks on a Canvas_Node, THE Node_Inspector SHALL open as a drawer panel displaying the node type, source location, properties, data preview, and configuration stages.
2. THE Node_Inspector SHALL display configuration stages appropriate to the selected node type (source nodes show connection and table selection; transform nodes show transform configuration; target nodes show materialization and schema settings).
3. WHILE the Node_Inspector is open for a source or source-table node, THE Node_Inspector SHALL display a data preview section showing sample rows from the Selection_Driven_Mock_Data.
4. WHEN a user changes a selection within the Node_Inspector (such as selecting a different table or column), THE Node_Inspector SHALL update the data preview to reflect the new selection using Selection_Driven_Mock_Data.
5. THE Node_Inspector SHALL include tabs for Properties, Columns, Transform (for transform nodes), Code, and AI, consistent with the existing inspector tab structure.
6. WHEN a user clicks on a Semantic_Model_Node, THE Node_Inspector SHALL display the semantic model entities, source tables, and version information from the Mock_Data_Layer.
7. WHEN a user clicks on a Domain_Model_Node, THE Node_Inspector SHALL display the domain model entities, events, rules, and semantic models from the Mock_Data_Layer.

### Requirement 5: Selection-Driven Mock Data

**User Story:** As a pipeline engineer, I want data previews and configurations to dynamically reflect my selections so that I can verify my pipeline design at every stage.

#### Acceptance Criteria

1. THE Mock_Data_Layer SHALL provide mock data through Zustand stores located in the `frontend/lib/pipeline-workspace/mock/` directory.
2. WHEN a user selects a source connector and table in the Node_Inspector, THE Mock_Data_Layer SHALL return column definitions and sample row data corresponding to the selected table.
3. WHEN a user configures a transform node (such as selecting a deduplication column or join keys), THE Mock_Data_Layer SHALL return a transformed data preview reflecting the configured transformation.
4. THE Mock_Data_Layer SHALL supply mock data for all node types including semantic-model and domain-model nodes.
5. WHEN a user navigates through configuration stages in the Node_Inspector, THE Mock_Data_Layer SHALL provide stage-appropriate data at each step without requiring backend calls.

### Requirement 6: Config-to-Code Generation with Dual Sync

**User Story:** As a pipeline engineer, I want every node configuration to auto-generate a corresponding code file and keep config and code in sync so that I can work in either the visual canvas or the code editor.

#### Acceptance Criteria

1. WHEN a user configures a Canvas_Node on the React_Flow_Canvas, THE Config_Code_Engine SHALL auto-generate a corresponding code file (SQL or Python) based on the node configuration.
2. THE Config_Code_Engine SHALL generate SQL code for source-table, transform, model, and exposure node types.
3. WHERE the selected Runtime_Environment supports Python, THE Config_Code_Engine SHALL generate Python code as an alternative to SQL for applicable node types.
4. WHEN a user modifies a Canvas_Node configuration in the Node_Inspector, THE Config_Code_Engine SHALL update the corresponding generated code file to reflect the configuration change.
5. WHEN a user edits a generated code file in the File_Tree_View, THE Config_Code_Engine SHALL update the corresponding Canvas_Node configuration in the Workspace_Store to reflect the code change.
6. THE File_Tree_View SHALL display all auto-generated code files organized by node type and pipeline structure.
7. FOR ALL valid Canvas_Node configurations, generating code from the configuration and then parsing the code back to a configuration SHALL produce an equivalent node configuration (round-trip property).

### Requirement 7: Runtime Environment Selection

**User Story:** As a pipeline engineer, I want to select from Databricks, Snowflake, or DataAgentX Runtime so that I can target the correct execution environment for my pipeline.

#### Acceptance Criteria

1. THE Pipeline_Builder SHALL provide a Runtime_Environment selector in the workspace top bar with three options: Databricks, Snowflake, and DataAgentX_Runtime.
2. WHEN a user selects Databricks as the Runtime_Environment, THE Pipeline_Builder SHALL restrict code generation to SQL only.
3. WHEN a user selects Snowflake as the Runtime_Environment, THE Pipeline_Builder SHALL restrict code generation to SQL only.
4. WHEN a user selects DataAgentX_Runtime as the Runtime_Environment, THE Pipeline_Builder SHALL allow code generation in both SQL and Python.
5. THE Workspace_Store SHALL persist the selected Runtime_Environment as part of the pipeline state.

### Requirement 8: Environment Validation Before Run

**User Story:** As a pipeline engineer, I want the system to validate my pipeline against the selected runtime before execution so that I am warned about incompatible configurations before wasting time on a failed run.

#### Acceptance Criteria

1. WHEN a user initiates a pipeline run or dry-run, THE Environment_Validator SHALL check all Canvas_Nodes in the pipeline for language compatibility with the selected Runtime_Environment.
2. IF the pipeline contains one or more Canvas_Nodes configured with Python code AND the selected Runtime_Environment is Databricks, THEN THE Environment_Validator SHALL block execution and display an error message stating that Databricks supports SQL only.
3. IF the pipeline contains one or more Canvas_Nodes configured with Python code AND the selected Runtime_Environment is Snowflake, THEN THE Environment_Validator SHALL block execution and display an error message stating that Snowflake supports SQL only.
4. WHEN the Environment_Validator blocks execution, THE Pipeline_Builder SHALL display the list of incompatible Canvas_Nodes by name in the error message.
5. WHEN the selected Runtime_Environment is DataAgentX_Runtime, THE Environment_Validator SHALL allow execution regardless of whether nodes use SQL or Python.
6. THE Environment_Validator SHALL complete validation before any execution phase begins.

### Requirement 9: Pipeline Execution with Runner Panel

**User Story:** As a pipeline engineer, I want to run or dry-run my pipeline and see real-time execution progress so that I can monitor task completion and diagnose failures.

#### Acceptance Criteria

1. WHEN a user clicks the Run button, THE Pipeline_Builder SHALL start pipeline execution in run mode after passing environment validation.
2. WHEN a user clicks the Dry Run button, THE Pipeline_Builder SHALL start pipeline execution in dry-run mode after passing environment validation.
3. WHILE a pipeline execution is in progress, THE Pipeline_Builder SHALL display a runner panel showing the current execution phase, task statuses, and elapsed time.
4. THE Pipeline_Builder SHALL progress execution through phases: initialization, configuration, preparing, setting-up, starting, running, and completed.
5. WHEN a user clicks the stop button during execution, THE Pipeline_Builder SHALL terminate the execution, mark running tasks as failed, and mark pending tasks as skipped.
6. WHEN execution completes, THE Pipeline_Builder SHALL display the final status (completed or failed) with task durations in the runner panel.

### Requirement 10: Existing Feature Preservation

**User Story:** As a pipeline engineer, I want all existing pipeline builder functionality preserved so that the upgrade does not remove capabilities I depend on.

#### Acceptance Criteria

1. THE Pipeline_Builder SHALL preserve the pipeline list management functionality including creating, opening, deleting, and switching between pipelines via the Pipeline_Builder_Store.
2. THE Pipeline_Builder SHALL preserve the onboarding and template selection flow for new pipelines.
3. THE Pipeline_Builder SHALL preserve the column mapping drawer functionality for mapping source columns to destination columns, including load type selection and per-column toggle controls.
4. THE Pipeline_Builder SHALL preserve the destination selector for configuring target node destinations.
5. THE Pipeline_Builder SHALL preserve the file tree view with the ability to navigate from a Canvas_Node code tab to the corresponding file.
6. THE Pipeline_Builder SHALL preserve the transformation builder for configuring transform node subtypes (deduplication, type-casting, null-handling, data-validation, standardization, pii-masking, filter, join, aggregate, custom-expression).
7. THE Pipeline_Builder SHALL preserve the source connector picker, target connector picker, and semantic models picker in the Node_Palette.
8. THE Pipeline_Builder SHALL preserve per-pipeline canvas state persistence when switching between pipelines.
9. THE Pipeline_Builder SHALL preserve the Virtual_Object_Builder within the Node_Inspector, including field mapping, join configuration, and live SQL preview generation for virtual-object Canvas_Nodes.
10. THE Pipeline_Builder SHALL preserve the Pipeline_Runner panel for both dry-run and full-run execution modes, including execution phase progression, task status tracking, elapsed time display, collapsible panel, and stop execution controls.

### Requirement 11: Stitch Brutalist Design System Compliance

**User Story:** As a designer, I want the pipeline builder to use the Stitch Brutalist Design System tokens so that the visual experience is consistent with the rest of the DataAgentX platform.

#### Acceptance Criteria

1. THE Pipeline_Builder SHALL use color tokens from the Stitch_Design_System defined in `globals.css` for all surface, primary, secondary, tertiary, error, and outline colors.
2. THE Pipeline_Builder SHALL use the Alabaster theme tokens for light mode and the Obsidian theme tokens for dark mode.
3. THE Pipeline_Builder SHALL use Space Grotesk for headline text, Manrope for body and label text, and JetBrains Mono for code text, as defined by the Stitch_Design_System font tokens.
4. THE Pipeline_Builder SHALL use brutalist shadow tokens (`--shadow-brutalist`, `--shadow-brutalist-soft`) for elevated elements such as buttons, panels, and Canvas_Nodes.
5. THE Pipeline_Builder SHALL use unique component names and layouts that do not duplicate exact names from external reference screenshots.

### Requirement 12: State Management Architecture

**User Story:** As a developer, I want all pipeline builder state managed through Zustand stores with mock data in a dedicated folder so that the architecture is consistent with the rest of the application.

#### Acceptance Criteria

1. THE Pipeline_Builder SHALL manage all canvas state, node state, connection state, execution state, and UI state through the Workspace_Store implemented with Zustand.
2. THE Pipeline_Builder SHALL manage pipeline list state, creation, deletion, and per-pipeline persistence through the Pipeline_Builder_Store implemented with Zustand.
3. THE Mock_Data_Layer SHALL store all mock data generators and mock data files in the `frontend/lib/pipeline-workspace/mock/` directory.
4. THE Pipeline_Builder SHALL define all TypeScript type definitions in dedicated `types.ts` files within the pipeline workspace library directory.
5. THE Pipeline_Builder SHALL follow the Next.js App Router pattern with the builder page located within the `(authenticated)` layout group.
6. THE Pipeline_Builder SHALL not make real backend API calls; all data SHALL flow through the Mock_Data_Layer.

### Requirement 13: Context Menu System

**User Story:** As a pipeline engineer, I want context menus on nodes and the canvas so that I can quickly access common actions without navigating through panels.

#### Acceptance Criteria

1. WHEN a user right-clicks on a Canvas_Node, THE React_Flow_Canvas SHALL display a Context_Menu with options: Configure, Duplicate, Delete, Disconnect All, and View Code.
2. WHEN a user selects "Duplicate" from a Canvas_Node Context_Menu, THE Workspace_Store SHALL create a copy of the node with an offset position and a new unique identifier.
3. WHEN a user selects "Delete" from a Canvas_Node Context_Menu, THE Workspace_Store SHALL remove the node and all connections attached to the node.
4. WHEN a user selects "Configure" from a Canvas_Node Context_Menu, THE Node_Inspector SHALL open for the selected node.
5. WHEN a user right-clicks on an empty area of the React_Flow_Canvas, THE React_Flow_Canvas SHALL display a Context_Menu with options: Add Source Node, Add Transform Node, Add Target Node, Paste, Select All, and Reset View.

### Requirement 14: Source and Target Node Drawer

**User Story:** As a pipeline engineer, I want source and target nodes to open drawers showing available connections with mock data so that I can browse and select data sources and destinations.

#### Acceptance Criteria

1. WHEN a user opens the Node_Inspector for a source or source-table Canvas_Node, THE Node_Inspector SHALL display a drawer listing available connection sources from the Mock_Data_Layer.
2. THE source drawer SHALL display connection sources organized by category (table connectors, file connectors, semantic model connectors) as defined in the pipeline builder mock data.
3. WHEN a user selects a connection source in the drawer, THE Node_Inspector SHALL display the database tree browser showing databases, schemas, and tables with row counts from the Mock_Data_Layer.
4. WHEN a user selects a table in the database tree browser, THE Node_Inspector SHALL display column definitions and a sample data preview using Selection_Driven_Mock_Data.
5. WHEN a user opens the Node_Inspector for a target or exposure Canvas_Node, THE Node_Inspector SHALL display a drawer listing available target destinations from the Mock_Data_Layer.

### Requirement 15: Domain Model Browsing and Integration

**User Story:** As a data architect, I want to browse domain models by industry and drop them onto the canvas so that I can incorporate pre-built domain structures into my pipelines.

#### Acceptance Criteria

1. THE Node_Palette SHALL include a Domain Models section that lists available domain models from the domain-models mock generator.
2. THE Node_Palette SHALL allow filtering domain models by industry category (healthcare, insurance, manufacturing, retail, finance, logistics, energy, telecommunications).
3. WHEN a user drags a domain model from the Node_Palette onto the React_Flow_Canvas, THE Pipeline_Builder SHALL create a Domain_Model_Node containing the domain model entities, events, rules, and semantic models.
4. WHEN a user clicks on a Domain_Model_Node, THE Node_Inspector SHALL display the domain model details including entities with source tables, events with trigger logic, rules with conditions, and semantic models.
5. THE Domain_Model_Node SHALL be connectable to other Canvas_Nodes (such as transform or target nodes) via standard edge connections.

### Requirement 16: Virtual Object Builder

**User Story:** As a data architect, I want to visually build virtual objects by defining field mappings and joins so that I can compose complex data views without writing raw SQL.

#### Acceptance Criteria

1. WHEN a user selects a virtual-object Canvas_Node, THE Node_Inspector SHALL display the Virtual_Object_Builder within the Config tab.
2. THE Virtual_Object_Builder SHALL provide a collapsible Fields section where users can add, edit, and remove field mappings, each consisting of an alias, a source table, and a source field.
3. THE Virtual_Object_Builder SHALL provide a collapsible Joins section where users can add, edit, and remove join definitions, each consisting of a join type (LEFT JOIN, INNER JOIN, RIGHT JOIN, FULL JOIN, or CROSS JOIN), from-table, to-table, from-key, and to-key.
4. WHEN a user adds, edits, or removes a field or join in the Virtual_Object_Builder, THE Virtual_Object_Builder SHALL auto-generate and display an updated SQL preview reflecting the current field mappings and join definitions.
5. THE Virtual_Object_Builder SHALL display a collapsible SQL Preview section showing the resolved SQL statement derived from the configured fields and joins.
6. WHEN a user clicks on an existing field mapping row, THE Virtual_Object_Builder SHALL expand an inline editing form allowing the user to modify the alias, source table, and source field.
7. WHEN a user clicks on an existing join row, THE Virtual_Object_Builder SHALL expand an inline editing form allowing the user to modify the join type, from-table, to-table, from-key, and to-key.
8. THE Virtual_Object_Builder SHALL persist all field and join configurations in the Workspace_Store as part of the Canvas_Node config (voFields, voJoins, and voSqlPreview properties).
9. IF a user adds a field with an empty alias or no source field selected, THEN THE Virtual_Object_Builder SHALL disable the add action and leave the field list unchanged.
10. IF a user adds a join with no from-key or no to-key selected, THEN THE Virtual_Object_Builder SHALL disable the add action and leave the join list unchanged.

### Requirement 17: Column Mapping Drawer

**User Story:** As a pipeline engineer, I want a column mapping drawer so that I can map source columns to destination columns, toggle individual mappings, and select a load type before applying changes.

#### Acceptance Criteria

1. WHEN a user opens the column mapping drawer, THE Column_Mapping_Drawer SHALL display a modal overlay listing all source columns with their source types.
2. THE Column_Mapping_Drawer SHALL display a destination column dropdown for each source column, allowing the user to select from available destination columns with their destination types.
3. THE Column_Mapping_Drawer SHALL allow the user to toggle individual column mappings on or off by selecting or clearing the destination column for each source column.
4. THE Column_Mapping_Drawer SHALL display a stats bar showing the count of mapped columns and the count of unmapped columns.
5. THE Column_Mapping_Drawer SHALL provide a load type selector with options: append, overwrite, and incremental.
6. WHEN a user clicks "Apply Mapping", THE Column_Mapping_Drawer SHALL persist the column mapping state and load type selection to the Workspace_Store and close the drawer.
7. WHEN a user clicks "Cancel" or closes the drawer without applying, THE Column_Mapping_Drawer SHALL discard all draft changes and revert to the previously applied mapping state.
8. THE Column_Mapping_Drawer SHALL prevent the same destination column from being mapped to multiple source columns simultaneously.
9. THE Column_Mapping_Drawer SHALL display a directional arrow indicator between source and destination columns, showing a forward arrow for mapped columns and a neutral indicator for unmapped columns.

### Requirement 18: Dry Run Preview Drawer

**User Story:** As a pipeline engineer, I want to dry-run my pipeline and see a detailed execution preview so that I can verify task progression and identify issues before committing to a full run.

#### Acceptance Criteria

1. WHEN a user clicks the "Dry Run" button, THE Pipeline_Runner SHALL open a runner panel in dry-run mode displaying a "Dry Run" mode indicator.
2. THE Pipeline_Runner SHALL display execution phases progressing through: initialization, configuration, preparing, setting-up, starting, running, and completed.
3. THE Pipeline_Runner SHALL display individual task statuses using the following status values: pending, running, success, failed, and skipped.
4. THE Pipeline_Runner SHALL display the duration for each completed task.
5. THE Pipeline_Runner SHALL display an elapsed time counter that updates while execution is in progress.
6. THE Pipeline_Runner SHALL provide a collapsible panel with an adjustable height controlled by a drag-to-resize handle.
7. WHEN a user clicks the stop button during a dry-run execution, THE Pipeline_Runner SHALL terminate the execution, mark running tasks as failed, and mark pending tasks as skipped.
8. THE Pipeline_Runner SHALL auto-select and highlight the currently running task in the task status sidebar, and upon completion, highlight the last completed or failed task.
9. THE Pipeline_Runner SHALL provide a progress bar indicating the percentage of completed tasks relative to total tasks.
10. THE Pipeline_Runner SHALL support keyboard-accessible resize of the runner panel height via arrow key interactions on the drag handle.

### Requirement 19: Full Run Execution Drawer

**User Story:** As a pipeline engineer, I want to execute a full pipeline run and monitor real-time progress so that I can track task completion, view logs, and diagnose failures.

#### Acceptance Criteria

1. WHEN a user clicks the "Run" button, THE Pipeline_Runner SHALL open a runner panel in full-run mode displaying a "Full Run" mode indicator.
2. THE Pipeline_Runner SHALL display the same execution phase progression and task status tracking as the dry-run mode (initialization through completed or failed).
3. THE Pipeline_Runner SHALL display individual task statuses (pending, running, success, failed, skipped) with task durations for completed tasks.
4. WHEN execution completes successfully, THE Pipeline_Runner SHALL display a completed status with a completion indicator and the total elapsed time.
5. IF a task fails during execution, THEN THE Pipeline_Runner SHALL display the failed status for the task and set the overall execution phase to failed.
6. THE Pipeline_Runner SHALL provide a Live Logs tab displaying timestamped log lines with tag-based color coding (INFO, SUCC, WARN, ERR, DBT) for each task.
7. THE Pipeline_Runner SHALL provide a log filter input allowing users to filter displayed log lines by message content or tag.
8. THE Pipeline_Runner SHALL provide a Metrics tab displaying execution statistics including rows extracted, rows transformed, rows loaded, and per-step duration breakdown.
9. WHEN a user clicks the stop button during a full-run execution, THE Pipeline_Runner SHALL terminate the execution and update task statuses accordingly.
10. THE Pipeline_Runner SHALL display the execution identifier and provide controls for close, collapse, expand, pause, stop, and re-run actions in the runner panel header.

