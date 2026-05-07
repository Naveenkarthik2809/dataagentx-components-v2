# Requirements Document

## Introduction

This feature defines `NodeConfigSchema` entries for all pipeline workspace nodes that currently lack dedicated configuration schemas. The pipeline workspace is a visual ETL builder with multiple node categories. Each node can have a `NodeConfigSchema` that defines the fields shown in the config sidebar when a node is selected. Currently 24 schemas are defined, but approximately 64 nodes still use generic/shared schemas or have empty configs. This feature adds meaningful, realistic configuration fields appropriate for each node's purpose in a data pipeline context.

## Glossary

- **Config_Sidebar**: The right-hand panel in the pipeline workspace that displays editable configuration fields when a node is selected on the canvas.
- **NodeConfigSchema**: A TypeScript interface defining the `nodeType`, `label`, and `fields` array that drives the dynamic Config_Sidebar rendering.
- **ConfigField**: A single form field within a NodeConfigSchema, specifying name, type, label, description, default value, options, validation, conditional visibility, and display order.
- **ConfigFieldType**: The set of allowed field types: `"text"`, `"number"`, `"select"`, `"multi-select"`, `"boolean"`, `"textarea"`, `"column-definition-list"`.
- **nodeConfigSchemas_Array**: The exported array in `node-configs-mock.ts` that aggregates all individual schema constants for consumption by the workspace store.
- **Prepare_Category**: A group of 12 transform-type nodes for data preparation (DataCleansing, DataMasking, Deduplicate, Filter, FindDuplicates, GenerateRows, Limit, MultiColumnEdit, MultiColumnRename, OrderBy, RecordID, Reformat).
- **JoinParse_Category**: A group of 6 transform-type nodes for set operations and parsing (Except, Intersect, Union, UnionByName, Regex, TextToColumns).
- **Logic_Category**: A group of 12 logic-type nodes for orchestration flow control (And, End Failure, End Success, File Iterator, Fixed Iterator, Grid Iterator, If, Loop Iterator, Or, Retry, Start, Table Iterator).
- **Action_Category**: A group of 18 custom-type nodes for pipeline actions (Alter Warehouse, Assert External Table, Assert Scalar Variables, Assert Table, Azure Queue Storage Message, Cloud Pub/Sub, CloudWatch Publish, Create File Format, Print Variables, Python Pushdown, Run Orchestration, Run Shared Pipeline, Run Transformation, Send Email, SNS Message, SQS Message, Update Scalar, Webhook Post).
- **Report_Category**: A group of 4 custom-type nodes for reporting outputs (Email, PowerBI Write, Tableau Write, Visualize).
- **Custom_Category**: A group of 10 custom-type nodes for extensible operations (Condition, Directory, DynamicInput, Macro, Pipeline, RestAPI, RunStoredProcedure, Script, SQLStatement, ToDo).
- **Transform_Category**: A group of 2 transform-pipeline-type nodes needing specific fields (Pivot, Unpivot).

## Requirements

### Requirement 1: Prepare Category Schemas

**User Story:** As a pipeline builder, I want each Prepare category node to have a dedicated config schema with fields relevant to its data preparation purpose, so that I can configure each node's behavior through the Config_Sidebar.

#### Acceptance Criteria

1. WHEN a DataCleansing node is selected, THE Config_Sidebar SHALL display fields for target columns, cleansing operations (trim, lowercase, uppercase, remove special characters, normalize whitespace), null handling strategy, and an option to apply to all string columns.
2. WHEN a DataMasking node is selected, THE Config_Sidebar SHALL display fields for target columns, masking strategy (full mask, partial mask, hash, tokenize, redact), mask character, and preserve format toggle.
3. WHEN a Deduplicate node is selected, THE Config_Sidebar SHALL display fields for deduplication key columns, keep strategy (first, last, min, max), order-by column, and case-sensitive comparison toggle.
4. WHEN a Filter node (Prepare category) is selected, THE Config_Sidebar SHALL display fields for filter column, comparison operator, filter value, and a boolean for case-insensitive matching.
5. WHEN a FindDuplicates node is selected, THE Config_Sidebar SHALL display fields for comparison columns, similarity threshold (number), match mode (exact, fuzzy), and output mode (flag, separate, both).
6. WHEN a GenerateRows node is selected, THE Config_Sidebar SHALL display fields for row count, generation mode (sequence, random, template), start value, increment, and a seed value for reproducibility.
7. WHEN a Limit node is selected, THE Config_Sidebar SHALL display fields for maximum row count, offset, and a percentage-based limit toggle with a percentage field.
8. WHEN a MultiColumnEdit node is selected, THE Config_Sidebar SHALL display fields for target columns (multi-select), edit operation (set value, replace, trim, pad, format), and the operation value.
9. WHEN a MultiColumnRename node is selected, THE Config_Sidebar SHALL display fields for rename mode (prefix, suffix, find-replace, regex, case-change), find pattern, replace pattern, and a preview toggle.
10. WHEN an OrderBy node is selected, THE Config_Sidebar SHALL display fields for sort column, sort direction (ascending, descending), null position (first, last), and a secondary sort column.
11. WHEN a RecordID node is selected, THE Config_Sidebar SHALL display fields for output column name, ID format (sequential, UUID, hash), start value for sequential IDs, and a reset-on-group toggle with group column.
12. WHEN a Reformat node is selected, THE Config_Sidebar SHALL display fields for target column, format expression (textarea), output column name, and output data type.

### Requirement 2: Join/Parse Category Schemas

**User Story:** As a pipeline builder, I want each Join/Parse category node to have a dedicated config schema with fields relevant to its set operation or parsing purpose, so that I can configure each node's behavior through the Config_Sidebar.

#### Acceptance Criteria

1. WHEN an Except node is selected, THE Config_Sidebar SHALL display fields for match mode (all columns, specific columns), comparison columns (multi-select), and a distinct-only toggle.
2. WHEN an Intersect node is selected, THE Config_Sidebar SHALL display fields for match mode (all columns, specific columns), comparison columns (multi-select), and a distinct-only toggle.
3. WHEN a Union node is selected, THE Config_Sidebar SHALL display fields for union mode (all, distinct), column alignment strategy (by position, by name), and a fill-missing-with-null toggle.
4. WHEN a UnionByName node is selected, THE Config_Sidebar SHALL display fields for case-sensitive column matching toggle, missing column handling (error, fill null, skip), and a strict type matching toggle.
5. WHEN a Regex node is selected, THE Config_Sidebar SHALL display fields for source column, regex pattern (textarea), capture group names, output mode (replace, extract, split), and a global match toggle.
6. WHEN a TextToColumns node is selected, THE Config_Sidebar SHALL display fields for source column, delimiter, number of output columns, output column prefix, and a trim-results toggle.

### Requirement 3: Logic Category Schemas

**User Story:** As a pipeline builder, I want each Logic category node to have a dedicated config schema with fields relevant to its orchestration flow control purpose, so that I can configure each node's behavior through the Config_Sidebar.

#### Acceptance Criteria

1. WHEN an And node is selected, THE Config_Sidebar SHALL display fields for a description and a timeout (number, seconds) for waiting on all inputs.
2. WHEN an End Failure node is selected, THE Config_Sidebar SHALL display fields for failure message (textarea) and an error code.
3. WHEN an End Success node is selected, THE Config_Sidebar SHALL display fields for success message and a boolean to send notification on completion.
4. WHEN a File Iterator node is selected, THE Config_Sidebar SHALL display fields for file path pattern, storage location (select: local, S3, GCS, Azure Blob, SFTP), file type filter, recursive toggle, and a variable name for the current file.
5. WHEN a Fixed Iterator node is selected, THE Config_Sidebar SHALL display fields for values list (textarea, one per line), variable name, and a trim-values toggle.
6. WHEN a Grid Iterator node is selected, THE Config_Sidebar SHALL display fields for start value (number), end value (number), step (number), and variable name.
7. WHEN an If node is selected, THE Config_Sidebar SHALL display fields for condition expression (textarea), condition type (SQL expression, variable comparison, row count check), and a description.
8. WHEN a Loop Iterator node is selected, THE Config_Sidebar SHALL display fields for variable name, start value (number), end value (number), step (number), and a break condition expression.
9. WHEN an Or node is selected, THE Config_Sidebar SHALL display fields for a description and a timeout (number, seconds) for waiting on any input.
10. WHEN a Retry node is selected, THE Config_Sidebar SHALL display fields for maximum attempts (number), delay between retries (number, seconds), backoff strategy (fixed, exponential, linear), and a condition expression for retry eligibility.
11. WHEN a Start node is selected, THE Config_Sidebar SHALL display fields for pipeline description (textarea) and a schedule expression (cron format, text).
12. WHEN a Table Iterator node is selected, THE Config_Sidebar SHALL display fields for source table or query (textarea), variable name for current row, batch size (number), and a filter condition.

### Requirement 4: Action Category Schemas

**User Story:** As a pipeline builder, I want each Action category node to have a dedicated config schema with fields relevant to its pipeline action purpose, so that I can configure each node's behavior through the Config_Sidebar.

#### Acceptance Criteria

1. WHEN an Alter Warehouse node is selected, THE Config_Sidebar SHALL display fields for warehouse name, operation (resize, suspend, resume, set properties), and warehouse size (select, visible when operation is resize).
2. WHEN an Assert External Table node is selected, THE Config_Sidebar SHALL display fields for database, schema, table name, and expected column count (number).
3. WHEN an Assert Scalar Variables node is selected, THE Config_Sidebar SHALL display fields for variable name, expected value, comparison operator (equals, not equals, greater than, less than, contains), and a fail message.
4. WHEN an Assert Table node is selected, THE Config_Sidebar SHALL display fields for database, schema, table name, assertion type (exists, row count, column exists), and expected value.
5. WHEN an Azure Queue Storage Message node is selected, THE Config_Sidebar SHALL display fields for queue name, message body (textarea), time-to-live (number, seconds), and visibility timeout (number, seconds).
6. WHEN a Cloud Pub/Sub node is selected, THE Config_Sidebar SHALL display fields for project ID, topic name, message body (textarea), and attributes (textarea, JSON format).
7. WHEN a CloudWatch Publish node is selected, THE Config_Sidebar SHALL display fields for namespace, metric name, metric value (number), dimensions (textarea), and unit (select).
8. WHEN a Create File Format node is selected, THE Config_Sidebar SHALL display fields for format name, format type (select: CSV, JSON, Parquet, Avro, ORC, XML), compression (select), field delimiter (visible for CSV), and record delimiter (visible for CSV).
9. WHEN a Print Variables node is selected, THE Config_Sidebar SHALL display fields for variable names (textarea, one per line) and output format (select: plain, JSON, table).
10. WHEN a Python Pushdown node is selected, THE Config_Sidebar SHALL display fields for script code (textarea), Python version (select: 3.8, 3.9, 3.10, 3.11), packages (textarea, one per line), and timeout (number, seconds).
11. WHEN a Run Orchestration node is selected, THE Config_Sidebar SHALL display fields for pipeline name (select), wait for completion toggle, and timeout (number, seconds).
12. WHEN a Run Shared Pipeline node is selected, THE Config_Sidebar SHALL display fields for shared pipeline name (select), parameters (textarea, JSON), and wait for completion toggle.
13. WHEN a Run Transformation node (Action category) is selected, THE Config_Sidebar SHALL display fields for transformation pipeline (select) and wait for completion toggle.
14. WHEN a Send Email node is selected, THE Config_Sidebar SHALL display fields for recipients (textarea), subject, body (textarea), attachment toggle, and trigger condition (select: always, on success, on failure).
15. WHEN an SNS Message node is selected, THE Config_Sidebar SHALL display fields for topic ARN, subject, message body (textarea), and message attributes (textarea, JSON).
16. WHEN an SQS Message node is selected, THE Config_Sidebar SHALL display fields for queue URL, message body (textarea), delay seconds (number), and message group ID (for FIFO queues).
17. WHEN an Update Scalar node is selected, THE Config_Sidebar SHALL display fields for variable name, new value expression (textarea), and value type (select: string, number, boolean, expression).
18. WHEN a Webhook Post node is selected, THE Config_Sidebar SHALL display fields for URL, HTTP method (select: POST, PUT, PATCH), headers (textarea, JSON), body (textarea), and timeout (number, seconds).

### Requirement 5: Report Category Schemas

**User Story:** As a pipeline builder, I want each Report category node to have a dedicated config schema with fields relevant to its reporting output purpose, so that I can configure each node's behavior through the Config_Sidebar.

#### Acceptance Criteria

1. WHEN an Email (Report) node is selected, THE Config_Sidebar SHALL display fields for recipients (textarea), subject, body template (textarea), format (select: HTML, plain text), and include data attachment toggle.
2. WHEN a PowerBI Write node is selected, THE Config_Sidebar SHALL display fields for workspace name, dataset name, table name, write mode (select: append, overwrite), and authentication method (select).
3. WHEN a Tableau Write node is selected, THE Config_Sidebar SHALL display fields for server URL, project name, datasource name, write mode (select: append, overwrite, replace), and authentication method (select).
4. WHEN a Visualize node is selected, THE Config_Sidebar SHALL display fields for chart type (select: bar, line, pie, scatter, table, heatmap), title, X-axis column, Y-axis column, and group-by column.

### Requirement 6: Custom Category Schemas

**User Story:** As a pipeline builder, I want each Custom category node to have a dedicated config schema with fields relevant to its extensible operation purpose, so that I can configure each node's behavior through the Config_Sidebar.

#### Acceptance Criteria

1. WHEN a Condition node is selected, THE Config_Sidebar SHALL display fields for condition expression (textarea), condition type (select: SQL, variable, row count), true branch label, and false branch label.
2. WHEN a Directory node is selected, THE Config_Sidebar SHALL display fields for directory path, storage type (select: local, S3, GCS, Azure Blob, SFTP), file pattern (glob), recursive toggle, and action (select: list, read, watch).
3. WHEN a DynamicInput node is selected, THE Config_Sidebar SHALL display fields for input source type (select: table, query, variable), source expression (textarea), and a refresh interval (number, seconds).
4. WHEN a Macro node is selected, THE Config_Sidebar SHALL display fields for macro name, parameters (textarea, JSON), and a description.
5. WHEN a Pipeline node is selected, THE Config_Sidebar SHALL display fields for sub-pipeline name (select), execution mode (select: synchronous, asynchronous), parameters (textarea, JSON), and wait for completion toggle.
6. WHEN a RestAPI node is selected, THE Config_Sidebar SHALL display fields for URL, HTTP method (select: GET, POST, PUT, PATCH, DELETE), headers (textarea, JSON), body (textarea), authentication type (select: none, basic, bearer, OAuth2), and timeout (number, seconds).
7. WHEN a RunStoredProcedure node is selected, THE Config_Sidebar SHALL display fields for database, schema, procedure name, parameters (textarea), and a timeout (number, seconds).
8. WHEN a Script node is selected, THE Config_Sidebar SHALL display fields for language (select: Python, Bash, PowerShell), script code (textarea), timeout (number, seconds), and environment variables (textarea).
9. WHEN a SQLStatement node is selected, THE Config_Sidebar SHALL display fields for database (select), schema (select), SQL code (textarea), and execution mode (select: sequential, parallel).
10. WHEN a ToDo node is selected, THE Config_Sidebar SHALL display fields for task description (textarea), assignee, priority (select: low, medium, high, critical), and status (select: pending, in progress, done).

### Requirement 7: Transform Category Schemas (Pivot and Unpivot)

**User Story:** As a pipeline builder, I want the Pivot and Unpivot nodes to have dedicated config schemas with fields specific to pivoting and unpivoting operations, so that I can configure each node's behavior through the Config_Sidebar.

#### Acceptance Criteria

1. WHEN a Pivot node is selected, THE Config_Sidebar SHALL display fields for group-by columns (multi-select), pivot column, value column, aggregate function (select: SUM, COUNT, AVG, MIN, MAX), and a fill-null-value field.
2. WHEN an Unpivot node is selected, THE Config_Sidebar SHALL display fields for columns to unpivot (multi-select), name column label, value column label, and an exclude-nulls toggle.

### Requirement 8: Schema Registration

**User Story:** As a developer consuming the workspace store, I want all new schemas to be registered in the `nodeConfigSchemas` exported array, so that the workspace store can look up the correct schema for any selected node.

#### Acceptance Criteria

1. THE nodeConfigSchemas_Array SHALL include all newly defined schema constants for the Prepare_Category nodes.
2. THE nodeConfigSchemas_Array SHALL include all newly defined schema constants for the JoinParse_Category nodes.
3. THE nodeConfigSchemas_Array SHALL include all newly defined schema constants for the Logic_Category nodes.
4. THE nodeConfigSchemas_Array SHALL include all newly defined schema constants for the Action_Category nodes.
5. THE nodeConfigSchemas_Array SHALL include all newly defined schema constants for the Report_Category nodes.
6. THE nodeConfigSchemas_Array SHALL include all newly defined schema constants for the Custom_Category nodes.
7. THE nodeConfigSchemas_Array SHALL include all newly defined schema constants for the Transform_Category Pivot and Unpivot nodes.

### Requirement 9: Schema Structure Compliance

**User Story:** As a developer, I want all new schemas to follow the established `NodeConfigSchema` interface and coding patterns, so that the dynamic Config_Sidebar renders them correctly without code changes.

#### Acceptance Criteria

1. THE Config_Sidebar SHALL render each new schema using only the allowed ConfigFieldType values: "text", "number", "select", "multi-select", "boolean", "textarea", or "column-definition-list".
2. WHEN a schema defines a select or multi-select field, THE ConfigField SHALL include an options array with at least two entries, each having a label and value property.
3. WHEN a schema defines conditional visibility, THE ConfigField SHALL use the `visibleWhen` property referencing another field in the same schema by name.
4. THE NodeConfigSchema SHALL define a unique `nodeType` string that matches the identifier used by the workspace store for node lookup.
5. WHEN a schema defines validation, THE ConfigField SHALL use the `ConfigFieldValidation` interface with properties limited to `required`, `minLength`, `maxLength`, `pattern`, and `custom`.
6. THE ConfigField SHALL include an `order` property with sequential integer values starting from 1 within each schema.
