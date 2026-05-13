"""Seed node type definitions and config schemas.

Revision ID: 0005
Revises: 0004
Create Date: 2025-01-15

Populates node_type_definitions with the 23 base node types from Requirement 3.4
and node_config_schemas with config schema records for each node type.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB, ARRAY
from sqlalchemy import Text

# revision identifiers, used by Alembic.
revision: str = "0005"
down_revision: Union[str, None] = "0004"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


# ── Table references for op.bulk_insert() ────────────────────────────────────

node_type_definitions_table = sa.table(
    "node_type_definitions",
    sa.column("node_type", sa.Text()),
    sa.column("base_type", sa.Text()),
    sa.column("label", sa.Text()),
    sa.column("description", sa.Text()),
    sa.column("icon", sa.Text()),
    sa.column("category", sa.Text()),
    sa.column("default_config", JSONB()),
    sa.column("supported_pipeline_types", ARRAY(Text)),
    sa.column("is_active", sa.Boolean()),
    sa.column("sort_order", sa.Integer()),
)

node_config_schemas_table = sa.table(
    "node_config_schemas",
    sa.column("node_type", sa.Text()),
    sa.column("fields", JSONB()),
)


# ── Node Type Definitions Seed Data ──────────────────────────────────────────
# The 23 base node types from Requirement 3.4, organized by category.
# supported_pipeline_types: most get both orchestration+transformation,
# ddl, transaction, start get orchestration only.

NODE_TYPE_DEFINITIONS = [
    # ── source-target category ────────────────────────────────────────────────
    {
        "node_type": "source",
        "base_type": "source",
        "label": "Source",
        "description": "Generic data source node",
        "icon": "input",
        "category": "source-target",
        "default_config": {},
        "supported_pipeline_types": ["orchestration", "transformation"],
        "is_active": True,
        "sort_order": 1,
    },
    {
        "node_type": "source-table",
        "base_type": "source-table",
        "label": "Source Table",
        "description": "Connect to a specific data source table",
        "icon": "storage",
        "category": "source-target",
        "default_config": {},
        "supported_pipeline_types": ["orchestration", "transformation"],
        "is_active": True,
        "sort_order": 2,
    },
    {
        "node_type": "destination",
        "base_type": "destination",
        "label": "Destination",
        "description": "Write data to a target destination",
        "icon": "output",
        "category": "source-target",
        "default_config": {},
        "supported_pipeline_types": ["orchestration", "transformation"],
        "is_active": True,
        "sort_order": 3,
    },
    {
        "node_type": "import",
        "base_type": "import",
        "label": "Import",
        "description": "Import data from external sources",
        "icon": "upload",
        "category": "source-target",
        "default_config": {},
        "supported_pipeline_types": ["orchestration", "transformation"],
        "is_active": True,
        "sort_order": 4,
    },
    # ── transform category ────────────────────────────────────────────────────
    {
        "node_type": "transform",
        "base_type": "transform",
        "label": "Transform",
        "description": "Apply data transformations",
        "icon": "swap_horiz",
        "category": "transform",
        "default_config": {},
        "supported_pipeline_types": ["orchestration", "transformation"],
        "is_active": True,
        "sort_order": 5,
    },
    {
        "node_type": "transform-pipeline",
        "base_type": "transform-pipeline",
        "label": "Transform Pipeline",
        "description": "Apply a reusable transformation pipeline",
        "icon": "swap_horiz",
        "category": "transform",
        "default_config": {},
        "supported_pipeline_types": ["orchestration", "transformation"],
        "is_active": True,
        "sort_order": 6,
    },
    # ── prepare category ──────────────────────────────────────────────────────
    {
        "node_type": "filter",
        "base_type": "filter",
        "label": "Filter",
        "description": "Filter rows by condition",
        "icon": "filter_alt",
        "category": "prepare",
        "default_config": {},
        "supported_pipeline_types": ["orchestration", "transformation"],
        "is_active": True,
        "sort_order": 7,
    },
    {
        "node_type": "aggregate",
        "base_type": "aggregate",
        "label": "Aggregate",
        "description": "Group and aggregate data",
        "icon": "functions",
        "category": "prepare",
        "default_config": {},
        "supported_pipeline_types": ["orchestration", "transformation"],
        "is_active": True,
        "sort_order": 8,
    },
    # ── join-parse category ───────────────────────────────────────────────────
    {
        "node_type": "join",
        "base_type": "join",
        "label": "Join",
        "description": "Join two datasets on a key",
        "icon": "merge_type",
        "category": "join-parse",
        "default_config": {"joinType": "inner", "leftKey": "", "rightKey": ""},
        "supported_pipeline_types": ["orchestration", "transformation"],
        "is_active": True,
        "sort_order": 9,
    },
    {
        "node_type": "merge",
        "base_type": "merge",
        "label": "Merge",
        "description": "Merge multiple data streams",
        "icon": "merge_type",
        "category": "join-parse",
        "default_config": {},
        "supported_pipeline_types": ["orchestration", "transformation"],
        "is_active": True,
        "sort_order": 10,
    },
    # ── logic category ────────────────────────────────────────────────────────
    {
        "node_type": "logic",
        "base_type": "logic",
        "label": "Logic",
        "description": "Conditional logic and flow control",
        "icon": "share",
        "category": "logic",
        "default_config": {},
        "supported_pipeline_types": ["orchestration", "transformation"],
        "is_active": True,
        "sort_order": 11,
    },
    {
        "node_type": "rules",
        "base_type": "rules",
        "label": "Rules",
        "description": "Apply validation and business rules",
        "icon": "rule",
        "category": "logic",
        "default_config": {},
        "supported_pipeline_types": ["orchestration", "transformation"],
        "is_active": True,
        "sort_order": 12,
    },
    # ── ddl-transaction category ──────────────────────────────────────────────
    {
        "node_type": "ddl",
        "base_type": "ddl",
        "label": "DDL",
        "description": "Data Definition Language operations",
        "icon": "table_chart",
        "category": "ddl-transaction",
        "default_config": {},
        "supported_pipeline_types": ["orchestration"],
        "is_active": True,
        "sort_order": 13,
    },
    {
        "node_type": "transaction",
        "base_type": "transaction",
        "label": "Transaction",
        "description": "Database transaction control",
        "icon": "play_circle",
        "category": "ddl-transaction",
        "default_config": {},
        "supported_pipeline_types": ["orchestration"],
        "is_active": True,
        "sort_order": 14,
    },
    {
        "node_type": "start",
        "base_type": "start",
        "label": "Start",
        "description": "Pipeline start node",
        "icon": "play_arrow",
        "category": "ddl-transaction",
        "default_config": {},
        "supported_pipeline_types": ["orchestration"],
        "is_active": True,
        "sort_order": 15,
    },
    # ── semantic-models category ──────────────────────────────────────────────
    {
        "node_type": "semantic-model",
        "base_type": "semantic-model",
        "label": "Semantic Model",
        "description": "Reference a semantic model",
        "icon": "schema",
        "category": "semantic-models",
        "default_config": {},
        "supported_pipeline_types": ["orchestration", "transformation"],
        "is_active": True,
        "sort_order": 16,
    },
    {
        "node_type": "model",
        "base_type": "model",
        "label": "Model",
        "description": "Data model reference",
        "icon": "schema",
        "category": "semantic-models",
        "default_config": {},
        "supported_pipeline_types": ["orchestration", "transformation"],
        "is_active": True,
        "sort_order": 17,
    },
    {
        "node_type": "virtual-object",
        "base_type": "virtual-object",
        "label": "Virtual Object",
        "description": "Virtual object reference",
        "icon": "cloud",
        "category": "semantic-models",
        "default_config": {},
        "supported_pipeline_types": ["orchestration", "transformation"],
        "is_active": True,
        "sort_order": 18,
    },
    # ── domain-models category ────────────────────────────────────────────────
    {
        "node_type": "domain-model",
        "base_type": "domain-model",
        "label": "Domain Model",
        "description": "Industry domain model reference",
        "icon": "schema",
        "category": "domain-models",
        "default_config": {},
        "supported_pipeline_types": ["orchestration", "transformation"],
        "is_active": True,
        "sort_order": 19,
    },
    # ── custom category ───────────────────────────────────────────────────────
    {
        "node_type": "custom",
        "base_type": "custom",
        "label": "Custom",
        "description": "Custom node with user-defined logic",
        "icon": "code",
        "category": "custom",
        "default_config": {},
        "supported_pipeline_types": ["orchestration", "transformation"],
        "is_active": True,
        "sort_order": 20,
    },
    {
        "node_type": "test",
        "base_type": "test",
        "label": "Test",
        "description": "Test node for validation",
        "icon": "science",
        "category": "custom",
        "default_config": {},
        "supported_pipeline_types": ["orchestration", "transformation"],
        "is_active": True,
        "sort_order": 21,
    },
    {
        "node_type": "snapshot",
        "base_type": "snapshot",
        "label": "Snapshot",
        "description": "Capture a point-in-time snapshot",
        "icon": "photo_camera",
        "category": "custom",
        "default_config": {},
        "supported_pipeline_types": ["orchestration", "transformation"],
        "is_active": True,
        "sort_order": 22,
    },
    {
        "node_type": "exposure",
        "base_type": "exposure",
        "label": "Exposure",
        "description": "Define a data exposure endpoint",
        "icon": "visibility",
        "category": "custom",
        "default_config": {},
        "supported_pipeline_types": ["orchestration", "transformation"],
        "is_active": True,
        "sort_order": 23,
    },
]


# ── Node Config Schemas Seed Data ────────────────────────────────────────────
# Each record defines the configuration form fields for a node type.
# Fields follow the ConfigField structure: name, type, label, description,
# defaultValue, validation, options, order.

NODE_CONFIG_SCHEMAS = [
    {
        "node_type": "source",
        "fields": [
            {"name": "connector", "type": "select", "label": "Connector Type", "description": "Type of data source connector", "options": [{"label": "Database", "value": "database"}, {"label": "File", "value": "file"}, {"label": "API", "value": "api"}, {"label": "Stream", "value": "stream"}], "validation": {"required": True}, "order": 1},
            {"name": "connectionId", "type": "select", "label": "Connection", "description": "Select an existing connection", "options": [], "validation": {"required": True}, "order": 2},
            {"name": "description", "type": "text", "label": "Description", "description": "Description of this source", "validation": {"required": False}, "order": 3},
        ],
    },
    {
        "node_type": "source-table",
        "fields": [
            {"name": "database", "type": "select", "label": "Database", "description": "Select the source database", "options": [], "validation": {"required": True}, "order": 1},
            {"name": "schema", "type": "select", "label": "Schema", "description": "Select the schema", "options": [], "validation": {"required": True}, "order": 2},
            {"name": "table", "type": "text", "label": "Table Name", "description": "Name of the source table", "validation": {"required": True, "minLength": 1, "maxLength": 128}, "order": 3},
            {"name": "columns", "type": "multi-select", "label": "Columns", "description": "Select columns to include", "options": [], "validation": {"required": False}, "order": 4},
            {"name": "fetchSize", "type": "number", "label": "Fetch Size", "description": "Number of rows to fetch per batch", "defaultValue": 1000, "validation": {"required": False}, "order": 5},
            {"name": "description", "type": "text", "label": "Description", "description": "Description of this source table", "validation": {"required": False}, "order": 6},
        ],
    },
    {
        "node_type": "destination",
        "fields": [
            {"name": "connector", "type": "select", "label": "Connector Type", "description": "Type of destination connector", "options": [{"label": "Database", "value": "database"}, {"label": "File", "value": "file"}, {"label": "API", "value": "api"}, {"label": "Stream", "value": "stream"}], "validation": {"required": True}, "order": 1},
            {"name": "connectionId", "type": "select", "label": "Connection", "description": "Select an existing connection", "options": [], "validation": {"required": True}, "order": 2},
            {"name": "writeMode", "type": "select", "label": "Write Mode", "description": "How to write data to the destination", "options": [{"label": "Append", "value": "append"}, {"label": "Overwrite", "value": "overwrite"}, {"label": "Upsert", "value": "upsert"}], "defaultValue": "append", "validation": {"required": True}, "order": 3},
            {"name": "description", "type": "text", "label": "Description", "description": "Description of this destination", "validation": {"required": False}, "order": 4},
        ],
    },
    {
        "node_type": "import",
        "fields": [
            {"name": "sourceType", "type": "select", "label": "Source Type", "description": "Type of import source", "options": [{"label": "CSV File", "value": "csv"}, {"label": "JSON File", "value": "json"}, {"label": "Parquet File", "value": "parquet"}, {"label": "Excel File", "value": "excel"}], "validation": {"required": True}, "order": 1},
            {"name": "filePath", "type": "text", "label": "File Path", "description": "Path or URL to the import file", "validation": {"required": True}, "order": 2},
            {"name": "delimiter", "type": "text", "label": "Delimiter", "description": "Column delimiter (for CSV)", "defaultValue": ",", "validation": {"required": False}, "order": 3},
            {"name": "description", "type": "text", "label": "Description", "description": "Description of this import", "validation": {"required": False}, "order": 4},
        ],
    },
    {
        "node_type": "transform",
        "fields": [
            {"name": "language", "type": "select", "label": "Language", "description": "Transformation language", "options": [{"label": "SQL", "value": "sql"}, {"label": "Python", "value": "python"}, {"label": "dbt", "value": "dbt"}], "defaultValue": "sql", "validation": {"required": True}, "order": 1},
            {"name": "code", "type": "code", "label": "Code", "description": "Transformation code", "validation": {"required": False}, "order": 2},
            {"name": "description", "type": "text", "label": "Description", "description": "Description of this transformation", "validation": {"required": False}, "order": 3},
        ],
    },
    {
        "node_type": "transform-pipeline",
        "fields": [
            {"name": "pipelineRef", "type": "select", "label": "Pipeline Reference", "description": "Reference to a reusable transformation pipeline", "options": [], "validation": {"required": True}, "order": 1},
            {"name": "inputMapping", "type": "json", "label": "Input Mapping", "description": "Map input columns to pipeline parameters", "validation": {"required": False}, "order": 2},
            {"name": "description", "type": "text", "label": "Description", "description": "Description of this transform pipeline", "validation": {"required": False}, "order": 3},
        ],
    },
    {
        "node_type": "filter",
        "fields": [
            {"name": "condition", "type": "text", "label": "Filter Condition", "description": "SQL WHERE clause or expression", "validation": {"required": True}, "order": 1},
            {"name": "mode", "type": "select", "label": "Filter Mode", "description": "How to apply the filter", "options": [{"label": "Include matching", "value": "include"}, {"label": "Exclude matching", "value": "exclude"}], "defaultValue": "include", "validation": {"required": True}, "order": 2},
            {"name": "description", "type": "text", "label": "Description", "description": "Description of this filter", "validation": {"required": False}, "order": 3},
        ],
    },
    {
        "node_type": "aggregate",
        "fields": [
            {"name": "groupBy", "type": "multi-select", "label": "Group By", "description": "Columns to group by", "options": [], "validation": {"required": True}, "order": 1},
            {"name": "aggregations", "type": "json", "label": "Aggregations", "description": "Aggregation functions to apply", "validation": {"required": True}, "order": 2},
            {"name": "having", "type": "text", "label": "Having Clause", "description": "Filter on aggregated results", "validation": {"required": False}, "order": 3},
            {"name": "description", "type": "text", "label": "Description", "description": "Description of this aggregation", "validation": {"required": False}, "order": 4},
        ],
    },
    {
        "node_type": "join",
        "fields": [
            {"name": "joinType", "type": "select", "label": "Join Type", "description": "Type of join operation", "options": [{"label": "Inner Join", "value": "inner"}, {"label": "Left Join", "value": "left"}, {"label": "Right Join", "value": "right"}, {"label": "Full Outer Join", "value": "full"}, {"label": "Cross Join", "value": "cross"}], "defaultValue": "inner", "validation": {"required": True}, "order": 1},
            {"name": "leftKey", "type": "text", "label": "Left Key", "description": "Join key from the left dataset", "validation": {"required": True}, "order": 2},
            {"name": "rightKey", "type": "text", "label": "Right Key", "description": "Join key from the right dataset", "validation": {"required": True}, "order": 3},
            {"name": "description", "type": "text", "label": "Description", "description": "Description of this join", "validation": {"required": False}, "order": 4},
        ],
    },
    {
        "node_type": "merge",
        "fields": [
            {"name": "mergeStrategy", "type": "select", "label": "Merge Strategy", "description": "How to merge multiple inputs", "options": [{"label": "Union All", "value": "union_all"}, {"label": "Union Distinct", "value": "union_distinct"}, {"label": "Interleave", "value": "interleave"}], "defaultValue": "union_all", "validation": {"required": True}, "order": 1},
            {"name": "description", "type": "text", "label": "Description", "description": "Description of this merge", "validation": {"required": False}, "order": 2},
        ],
    },
    {
        "node_type": "logic",
        "fields": [
            {"name": "condition", "type": "text", "label": "Condition", "description": "Conditional expression for branching", "validation": {"required": True}, "order": 1},
            {"name": "trueBranch", "type": "text", "label": "True Branch", "description": "Output when condition is true", "validation": {"required": False}, "order": 2},
            {"name": "falseBranch", "type": "text", "label": "False Branch", "description": "Output when condition is false", "validation": {"required": False}, "order": 3},
            {"name": "description", "type": "text", "label": "Description", "description": "Description of this logic node", "validation": {"required": False}, "order": 4},
        ],
    },
    {
        "node_type": "rules",
        "fields": [
            {"name": "ruleSet", "type": "json", "label": "Rule Set", "description": "Array of validation rules to apply", "validation": {"required": True}, "order": 1},
            {"name": "onFailure", "type": "select", "label": "On Failure", "description": "Action when a rule fails", "options": [{"label": "Skip Row", "value": "skip"}, {"label": "Flag Row", "value": "flag"}, {"label": "Abort", "value": "abort"}], "defaultValue": "flag", "validation": {"required": True}, "order": 2},
            {"name": "description", "type": "text", "label": "Description", "description": "Description of this rules node", "validation": {"required": False}, "order": 3},
        ],
    },
    {
        "node_type": "ddl",
        "fields": [
            {"name": "operation", "type": "select", "label": "DDL Operation", "description": "Type of DDL operation", "options": [{"label": "Create Table", "value": "create_table"}, {"label": "Alter Table", "value": "alter_table"}, {"label": "Drop Table", "value": "drop_table"}, {"label": "Create View", "value": "create_view"}], "validation": {"required": True}, "order": 1},
            {"name": "targetTable", "type": "text", "label": "Target Table", "description": "Table to apply DDL operation on", "validation": {"required": True}, "order": 2},
            {"name": "sql", "type": "code", "label": "SQL Statement", "description": "DDL SQL statement", "validation": {"required": False}, "order": 3},
            {"name": "description", "type": "text", "label": "Description", "description": "Description of this DDL operation", "validation": {"required": False}, "order": 4},
        ],
    },
    {
        "node_type": "transaction",
        "fields": [
            {"name": "action", "type": "select", "label": "Transaction Action", "description": "Transaction control action", "options": [{"label": "Begin", "value": "begin"}, {"label": "Commit", "value": "commit"}, {"label": "Rollback", "value": "rollback"}], "defaultValue": "begin", "validation": {"required": True}, "order": 1},
            {"name": "isolationLevel", "type": "select", "label": "Isolation Level", "description": "Transaction isolation level", "options": [{"label": "Read Committed", "value": "read_committed"}, {"label": "Repeatable Read", "value": "repeatable_read"}, {"label": "Serializable", "value": "serializable"}], "defaultValue": "read_committed", "validation": {"required": False}, "order": 2},
            {"name": "description", "type": "text", "label": "Description", "description": "Description of this transaction", "validation": {"required": False}, "order": 3},
        ],
    },
    {
        "node_type": "start",
        "fields": [
            {"name": "description", "type": "text", "label": "Description", "description": "Description of the pipeline start", "validation": {"required": False}, "order": 1},
        ],
    },
    {
        "node_type": "semantic-model",
        "fields": [
            {"name": "modelRef", "type": "select", "label": "Semantic Model", "description": "Reference to a semantic model", "options": [], "validation": {"required": True}, "order": 1},
            {"name": "version", "type": "text", "label": "Version", "description": "Model version to use", "validation": {"required": False}, "order": 2},
            {"name": "description", "type": "text", "label": "Description", "description": "Description of this semantic model reference", "validation": {"required": False}, "order": 3},
        ],
    },
    {
        "node_type": "model",
        "fields": [
            {"name": "modelRef", "type": "select", "label": "Model", "description": "Reference to a data model", "options": [], "validation": {"required": True}, "order": 1},
            {"name": "materialization", "type": "select", "label": "Materialization", "description": "How the model is materialized", "options": [{"label": "View", "value": "view"}, {"label": "Table", "value": "table"}, {"label": "Incremental", "value": "incremental"}, {"label": "Ephemeral", "value": "ephemeral"}], "defaultValue": "view", "validation": {"required": False}, "order": 2},
            {"name": "description", "type": "text", "label": "Description", "description": "Description of this model", "validation": {"required": False}, "order": 3},
        ],
    },
    {
        "node_type": "virtual-object",
        "fields": [
            {"name": "objectRef", "type": "select", "label": "Virtual Object", "description": "Reference to a virtual object", "options": [], "validation": {"required": True}, "order": 1},
            {"name": "description", "type": "text", "label": "Description", "description": "Description of this virtual object reference", "validation": {"required": False}, "order": 2},
        ],
    },
    {
        "node_type": "domain-model",
        "fields": [
            {"name": "domain", "type": "select", "label": "Domain", "description": "Industry domain", "options": [{"label": "Finance", "value": "finance"}, {"label": "Healthcare", "value": "healthcare"}, {"label": "Retail", "value": "retail"}, {"label": "Manufacturing", "value": "manufacturing"}], "validation": {"required": True}, "order": 1},
            {"name": "modelRef", "type": "select", "label": "Domain Model", "description": "Reference to a domain model", "options": [], "validation": {"required": True}, "order": 2},
            {"name": "description", "type": "text", "label": "Description", "description": "Description of this domain model reference", "validation": {"required": False}, "order": 3},
        ],
    },
    {
        "node_type": "custom",
        "fields": [
            {"name": "language", "type": "select", "label": "Language", "description": "Code language", "options": [{"label": "Python", "value": "python"}, {"label": "SQL", "value": "sql"}, {"label": "JavaScript", "value": "javascript"}], "defaultValue": "python", "validation": {"required": True}, "order": 1},
            {"name": "code", "type": "code", "label": "Code", "description": "Custom node code", "validation": {"required": False}, "order": 2},
            {"name": "description", "type": "text", "label": "Description", "description": "Description of this custom node", "validation": {"required": False}, "order": 3},
        ],
    },
    {
        "node_type": "test",
        "fields": [
            {"name": "testType", "type": "select", "label": "Test Type", "description": "Type of test to run", "options": [{"label": "Not Null", "value": "not_null"}, {"label": "Unique", "value": "unique"}, {"label": "Accepted Values", "value": "accepted_values"}, {"label": "Relationships", "value": "relationships"}, {"label": "Custom", "value": "custom"}], "validation": {"required": True}, "order": 1},
            {"name": "column", "type": "text", "label": "Column", "description": "Column to test", "validation": {"required": False}, "order": 2},
            {"name": "severity", "type": "select", "label": "Severity", "description": "Test failure severity", "options": [{"label": "Error", "value": "error"}, {"label": "Warning", "value": "warning"}], "defaultValue": "error", "validation": {"required": True}, "order": 3},
            {"name": "description", "type": "text", "label": "Description", "description": "Description of this test", "validation": {"required": False}, "order": 4},
        ],
    },
    {
        "node_type": "snapshot",
        "fields": [
            {"name": "strategy", "type": "select", "label": "Snapshot Strategy", "description": "How to detect changes", "options": [{"label": "Timestamp", "value": "timestamp"}, {"label": "Check Columns", "value": "check"}], "defaultValue": "timestamp", "validation": {"required": True}, "order": 1},
            {"name": "uniqueKey", "type": "text", "label": "Unique Key", "description": "Column(s) that uniquely identify a row", "validation": {"required": True}, "order": 2},
            {"name": "updatedAt", "type": "text", "label": "Updated At Column", "description": "Timestamp column for change detection", "validation": {"required": False}, "order": 3},
            {"name": "description", "type": "text", "label": "Description", "description": "Description of this snapshot", "validation": {"required": False}, "order": 4},
        ],
    },
    {
        "node_type": "exposure",
        "fields": [
            {"name": "exposureType", "type": "select", "label": "Exposure Type", "description": "Type of data exposure", "options": [{"label": "Dashboard", "value": "dashboard"}, {"label": "Application", "value": "application"}, {"label": "Analysis", "value": "analysis"}, {"label": "ML Model", "value": "ml"}], "validation": {"required": True}, "order": 1},
            {"name": "owner", "type": "text", "label": "Owner", "description": "Owner of this exposure", "validation": {"required": False}, "order": 2},
            {"name": "url", "type": "text", "label": "URL", "description": "URL of the exposure target", "validation": {"required": False}, "order": 3},
            {"name": "description", "type": "text", "label": "Description", "description": "Description of this exposure", "validation": {"required": False}, "order": 4},
        ],
    },
]


def upgrade() -> None:
    # Seed node_type_definitions with 23 node types
    op.bulk_insert(
        node_type_definitions_table,
        NODE_TYPE_DEFINITIONS,
    )

    # Seed node_config_schemas with config schemas for each node type
    op.bulk_insert(
        node_config_schemas_table,
        NODE_CONFIG_SCHEMAS,
    )


def downgrade() -> None:
    # Remove all seeded config schemas
    op.execute("DELETE FROM node_config_schemas")
    # Remove all seeded node type definitions
    op.execute("DELETE FROM node_type_definitions")
