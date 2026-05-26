# Requirements Document

## Introduction

This feature propagates user-defined node labels from the frontend pipeline canvas through to Temporal workflow execution and log output. Currently, pipeline nodes have editable labels on the canvas (stored in the `drafts` JSONB column), but the Temporal workflow only receives technical `node_id` UUIDs. Logs display cryptic identifiers like `[node-177abc]` instead of meaningful names like `"PostgreSQL"` or `"Create Table"`. This feature bridges that gap by passing node names into workflow params and reformatting log messages to be user-friendly, reserving technical details for error scenarios only.

## Glossary

- **Pipeline_Canvas**: The frontend visual editor where users build pipelines by placing and connecting nodes
- **Node_Label**: The user-editable display name assigned to a canvas node (e.g., "PostgreSQL", "Create Table", "Mapping")
- **Workflow_Params**: The dictionary of configuration passed from the API layer to the Temporal PipelineExtractionWorkflow at execution time
- **Pipeline_Runner**: The frontend panel that displays real-time execution logs streamed via SSE
- **Temporal_Workflow**: The PipelineExtractionWorkflow class that orchestrates pipeline execution as a durable workflow
- **Pipeline_Service**: The TemporalPipelineService that resolves pipeline configuration and starts Temporal workflows
- **Log_Entry**: A structured object containing timestamp, tag, message, level, and state fields emitted during workflow execution
- **SSE_Stream**: The Server-Sent Events connection that delivers real-time log entries from the backend to the Pipeline_Runner

## Requirements

### Requirement 1: Pass Node Labels to Workflow Params

**User Story:** As a pipeline developer, I want node labels from the canvas to be included in the Temporal workflow parameters, so that the workflow can reference user-defined names during execution.

#### Acceptance Criteria

1. WHEN a pipeline execution is started, THE Pipeline_Service SHALL read the Node_Label from each node's data object in the active draft's nodes array and assign it as the `node_name` for that node
2. IF a node has no user-defined Node_Label, or the label is empty or contains only whitespace after trimming, THEN THE Pipeline_Service SHALL assign a default `node_name` using the pattern "<Type> Node" where Type corresponds to the node's type (e.g., "Source Node" for source/source-table nodes, "SQL Node" for SQL nodes, "Mapping Node" for mapping nodes, "Transformation Node" for run-transformation nodes)
3. THE Pipeline_Service SHALL include a `node_name` field of type string, with a maximum length of 128 characters (truncated if longer), in each source_node, sql_node, and mapping_node configuration within the Workflow_Params
4. WHEN the Workflow_Params are constructed, THE Pipeline_Service SHALL preserve the existing `node_id` field alongside the new `node_name` field in each node configuration, without modifying or removing any existing fields

### Requirement 2: Use Node Names in Workflow Log Messages

**User Story:** As a pipeline developer, I want execution logs to display my custom node names instead of truncated UUIDs, so that I can quickly identify which node produced each log message.

#### Acceptance Criteria

1. WHEN a source node begins extraction, THE Temporal_Workflow SHALL log an info-level message in the format: `"<Node_Label>" — Extracting data from <schema>.<table>...`
2. WHEN a source node completes extraction, THE Temporal_Workflow SHALL log an info-level message in the format: `"<Node_Label>" — Extraction complete (<row_count> rows)` where row_count is formatted with thousand separators
3. WHEN a SQL node begins execution, THE Temporal_Workflow SHALL log an info-level message in the format: `"<Node_Label>" — Executing SQL...`
4. WHEN a SQL node completes execution, THE Temporal_Workflow SHALL log an info-level message in the format: `"<Node_Label>" — Completed successfully`
5. WHEN a mapping node begins execution, THE Temporal_Workflow SHALL log an info-level message in the format: `"<Node_Label>" — Loading data into <target_table>...`
6. WHEN a mapping node completes execution, THE Temporal_Workflow SHALL log an info-level message in the format: `"<Node_Label>" — Completed successfully (<rows_loaded> rows loaded)` where rows_loaded is formatted with thousand separators
7. THE Temporal_Workflow SHALL include a `node_name` string field in each Log_Entry, set to the Node_Label value from the corresponding node's Workflow_Params entry
8. IF a node's Workflow_Params entry does not contain a `node_name` field, THEN THE Temporal_Workflow SHALL fall back to the truncated node_id format `[<node_id[:8]>]` as the label prefix in log messages

### Requirement 3: User-Friendly Log Formatting for Success Scenarios

**User Story:** As a pipeline operator, I want success logs to show concise, human-readable messages without technical identifiers, so that I can monitor pipeline progress at a glance.

#### Acceptance Criteria

1. THE Temporal_Workflow SHALL omit raw node_id references (full UUIDs and truncated UUID fragments such as `[<hex>]`) from log messages at "info" and "warning" levels
2. WHEN the pipeline execution starts, THE Temporal_Workflow SHALL log: `Pipeline execution started: <N> source nodes, <M> SQL nodes, <K> mapping nodes` where N, M, and K are the counts of each node type in the pipeline configuration
3. WHEN the pipeline execution completes successfully, THE Temporal_Workflow SHALL log: `Pipeline execution completed successfully`
4. WHEN a batch extraction activity completes staging for a source node, THE Temporal_Workflow SHALL log: `"<Node_Label>" — Batch <N>: <row_count> rows extracted` where N is the zero-based batch sequence number
5. THE Temporal_Workflow SHALL format integer values of 1,000 or greater in log messages using comma thousand separators (e.g., "1,250 rows" instead of "1250 rows")

### Requirement 4: Technical Detail Logging for Error Scenarios

**User Story:** As a pipeline developer, I want error logs to include technical details alongside the friendly node name, so that I can diagnose failures without needing to cross-reference UUIDs.

#### Acceptance Criteria

1. WHEN a node execution fails due to an unhandled exception or an activity returning a failed status, THE Temporal_Workflow SHALL log a message at "error" level in the format: `"<Node_Label>" — Failed: <error_description>` where error_description is the exception message or the error field from the activity result, truncated to a maximum of 1024 characters
2. WHEN a node execution fails, THE Temporal_Workflow SHALL include the full error message from the underlying activity or exception in the `error` field of the Log_Entry, truncated to 2048 characters if the original message exceeds that length
3. WHEN a node execution fails, THE Temporal_Workflow SHALL include the `node_id` field in the Log_Entry metadata alongside the `node_name` field for programmatic debugging
4. IF a mapping node fails due to a missing column, THEN THE Temporal_Workflow SHALL include the missing column name and the source table name in the error_description
5. IF a node execution fails and the underlying error message is empty or null, THEN THE Temporal_Workflow SHALL use the text "Unknown error" as the error_description in the log message

### Requirement 5: Frontend Log Display with Node Names

**User Story:** As a pipeline operator, I want the Pipeline Runner panel to display the new friendly log format, so that I can read execution progress without deciphering technical identifiers.

#### Acceptance Criteria

1. THE Pipeline_Runner SHALL display log messages as received from the SSE_Stream without modifying, truncating, or reformatting the message content string
2. WHEN a Log_Entry contains a `node_name` field, THE Pipeline_Runner SHALL display the node_name as an additional label column between the log level tag and the message content
3. WHEN filtering logs, THE Pipeline_Runner SHALL perform a case-insensitive substring match of the filter text against the message content, the node_name field (if present), and the tag field
4. THE Pipeline_Runner SHALL preserve the existing timestamp column and log level tag (INFO, ERR, WARN, SUCC, DBT) display formatting alongside the node_name column
5. IF a Log_Entry does not contain a `node_name` field, THEN THE Pipeline_Runner SHALL render the log line without a node_name label, leaving the node_name column empty for that entry

### Requirement 6: Backward Compatibility

**User Story:** As a system operator, I want the new logging format to be backward-compatible with existing pipeline executions, so that in-progress or historical runs are not disrupted.

#### Acceptance Criteria

1. WHEN a Workflow_Params dictionary does not contain a `node_name` field for a node, THE Temporal_Workflow SHALL fall back to using the truncated node_id format `[<node_id[:8]>]` in all log messages for that node, including informational, error, and batch progress messages
2. IF a Log_Entry received via the SSE_Stream does not contain a `node_name` field, THEN THE Pipeline_Runner SHALL render that entry using the existing tag-based display format with the raw tag field value
3. THE Pipeline_Service SHALL not remove, rename, or change the data type of existing Workflow_Params fields; the `node_name` field SHALL be added alongside existing fields without altering their keys, nesting structure, or value formats
4. WHEN the Pipeline_Runner receives a mix of Log_Entries with and without `node_name` fields within the same pipeline run, THE Pipeline_Runner SHALL render each entry independently according to whether its `node_name` field is present or absent
