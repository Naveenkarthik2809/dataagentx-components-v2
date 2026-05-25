# Requirements Document

## Introduction

This feature introduces two new pipeline node types — "Table Input" and "Multi Table Input" — that serve as data source nodes within transformation pipelines. These nodes allow users to load data from runtime tables into the pipeline execution graph. The Table Input node generates a SELECT statement for a single table with specified columns, while the Multi Table Input node generates a UNION ALL across pattern-matched tables. Both nodes are seeded via Alembic migration into the `node_type_definitions` and `node_config_schemas` tables, following the established pattern from the Mapping node migration. SQL generation occurs at execution time on the backend, not via the frontend template engine. Database and schema values default to the workspace runtime configuration (SNOWFLAKE_DATABASE, SNOWFLAKE_SCHEMA environment variables).

## Glossary

- **Table_Input_Node**: A pipeline node of type "table-input" that generates a SELECT statement to load columns from a single runtime table.
- **Multi_Table_Input_Node**: A pipeline node of type "multi-table-input" that generates a UNION ALL query across multiple tables matching a name pattern.
- **Node_Type_Definition**: A row in the `node_type_definitions` table that registers a node type with its metadata, category, default config, and supported pipeline types.
- **Node_Config_Schema**: A row in the `node_config_schemas` table that defines the configuration fields rendered by the frontend for a given node type.
- **Environment_Default**: A configuration value sourced from the workspace runtime config (SNOWFLAKE_DATABASE for database, SNOWFLAKE_SCHEMA for schema).
- **Pipeline_Workspace**: The visual canvas-based editor where users build orchestration and transformation pipelines by placing and connecting nodes.
- **Execution_Backend**: The Python/FastAPI backend service responsible for generating and executing SQL at pipeline runtime.
- **Alembic_Migration**: A versioned database migration script that seeds or modifies schema and data in the PostgreSQL database.
- **Pattern_Match**: A SQL LIKE or ILIKE expression used by the Multi_Table_Input_Node to identify tables whose names match a user-specified pattern.
- **Preview_SQL**: A toggle configuration option that, when enabled, displays the generated SQL to the user without executing the query.
- **Execute_API**: The backend REST endpoint (POST /pipelines/{id}/execute) responsible for orchestrating pipeline execution with dryrun and full-run modes.
- **Orchestration_Pipeline**: A pipeline of type "orchestration" that sequences node types including Create Table, Connector, Mapping, Run Transformation, and Load nodes.
- **Transformation_Pipeline**: A pipeline of type "transformation" composed of Table Input, Custom SQL, Python Script, Transformation, Create Table, and Mapping nodes.
- **Run_Transformation_Node**: A pipeline node that triggers execution of a connected transformation pipeline from within an orchestration pipeline.
- **Topological_Order**: The execution sequence derived from node connections where each node executes only after all upstream nodes have completed.

## Requirements

### Requirement 1: Table Input Node Type Registration

**User Story:** As a pipeline builder, I want a "Table Input" node available in the pipeline node sidebar, so that I can load data from a single runtime table into my transformation pipeline.

#### Acceptance Criteria

1. THE Alembic_Migration SHALL insert a row into `node_type_definitions` with node_type "table-input", base_type "source", label "Table Input", and category "input".
2. THE Node_Type_Definition for "table-input" SHALL include supported_pipeline_types containing "transformation".
3. THE Node_Type_Definition for "table-input" SHALL set is_active to true and assign a sort_order value.
4. WHEN the Pipeline_Workspace loads available node types from the backend, THE Pipeline_Workspace SHALL display the Table_Input_Node in the node sidebar under the appropriate category.

### Requirement 2: Table Input Node Configuration Schema

**User Story:** As a pipeline builder, I want to configure the Table Input node with database, schema, table, and column selections, so that I can specify exactly which data to load.

#### Acceptance Criteria

1. THE Alembic_Migration SHALL insert a row into `node_config_schemas` for node_type "table-input" with fields for preview_sql, database, schema, table, and columns.
2. THE Node_Config_Schema for "table-input" SHALL define a "preview_sql" field of type "toggle" with a default value of false.
3. THE Node_Config_Schema for "table-input" SHALL define a "database" field of type "text" with a default label of "Database" and a placeholder indicating "Environment Default".
4. THE Node_Config_Schema for "table-input" SHALL define a "schema" field of type "text" with a default label of "Schema" and a placeholder indicating "Environment Default".
5. THE Node_Config_Schema for "table-input" SHALL define a "table" field of type "select" with label "Target Table" and validation requiring a value.
6. THE Node_Config_Schema for "table-input" SHALL define a "columns" field of type "text" with label "Column Names" and a description indicating comma-separated column names.

### Requirement 3: Multi Table Input Node Type Registration

**User Story:** As a pipeline builder, I want a "Multi Table Input" node available in the pipeline node sidebar, so that I can load and union data from multiple pattern-matched runtime tables.

#### Acceptance Criteria

1. THE Alembic_Migration SHALL insert a row into `node_type_definitions` with node_type "multi-table-input", base_type "source", label "Multi Table Input", and category "input".
2. THE Node_Type_Definition for "multi-table-input" SHALL include supported_pipeline_types containing "transformation".
3. THE Node_Type_Definition for "multi-table-input" SHALL set is_active to true and assign a sort_order value.
4. WHEN the Pipeline_Workspace loads available node types from the backend, THE Pipeline_Workspace SHALL display the Multi_Table_Input_Node in the node sidebar under the appropriate category.

### Requirement 4: Multi Table Input Node Configuration Schema

**User Story:** As a pipeline builder, I want to configure the Multi Table Input node with pattern matching, type casting, and source table options, so that I can union data from multiple tables matching a naming convention.

#### Acceptance Criteria

1. THE Alembic_Migration SHALL insert a row into `node_config_schemas` for node_type "multi-table-input" with fields for preview_sql, database, schema, pattern_type, pattern, cast_types, add_source_table, and columns.
2. THE Node_Config_Schema for "multi-table-input" SHALL define a "preview_sql" field of type "toggle" with a default value of false.
3. THE Node_Config_Schema for "multi-table-input" SHALL define a "database" field of type "text" with a placeholder indicating "Environment Default".
4. THE Node_Config_Schema for "multi-table-input" SHALL define a "schema" field of type "text" with a placeholder indicating "Environment Default".
5. THE Node_Config_Schema for "multi-table-input" SHALL define a "pattern_type" field of type "select" with a default value of "like" and options including "like".
6. THE Node_Config_Schema for "multi-table-input" SHALL define a "pattern" field of type "text" with label "Pattern" for specifying the table name matching expression.
7. THE Node_Config_Schema for "multi-table-input" SHALL define a "cast_types" field of type "toggle" with label "Cast Types" and a default value of false.
8. THE Node_Config_Schema for "multi-table-input" SHALL define an "add_source_table" field of type "toggle" with label "Add Source Table" and a default value of false.
9. THE Node_Config_Schema for "multi-table-input" SHALL define a "columns" field of type "text" with label "Columns" and a description indicating comma-separated column names.

### Requirement 5: Table Input SQL Generation at Execution Time

**User Story:** As a pipeline developer, I want the backend to generate a SELECT statement from the Table Input node configuration at execution time, so that the correct SQL runs against the resolved runtime environment.

#### Acceptance Criteria

1. WHEN the Execution_Backend executes a pipeline containing a Table_Input_Node, THE Execution_Backend SHALL generate a SELECT statement using the configured columns and table name.
2. WHEN the Table_Input_Node configuration specifies columns as a comma-separated string, THE Execution_Backend SHALL include those columns in the SELECT clause.
3. WHEN the Table_Input_Node configuration leaves the columns field empty, THE Execution_Backend SHALL generate a SELECT * statement.
4. WHEN the Table_Input_Node configuration leaves the database field empty, THE Execution_Backend SHALL resolve the database from the workspace runtime config (SNOWFLAKE_DATABASE).
5. WHEN the Table_Input_Node configuration leaves the schema field empty, THE Execution_Backend SHALL resolve the schema from the workspace runtime config (SNOWFLAKE_SCHEMA).
6. THE Execution_Backend SHALL construct the fully qualified table reference as `database.schema.table` in the generated SQL.

### Requirement 6: Multi Table Input SQL Generation at Execution Time

**User Story:** As a pipeline developer, I want the backend to generate a UNION ALL query from the Multi Table Input node configuration at execution time, so that data from all pattern-matched tables is combined.

#### Acceptance Criteria

1. WHEN the Execution_Backend executes a pipeline containing a Multi_Table_Input_Node, THE Execution_Backend SHALL query the runtime INFORMATION_SCHEMA to discover tables matching the configured pattern.
2. WHEN the Multi_Table_Input_Node pattern_type is "like", THE Execution_Backend SHALL use a SQL LIKE clause to match table names against the configured pattern text.
3. THE Execution_Backend SHALL generate a SELECT statement for each matched table and combine them using UNION ALL.
4. WHEN the "cast_types" option is enabled, THE Execution_Backend SHALL cast all selected columns to VARCHAR in the generated SELECT statements.
5. WHEN the "add_source_table" option is enabled, THE Execution_Backend SHALL include a literal column containing the source table name in each SELECT statement.
6. WHEN the Multi_Table_Input_Node configuration leaves the database field empty, THE Execution_Backend SHALL resolve the database from the workspace runtime config (SNOWFLAKE_DATABASE).
7. WHEN the Multi_Table_Input_Node configuration leaves the schema field empty, THE Execution_Backend SHALL resolve the schema from the workspace runtime config (SNOWFLAKE_SCHEMA).
8. IF no tables match the configured pattern, THEN THE Execution_Backend SHALL return an error indicating no tables matched the pattern.

### Requirement 7: Preview SQL Mode

**User Story:** As a pipeline builder, I want to preview the generated SQL without executing it, so that I can verify the query logic before running the pipeline.

#### Acceptance Criteria

1. WHEN the preview_sql toggle is enabled on a Table_Input_Node and the pipeline executes with dry_run mode, THE Execution_Backend SHALL return the generated SELECT statement without executing the query against the runtime.
2. WHEN the preview_sql toggle is enabled on a Multi_Table_Input_Node and the pipeline executes with dry_run mode, THE Execution_Backend SHALL return the generated UNION ALL statement without executing the query against the runtime.
3. THE Execution_Backend SHALL include the generated SQL text in the execution response for nodes with preview_sql enabled during dry_run execution.

### Requirement 8: Alembic Migration Structure

**User Story:** As a developer, I want the Table Input and Multi Table Input node types seeded via a single Alembic migration following the established pattern, so that the deployment is consistent and reversible.

#### Acceptance Criteria

1. THE Alembic_Migration SHALL follow the pattern established in `0011_add_mapping_node_type.py` using `op.bulk_insert` for both `node_type_definitions` and `node_config_schemas` tables.
2. THE Alembic_Migration SHALL include a `downgrade()` function that removes both node types from `node_config_schemas` and `node_type_definitions`.
3. THE Alembic_Migration SHALL insert both "table-input" and "multi-table-input" node types within a single migration file.
4. THE Alembic_Migration SHALL set the revision chain correctly by referencing the latest existing migration as its `down_revision`.

### Requirement 9: Frontend Configuration Rendering

**User Story:** As a pipeline builder, I want the frontend to render the Table Input and Multi Table Input configuration panels based on the backend-defined schemas, so that I can configure these nodes through the UI.

#### Acceptance Criteria

1. WHEN a user opens the configuration panel for a Table_Input_Node, THE Pipeline_Workspace SHALL render form fields based on the Node_Config_Schema retrieved from the backend.
2. WHEN a user opens the configuration panel for a Multi_Table_Input_Node, THE Pipeline_Workspace SHALL render form fields based on the Node_Config_Schema retrieved from the backend.
3. THE Pipeline_Workspace SHALL display "Environment Default" as placeholder text for database and schema fields when no value is configured.
4. WHEN a user saves the node configuration, THE Pipeline_Workspace SHALL persist the configuration values to the node's config object in the pipeline draft.

### Requirement 10: Execute API Pipeline Flow Support

**User Story:** As a pipeline developer, I want the execute API (dryrun=false) to support the complete pipeline flows for both orchestration and transformation pipelines including all node types, so that end-to-end data workflows execute correctly.

#### Acceptance Criteria

1. WHEN the Execute_API receives a request with dryrun=false for an Orchestration_Pipeline, THE Execute_API SHALL process nodes in Topological_Order based on their connections following the flow: PipelineStart → Create Table → Connector → Mapping → Run_Transformation_Node.
2. WHEN the Execute_API receives a request with dryrun=false for a Transformation_Pipeline, THE Execute_API SHALL process nodes in Topological_Order based on their connections following the flow: Table Input → Custom SQL / Python Script → Transformations → Create Table → Mapping.
3. WHEN the Execute_API processes a node, THE Execute_API SHALL dispatch the node to its corresponding executor based on node_type: table-input, multi-table-input, create-table, mapping, run-transformation, custom-sql, python-script, and transformation.
4. WHEN the Execute_API processes a Mapping node, THE Execute_API SHALL apply the configured column mappings between the source schema and the target schema.
5. WHEN the Execute_API processes a Run_Transformation_Node, THE Execute_API SHALL trigger execution of the connected Transformation_Pipeline referenced by the node configuration.
6. THE Table_Input_Node SHALL serve as the entry point (source node) in Transformation_Pipelines, providing data to downstream transformation nodes.
7. THE Execute_API SHALL support both "orchestration" and "transformation" pipeline_type values and dispatch execution accordingly.
