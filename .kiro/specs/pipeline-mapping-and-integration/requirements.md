# Requirements Document

## Introduction

This feature introduces a standalone Mapping node for 1-to-1 column mapping, integrates pipeline creation with the backend API for full persistence, relocates pipeline variables from project-level to per-node column bindings, and defines the complete orchestration pipeline flow supporting all node types (Create Table, Connector, Mapping, Run Transformation, Load, Custom Script, and Transformation nodes).

## Glossary

- **Pipeline_Workspace**: The visual canvas-based editor where users build orchestration and transformation pipelines by placing and connecting nodes.
- **Mapping_Node**: A standalone pipeline node in the "Join & Parse" category that allows users to define 1-to-1 column mappings between a source schema and a target schema.
- **Source_Schema**: The set of columns representing the input data structure selected by the user within the Mapping_Node configuration panel.
- **Target_Schema**: The set of columns representing the output data structure selected by the user within the Mapping_Node configuration panel.
- **Column_Mapping**: A single association between one Source_Schema column and one Target_Schema column within the Mapping_Node.
- **Pipeline_API**: The backend REST endpoint (POST /pipelines) responsible for persisting pipeline definitions including nodes, connections, and drafts.
- **Pipeline_Project**: A grouping entity that contains multiple pipelines; identified by pipeline_project_id.
- **Run_Transformation_Node**: A pipeline node that triggers execution of a transformation pipeline selected from the same Pipeline_Project.
- **Node_Variable_Binding**: An association between a variable and a specific column on a specific node, replacing the former project-level variable storage.
- **Variable_Panel**: The UI panel for managing variables, relocated from project-level to node-level scope.
- **Orchestration_Pipeline**: A pipeline of type "orchestration" that sequences multiple node types to extract, transform, and load data.
- **Source_Config_Wizard**: The existing multi-step configuration wizard for source connector nodes.

## Requirements

### Requirement 1: Mapping Node Registration

**User Story:** As a pipeline builder, I want a dedicated Mapping node available in the "Join & Parse" category, so that I can explicitly define column mappings as a discrete pipeline step.

#### Acceptance Criteria

1. THE Pipeline_Workspace SHALL include a "Mapping" node type registered in the "Join & Parse" category of the node sidebar.
2. WHEN a user drags the Mapping_Node onto the canvas, THE Pipeline_Workspace SHALL create a node with input and output connection ports.
3. THE Mapping_Node SHALL store its configuration independently of canvas connections between nodes.

### Requirement 2: Mapping Node Configuration

**User Story:** As a pipeline builder, I want to manually select source and target schemas inside the Mapping node's configuration panel, so that I can define precise column-level mappings.

#### Acceptance Criteria

1. WHEN a user opens the Mapping_Node configuration panel, THE Mapping_Node SHALL display a source schema selector and a target schema selector.
2. WHEN a user selects a source schema and a target schema, THE Mapping_Node SHALL display the columns from both schemas side by side.
3. THE Mapping_Node SHALL support only 1-to-1 Column_Mapping (one source column maps to exactly one target column).
4. WHEN a user maps a source column to a target column, THE Mapping_Node SHALL persist the Column_Mapping in the node configuration.
5. IF a user attempts to map a source column that is already mapped, THEN THE Mapping_Node SHALL replace the existing mapping with the new target column.
6. IF a user attempts to map to a target column that is already mapped, THEN THE Mapping_Node SHALL replace the existing mapping for that target column.

### Requirement 3: Remove Column Mapping from Source Config Wizard

**User Story:** As a pipeline builder, I want column mapping removed from the source connector wizard, so that mapping is handled exclusively by the dedicated Mapping node.

#### Acceptance Criteria

1. THE Source_Config_Wizard SHALL NOT include a column mapping step in its configuration flow.
2. WHEN a user completes the Source_Config_Wizard, THE Source_Config_Wizard SHALL persist only connection, table selection, and column selection configuration.

### Requirement 4: Pipeline Creation Backend Persistence

**User Story:** As a pipeline builder, I want both orchestration and transformation pipelines to be fully persisted to the backend, so that pipeline definitions survive across sessions and are available for execution.

#### Acceptance Criteria

1. WHEN a user creates an orchestration pipeline, THE Pipeline_Workspace SHALL send a POST request to the Pipeline_API with pipeline_type set to "orchestration" and the associated pipeline_project_id.
2. WHEN a user creates a transformation pipeline, THE Pipeline_Workspace SHALL send a POST request to the Pipeline_API with pipeline_type set to "transformation" and the associated pipeline_project_id.
3. WHEN the Pipeline_API returns a successful response, THE Pipeline_Workspace SHALL store the backend-assigned pipeline ID in the local state.
4. IF the Pipeline_API returns an error response, THEN THE Pipeline_Workspace SHALL display an error notification to the user and retain the pipeline in an unsaved state.

### Requirement 5: Run Transformation Node Project Scoping

**User Story:** As a pipeline builder, I want the Run Transformation node to list only transformation pipelines from the same project, so that I can select the correct transformation without confusion.

#### Acceptance Criteria

1. WHEN a user opens the Run_Transformation_Node configuration panel, THE Run_Transformation_Node SHALL fetch transformation pipelines filtered by the current pipeline_project_id.
2. THE Run_Transformation_Node dropdown SHALL display only pipelines where pipeline_type equals "transformation" and pipeline_project_id matches the current Pipeline_Project.
3. IF no transformation pipelines exist in the current Pipeline_Project, THEN THE Run_Transformation_Node SHALL display an empty state message indicating no transformation pipelines are available in the project.

### Requirement 6: Node-Level Variable Binding

**User Story:** As a pipeline builder, I want to associate variables with specific columns on specific nodes, so that I can parameterize transformations at a granular level.

#### Acceptance Criteria

1. THE Pipeline_Workspace SHALL store Node_Variable_Bindings as associations of (node_id, column_name, variable_name) within the node configuration.
2. WHEN a user opens a node's configuration panel, THE Variable_Panel SHALL display variables bound to that specific node.
3. WHEN a user adds a variable binding to a node column, THE Variable_Panel SHALL persist the binding in the node's configuration data.
4. WHEN a user removes a variable binding from a node column, THE Variable_Panel SHALL remove the binding from the node's configuration data.
5. THE Pipeline_Workspace SHALL NOT store variables in project.settings.parameters for new variable bindings.

### Requirement 7: Variable Panel Relocation

**User Story:** As a pipeline builder, I want the variable management panel accessible at the node level, so that I can manage variables in context of the node they apply to.

#### Acceptance Criteria

1. WHEN a user selects a node on the canvas, THE Pipeline_Workspace SHALL make the Variable_Panel accessible from the node's configuration sidebar.
2. THE Variable_Panel SHALL display only variables bound to the currently selected node.
3. THE Variable_Panel SHALL allow adding, editing, and removing variable bindings for the selected node's columns.

### Requirement 8: Orchestration Pipeline Node Support

**User Story:** As a pipeline builder, I want the orchestration pipeline to support all required node types, so that I can build complete data workflows.

#### Acceptance Criteria

1. THE Orchestration_Pipeline SHALL support the following node types: Create Table (DDL), Connector (source), Mapping, Run Transformation, Load (destination), Custom Script, and Transformation nodes.
2. WHEN a user adds a Create Table node, THE Orchestration_Pipeline SHALL allow configuration of a Snowflake table definition.
3. WHEN a user adds a Connector node, THE Orchestration_Pipeline SHALL allow configuration of a data source extraction (PostgreSQL and other supported connectors).
4. WHEN a user adds a Custom Script node, THE Orchestration_Pipeline SHALL allow selection of Python or SQL as the script language.
5. WHEN a user connects nodes in sequence, THE Orchestration_Pipeline SHALL validate that the connection is between compatible node types.
