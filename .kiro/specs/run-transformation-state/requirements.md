# Requirements Document

## Introduction

This feature adds State Variables and State Tables to the Run Transformation node configuration. State Variables are key-value pairs and State Tables are structured table data (columns and rows) that are stored in the run-transformation node config, managed via the frontend config panel, and passed into the connected transformation pipeline at execution time. This enables orchestration pipelines to inject dynamic context into nested transformation pipeline runs without modifying the transformation pipeline itself.

## Glossary

- **Run_Transformation_Node**: A pipeline canvas node of type "run-transformation" that references and executes a transformation pipeline within an orchestration flow.
- **RunTransformationConfig_Component**: The React component at `frontend/components/pipeline-workspace/run-transformation-config.tsx` that renders the configuration panel for Run_Transformation_Node instances.
- **State_Variable**: A named key-value pair stored in the Run_Transformation_Node config, consisting of a string name and a string value.
- **State_Table**: A structured table stored in the Run_Transformation_Node config, consisting of a columns array (column definitions) and a rows array (row data objects).
- **Node_Config**: The configuration object stored on a pipeline node, persisted as part of the pipeline draft JSON structure.
- **RunTransformationExecutor**: The backend Python class responsible for executing run-transformation nodes by triggering nested pipeline execution.
- **NestedPipelineService**: The internal adapter class that triggers nested pipeline execution within the execution orchestrator.
- **Execution_Context**: The runtime data passed to a transformation pipeline during execution, including state variables and state tables from the calling Run_Transformation_Node.
- **Node_Config_Schema**: The Alembic-managed database schema definition that declares valid fields for a node type's configuration.

## Requirements

### Requirement 1: State Variables Storage in Node Config

**User Story:** As a pipeline developer, I want to define key-value state variables on a Run Transformation node, so that I can pass dynamic parameters into the connected transformation pipeline at execution time.

#### Acceptance Criteria

1. THE Run_Transformation_Node SHALL store State_Variables as an array of objects within the `stateVariables` field of the Node_Config.
2. WHEN a Run_Transformation_Node is created without explicit state variables, THE Run_Transformation_Node SHALL initialize `stateVariables` as an empty array.
3. THE Run_Transformation_Node SHALL store each State_Variable as an object containing a `name` field of type string and a `value` field of type string.
4. WHEN a State_Variable name is empty, THE RunTransformationConfig_Component SHALL display a validation error and prevent saving.
5. WHEN a State_Variable name contains duplicate entries within the same node, THE RunTransformationConfig_Component SHALL display a validation error indicating the duplicate name.

### Requirement 2: State Tables Storage in Node Config

**User Story:** As a pipeline developer, I want to define structured table data on a Run Transformation node, so that I can pass tabular context into the connected transformation pipeline at execution time.

#### Acceptance Criteria

1. THE Run_Transformation_Node SHALL store State_Tables as an array of objects within the `stateTables` field of the Node_Config.
2. WHEN a Run_Transformation_Node is created without explicit state tables, THE Run_Transformation_Node SHALL initialize `stateTables` as an empty array.
3. THE Run_Transformation_Node SHALL store each State_Table as an object containing a `columns` array of column definition objects and a `rows` array of row data objects.
4. WHEN a State_Table has zero columns defined, THE RunTransformationConfig_Component SHALL display a validation error and prevent saving.
5. THE Run_Transformation_Node SHALL allow multiple State_Tables within a single node configuration.

### Requirement 3: Frontend State Variables UI

**User Story:** As a pipeline developer, I want a UI section in the Run Transformation config panel to add, edit, and remove state variables, so that I can manage execution parameters visually.

#### Acceptance Criteria

1. THE RunTransformationConfig_Component SHALL render a "State Variables" section below the pipeline selector.
2. THE RunTransformationConfig_Component SHALL render each State_Variable as an editable row with a name input field and a value input field.
3. WHEN the user clicks an "Add Variable" button, THE RunTransformationConfig_Component SHALL append a new empty State_Variable row to the list.
4. WHEN the user clicks a remove button on a State_Variable row, THE RunTransformationConfig_Component SHALL remove that State_Variable from the local state and update the Node_Config.
5. WHEN the user edits a State_Variable name or value field, THE RunTransformationConfig_Component SHALL update the Node_Config with the modified stateVariables array.
6. WHEN the RunTransformationConfig_Component loads with an existing Node_Config, THE RunTransformationConfig_Component SHALL populate the State_Variable rows from the `stateVariables` field.

### Requirement 4: Frontend State Tables UI

**User Story:** As a pipeline developer, I want a UI section in the Run Transformation config panel to define and manage state tables with columns and rows, so that I can pass structured tabular data to the transformation pipeline.

#### Acceptance Criteria

1. THE RunTransformationConfig_Component SHALL render a "State Tables" section below the State Variables section.
2. THE RunTransformationConfig_Component SHALL render each State_Table with a columns list and a rows data grid.
3. WHEN the user clicks an "Add Table" button, THE RunTransformationConfig_Component SHALL append a new empty State_Table to the list.
4. WHEN the user adds a column to a State_Table, THE RunTransformationConfig_Component SHALL append a new column definition to that table's columns array.
5. WHEN the user removes a column from a State_Table, THE RunTransformationConfig_Component SHALL remove that column definition and the corresponding data from all rows.
6. WHEN the user adds a row to a State_Table, THE RunTransformationConfig_Component SHALL append a new empty row object to that table's rows array.
7. WHEN the user removes a row from a State_Table, THE RunTransformationConfig_Component SHALL remove that row from the table's rows array.
8. WHEN the user edits a cell value in the rows grid, THE RunTransformationConfig_Component SHALL update the corresponding row data in the Node_Config.

### Requirement 5: Database Migration for Node Config Schema

**User Story:** As a system administrator, I want the database schema to formally declare the stateVariables and stateTables fields for run-transformation nodes, so that the configuration is validated and documented at the schema level.

#### Acceptance Criteria

1. THE Node_Config_Schema SHALL include a `stateVariables` field definition for the "run-transformation" node type.
2. THE Node_Config_Schema SHALL include a `stateTables` field definition for the "run-transformation" node type.
3. THE Node_Config_Schema SHALL define `stateVariables` with field type "key-value-list".
4. THE Node_Config_Schema SHALL define `stateTables` with field type "state-table".
5. WHEN the Alembic migration 0015 is applied, THE Node_Config_Schema SHALL add both fields without affecting existing run-transformation node configurations.

### Requirement 6: Backend Executor Reads State from Config

**User Story:** As a pipeline execution engine, I want the RunTransformationExecutor to read stateVariables and stateTables from the node config, so that state data is available for forwarding to the nested pipeline.

#### Acceptance Criteria

1. WHEN the RunTransformationExecutor executes a Run_Transformation_Node, THE RunTransformationExecutor SHALL read the `stateVariables` field from the Node_Config.
2. WHEN the RunTransformationExecutor executes a Run_Transformation_Node, THE RunTransformationExecutor SHALL read the `stateTables` field from the Node_Config.
3. IF the `stateVariables` field is missing or null in the Node_Config, THEN THE RunTransformationExecutor SHALL default to an empty array.
4. IF the `stateTables` field is missing or null in the Node_Config, THEN THE RunTransformationExecutor SHALL default to an empty array.
5. WHEN dry_run is True, THE RunTransformationExecutor SHALL include `stateVariables` and `stateTables` in the validation result without triggering execution.

### Requirement 7: Nested Pipeline Execution Receives State

**User Story:** As a pipeline execution engine, I want the nested pipeline service to accept and forward state variables and state tables to the transformation pipeline execution context, so that the transformation nodes can access the injected state data.

#### Acceptance Criteria

1. WHEN the NestedPipelineService executes a transformation pipeline, THE NestedPipelineService SHALL accept `state_variables` and `state_tables` parameters.
2. WHEN the NestedPipelineService executes a transformation pipeline, THE NestedPipelineService SHALL forward `state_variables` to the Execution_Context of the nested pipeline run.
3. WHEN the NestedPipelineService executes a transformation pipeline, THE NestedPipelineService SHALL forward `state_tables` to the Execution_Context of the nested pipeline run.
4. IF `state_variables` is an empty array, THEN THE NestedPipelineService SHALL pass an empty array to the Execution_Context without error.
5. IF `state_tables` is an empty array, THEN THE NestedPipelineService SHALL pass an empty array to the Execution_Context without error.
6. THE RunTransformationExecutor SHALL pass the extracted `stateVariables` and `stateTables` from the Node_Config to the NestedPipelineService when triggering execution.
