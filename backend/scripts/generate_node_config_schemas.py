"""
Generate complete node-config-schemas.json from frontend schema definitions.
Maps each node_type from node-type-definitions.json to its config fields.
"""
import json
import os

SEED_DIR = os.path.join(os.path.dirname(__file__), "..", "seed_data")
DEFS_FILE = os.path.join(SEED_DIR, "node-type-definitions.json")
OUTPUT_FILE = os.path.join(SEED_DIR, "node-config-schemas.json")

with open(DEFS_FILE, "r") as f:
    node_defs = json.load(f)

# ── Shared Options ──────────────────────────────────────────────────────────
SHARED_DATABASE_OPTIONS = [
    {"label": "SNOWFLAKE", "value": "SNOWFLAKE"},
    {"label": "ANALYTICS_DB", "value": "ANALYTICS_DB"},
    {"label": "RAW_DB", "value": "RAW_DB"},
    {"label": "STAGING_DB", "value": "STAGING_DB"},
]

SHARED_SCHEMA_OPTIONS = [
    {"label": "[Environment Default]", "value": "environment-default"},
    {"label": "PUBLIC", "value": "PUBLIC"},
    {"label": "STAGING", "value": "STAGING"},
    {"label": "RAW", "value": "RAW"},
    {"label": "ANALYTICS", "value": "ANALYTICS"},
    {"label": "MARTS", "value": "MARTS"},
]

SHARED_STORAGE_OPTIONS = [
    {"label": "Local", "value": "local"},
    {"label": "S3", "value": "s3"},
    {"label": "GCS", "value": "gcs"},
    {"label": "Azure Blob", "value": "azure-blob"},
    {"label": "SFTP", "value": "sftp"},
]

SHARED_HTTP_METHOD_OPTIONS = [
    {"label": "GET", "value": "GET"},
    {"label": "POST", "value": "POST"},
    {"label": "PUT", "value": "PUT"},
    {"label": "PATCH", "value": "PATCH"},
    {"label": "DELETE", "value": "DELETE"},
]

SHARED_AGGREGATE_FUNCTION_OPTIONS = [
    {"label": "SUM", "value": "SUM"},
    {"label": "COUNT", "value": "COUNT"},
    {"label": "AVG", "value": "AVG"},
    {"label": "MIN", "value": "MIN"},
    {"label": "MAX", "value": "MAX"},
]

SHARED_WRITE_MODE_OPTIONS = [
    {"label": "Append", "value": "append"},
    {"label": "Overwrite", "value": "overwrite"},
]

SHARED_AUTH_METHOD_OPTIONS = [
    {"label": "OAuth 2.0", "value": "oauth2"},
    {"label": "Service Account", "value": "service-account"},
    {"label": "API Key", "value": "api-key"},
]

# ── Schema definitions keyed by lookup key ──────────────────────────────────
# The frontend looks up schemas by:
# - DDL nodes: subtype (e.g. "create-table")
# - Transaction nodes: subtype (e.g. "begin")
# - Custom nodes: action (e.g. "alter-warehouse")
# - Source-table: "source-table"
# - Transform-pipeline: "transform-pipeline"
# - Transform (prepare): label-derived kebab-case
# - Logic: label-derived kebab-case
# - Join: "join"
# - Rules: "rules"

SCHEMAS = {}

# ── Source Table (shared by all source-table:* nodes) ────────────────────────
SCHEMAS["source-table"] = [
    {"name": "authMethod", "type": "select", "label": "Authentication Method",
     "description": "How to authenticate with the source database",
     "options": [
         {"label": "Connection String", "value": "connection-string"},
         {"label": "Service Account", "value": "service-account"},
         {"label": "OAuth 2.0", "value": "oauth2"},
     ], "defaultValue": "connection-string", "validation": {"required": True}, "order": 1},
    {"name": "database", "type": "select", "label": "Database",
     "description": "Select the source database",
     "options": [{"label": "Production DB", "value": "production_db"},
                 {"label": "Warehouse DB", "value": "warehouse_db"}],
     "validation": {"required": True}, "order": 2},
    {"name": "schema", "type": "select", "label": "Schema",
     "description": "Select the schema within the database",
     "options": [{"label": "public", "value": "public"},
                 {"label": "analytics", "value": "analytics"},
                 {"label": "raw", "value": "raw"},
                 {"label": "staging", "value": "staging"}],
     "validation": {"required": True}, "order": 3},

    {"name": "table", "type": "text", "label": "Table Name",
     "description": "Name of the source table",
     "validation": {"required": True, "minLength": 1, "maxLength": 128}, "order": 4},
    {"name": "columns", "type": "multi-select", "label": "Columns",
     "description": "Select columns to include", "options": [], "order": 5},
    {"name": "fetchSize", "type": "number", "label": "Fetch Size",
     "description": "Number of rows to fetch per batch",
     "defaultValue": 1000, "validation": {"required": False}, "order": 6},
]

# ── Transform Pipeline (shared by all transform-pipeline:* nodes) ────────────
SCHEMAS["transform-pipeline"] = [
    {"name": "maskingRules", "type": "rules-table", "label": "Masking Rules",
     "description": "Define masking rules for each column",
     "visibleWhen": {"field": "transformType", "operator": "eq", "value": "pii-masking"},
     "tableColumns": [
         {"key": "column", "label": "Column", "type": "select", "useUpstreamColumns": True, "placeholder": "Select column"},
         {"key": "strategy", "label": "Strategy", "type": "select", "options": [
             {"label": "Full Mask", "value": "full_mask"},
             {"label": "Hash (SHA-256)", "value": "hash"},
             {"label": "Partial Mask", "value": "partial_mask"},
             {"label": "Tokenize", "value": "tokenize"},
         ], "placeholder": "Select strategy"},
         {"key": "maskChar", "label": "Mask Char", "type": "text", "placeholder": "*"},
     ], "order": 1},
    {"name": "customMaskingScript", "type": "code-editor", "label": "Custom Masking Script",
     "description": "Write custom masking logic using code editor",
     "visibleWhen": {"field": "transformType", "operator": "eq", "value": "pii-masking"}, "order": 2},
    {"name": "deduplicationRules", "type": "rules-table", "label": "Deduplication Rules",
     "description": "Define deduplication rules with key columns and strategies",
     "visibleWhen": {"field": "transformType", "operator": "eq", "value": "deduplication"},
     "tableColumns": [
         {"key": "keyColumn", "label": "Key Column", "type": "select", "useUpstreamColumns": True, "placeholder": "Select column"},
         {"key": "keepStrategy", "label": "Keep", "type": "select", "options": [
             {"label": "First", "value": "first"}, {"label": "Last", "value": "last"},
             {"label": "Min", "value": "min"}, {"label": "Max", "value": "max"},
         ], "placeholder": "Select strategy"},
         {"key": "orderByColumn", "label": "Order By", "type": "select", "useUpstreamColumns": True, "placeholder": "Select column"},
     ], "order": 1},
    {"name": "caseSensitive", "type": "boolean", "label": "Case Sensitive",
     "description": "Whether deduplication comparison is case-sensitive",
     "defaultValue": True,
     "visibleWhen": {"field": "transformType", "operator": "eq", "value": "deduplication"}, "order": 2},
    {"name": "customDedupScript", "type": "code-editor", "label": "Custom Deduplication Script",
     "description": "Write custom deduplication logic using code editor",
     "visibleWhen": {"field": "transformType", "operator": "eq", "value": "deduplication"}, "order": 3},

    {"name": "nullHandlingRules", "type": "rules-table", "label": "Null Handling Rules",
     "description": "Define null handling rules for each column",
     "visibleWhen": {"field": "transformType", "operator": "eq", "value": "null-handling"},
     "tableColumns": [
         {"key": "column", "label": "Column", "type": "select", "useUpstreamColumns": True, "placeholder": "Select column"},
         {"key": "strategy", "label": "Strategy", "type": "select", "options": [
             {"label": "Static Value", "value": "static_value"},
             {"label": "Forward Fill", "value": "forward_fill"},
             {"label": "Backward Fill", "value": "backward_fill"},
             {"label": "Drop Row", "value": "drop_row"},
             {"label": "Mean", "value": "mean"},
             {"label": "Median", "value": "median"},
         ], "placeholder": "Select strategy"},
         {"key": "fillValue", "label": "Fill Value", "type": "text", "placeholder": "Value for static"},
     ], "order": 1},
    {"name": "customNullScript", "type": "code-editor", "label": "Custom Null Handling Script",
     "description": "Write custom null handling logic using code editor",
     "visibleWhen": {"field": "transformType", "operator": "eq", "value": "null-handling"}, "order": 2},
    {"name": "filterConditions", "type": "filter-conditions", "label": "Filter Conditions",
     "description": "Define multiple filter conditions using a table UI",
     "visibleWhen": {"field": "transformType", "operator": "eq", "value": "filter"}, "order": 1},
    {"name": "combineCondition", "type": "select", "label": "Combine Condition",
     "description": "How to combine multiple filter conditions",
     "options": [{"label": "AND", "value": "and"}, {"label": "OR", "value": "or"}],
     "defaultValue": "and",
     "visibleWhen": {"field": "transformType", "operator": "eq", "value": "filter"}, "order": 2},
    {"name": "customFilter", "type": "code-editor", "label": "Custom Filter",
     "description": "Write a custom filter expression using code editor",
     "visibleWhen": {"field": "transformType", "operator": "eq", "value": "filter"}, "order": 3},
    {"name": "castColumns", "type": "multi-select", "label": "Columns to Cast",
     "description": "Columns to apply type casting on", "options": [],
     "visibleWhen": {"field": "transformType", "operator": "eq", "value": "type-casting"}, "order": 1},
    {"name": "targetType", "type": "select", "label": "Target Type",
     "description": "Data type to cast columns to",
     "options": [
         {"label": "VARCHAR", "value": "VARCHAR"}, {"label": "INTEGER", "value": "INTEGER"},
         {"label": "DECIMAL", "value": "DECIMAL"}, {"label": "BOOLEAN", "value": "BOOLEAN"},
         {"label": "DATE", "value": "DATE"}, {"label": "TIMESTAMP", "value": "TIMESTAMP"},
         {"label": "FLOAT", "value": "FLOAT"}, {"label": "BIGINT", "value": "BIGINT"},
     ],
     "visibleWhen": {"field": "transformType", "operator": "eq", "value": "type-casting"}, "order": 2},
    {"name": "groupByColumns", "type": "multi-select", "label": "Group By Columns",
     "description": "Columns to group by", "options": [],
     "visibleWhen": {"field": "transformType", "operator": "eq", "value": "aggregation"}, "order": 1},
    {"name": "aggregateFunction", "type": "select", "label": "Aggregate Function",
     "description": "Aggregation function to apply",
     "options": SHARED_AGGREGATE_FUNCTION_OPTIONS,
     "visibleWhen": {"field": "transformType", "operator": "eq", "value": "aggregation"}, "order": 2},
    {"name": "aggregateColumn", "type": "select", "label": "Aggregate Column",
     "description": "Column to apply the aggregate function on", "options": [],
     "visibleWhen": {"field": "transformType", "operator": "eq", "value": "aggregation"}, "order": 3},
]

# ── DDL Schemas ──────────────────────────────────────────────────────────────
SCHEMAS["create-table"] = [
    {"name": "database", "type": "select", "label": "Database", "options": SHARED_DATABASE_OPTIONS, "validation": {"required": True}, "order": 1},
    {"name": "schema", "type": "select", "label": "Schema", "options": SHARED_SCHEMA_OPTIONS, "validation": {"required": True}, "order": 2},
    {"name": "tableName", "type": "text", "label": "Table", "validation": {"required": True, "minLength": 1, "maxLength": 128}, "order": 3},
    {"name": "tableType", "type": "select", "label": "Table Type", "options": [
        {"label": "Permanent", "value": "permanent"}, {"label": "Temporary", "value": "temporary"}, {"label": "Transient", "value": "transient"}
    ], "defaultValue": "permanent", "validation": {"required": True}, "order": 4},
    {"name": "columns", "type": "column-definition-list", "label": "Columns", "validation": {"required": True}, "order": 5},
    {"name": "ddlCollation", "type": "text", "label": "Default DDL Collation", "validation": {"required": False}, "order": 6},
    {"name": "primaryKeys", "type": "text", "label": "Primary Keys", "validation": {"required": False}, "order": 7},
    {"name": "clusteringKeys", "type": "text", "label": "Clustering Keys", "validation": {"required": False}, "order": 8},
    {"name": "dataRetention", "type": "number", "label": "Data Retention Time in Days", "description": "Number of days Snowflake retains historical data for Time Travel", "validation": {"required": False}, "order": 9},
    {"name": "comment", "type": "text", "label": "Comment", "description": "Human-readable description stored as table metadata", "validation": {"required": False}, "order": 10},
    {"name": "ifNotExists", "type": "boolean", "label": "IF NOT EXISTS", "defaultValue": True, "order": 11},
]

SCHEMAS["alter-table"] = [
    {"name": "database", "type": "select", "label": "Database", "options": SHARED_DATABASE_OPTIONS, "validation": {"required": True}, "order": 1},
    {"name": "schema", "type": "select", "label": "Schema", "options": SHARED_SCHEMA_OPTIONS, "validation": {"required": True}, "order": 2},
    {"name": "tableName", "type": "text", "label": "Table", "validation": {"required": True}, "order": 3},
    {"name": "operation", "type": "select", "label": "Operation", "options": [
        {"label": "Add Column", "value": "add-column"}, {"label": "Drop Column", "value": "drop-column"},
        {"label": "Rename Column", "value": "rename-column"}, {"label": "Modify Type", "value": "modify-type"},
        {"label": "Add Constraint", "value": "add-constraint"}, {"label": "Drop Constraint", "value": "drop-constraint"},
    ], "validation": {"required": True}, "order": 4},
    {"name": "columnName", "type": "text", "label": "Column Name", "validation": {"required": True}, "order": 5},
    {"name": "columnType", "type": "text", "label": "Column Type", "visibleWhen": {"field": "operation", "operator": "in", "value": ["add-column", "modify-type"]}, "order": 6},
    {"name": "newName", "type": "text", "label": "New Name", "visibleWhen": {"field": "operation", "operator": "eq", "value": "rename-column"}, "order": 7},
    {"name": "constraint", "type": "text", "label": "Constraint", "visibleWhen": {"field": "operation", "operator": "eq", "value": "add-constraint"}, "order": 8},
]

SCHEMAS["create-external-table"] = [
    {"name": "database", "type": "select", "label": "Database", "options": SHARED_DATABASE_OPTIONS, "validation": {"required": True}, "order": 1},
    {"name": "schema", "type": "select", "label": "Schema", "options": SHARED_SCHEMA_OPTIONS, "validation": {"required": True}, "order": 2},
    {"name": "tableName", "type": "text", "label": "Table", "validation": {"required": True}, "order": 3},
    {"name": "location", "type": "text", "label": "Location", "description": "S3/GCS/Azure path", "validation": {"required": True}, "order": 4},
    {"name": "fileFormat", "type": "select", "label": "File Format", "options": [
        {"label": "CSV", "value": "csv"}, {"label": "JSON", "value": "json"},
        {"label": "Parquet", "value": "parquet"}, {"label": "Avro", "value": "avro"}, {"label": "ORC", "value": "orc"},
    ], "validation": {"required": True}, "order": 5},
    {"name": "partitionColumns", "type": "text", "label": "Partition Columns", "validation": {"required": False}, "order": 6},
    {"name": "autoRefresh", "type": "boolean", "label": "Auto Refresh", "defaultValue": False, "order": 7},
]

SCHEMAS["create-stream"] = [
    {"name": "database", "type": "select", "label": "Database", "options": SHARED_DATABASE_OPTIONS, "validation": {"required": True}, "order": 1},
    {"name": "schema", "type": "select", "label": "Schema", "options": SHARED_SCHEMA_OPTIONS, "validation": {"required": True}, "order": 2},
    {"name": "streamName", "type": "text", "label": "Stream Name", "validation": {"required": True}, "order": 3},
    {"name": "sourceObject", "type": "text", "label": "Source Object", "description": "Table or view name", "validation": {"required": True}, "order": 4},
    {"name": "appendOnly", "type": "boolean", "label": "Append Only", "defaultValue": False, "order": 5},
    {"name": "showInitialRows", "type": "boolean", "label": "Show Initial Rows", "defaultValue": False, "order": 6},
]

SCHEMAS["delete-tables"] = [
    {"name": "database", "type": "select", "label": "Database", "options": SHARED_DATABASE_OPTIONS, "validation": {"required": True}, "order": 1},
    {"name": "schema", "type": "select", "label": "Schema", "options": SHARED_SCHEMA_OPTIONS, "validation": {"required": True}, "order": 2},
    {"name": "tables", "type": "text", "label": "Tables", "description": "Comma-separated list of table names", "validation": {"required": True}, "order": 3},
    {"name": "ifExists", "type": "boolean", "label": "IF EXISTS", "defaultValue": True, "order": 4},
]

SCHEMAS["refresh-external-table"] = [
    {"name": "database", "type": "select", "label": "Database", "options": SHARED_DATABASE_OPTIONS, "validation": {"required": True}, "order": 1},
    {"name": "schema", "type": "select", "label": "Schema", "options": SHARED_SCHEMA_OPTIONS, "validation": {"required": True}, "order": 2},
    {"name": "tableName", "type": "text", "label": "Table", "validation": {"required": True}, "order": 3},
    {"name": "subpath", "type": "text", "label": "Subpath", "validation": {"required": False}, "order": 4},
]

SCHEMAS["sql-script"] = [
    {"name": "database", "type": "select", "label": "Database", "options": SHARED_DATABASE_OPTIONS, "validation": {"required": False}, "order": 1},
    {"name": "schema", "type": "select", "label": "Schema", "options": SHARED_SCHEMA_OPTIONS, "validation": {"required": False}, "order": 2},
    {"name": "code", "type": "code-editor", "label": "SQL Code", "description": "Click to open code editor and write SQL", "validation": {"required": True}, "order": 3},
    {"name": "executionMode", "type": "select", "label": "Execution Mode", "options": [
        {"label": "Sequential", "value": "sequential"}, {"label": "Parallel", "value": "parallel"}
    ], "defaultValue": "sequential", "order": 4},
]

SCHEMAS["truncate-table"] = [
    {"name": "database", "type": "select", "label": "Database", "options": SHARED_DATABASE_OPTIONS, "validation": {"required": True}, "order": 1},
    {"name": "schema", "type": "select", "label": "Schema", "options": SHARED_SCHEMA_OPTIONS, "validation": {"required": True}, "order": 2},
    {"name": "tableName", "type": "text", "label": "Table", "validation": {"required": True}, "order": 3},
    {"name": "ifExists", "type": "boolean", "label": "IF EXISTS", "defaultValue": True, "order": 4},
]

# ── Transaction Schemas ──────────────────────────────────────────────────────
SCHEMAS["begin"] = [
    {"name": "isolationLevel", "type": "select", "label": "Isolation Level", "options": [
        {"label": "Read Committed", "value": "read-committed"},
        {"label": "Repeatable Read", "value": "repeatable-read"},
        {"label": "Serializable", "value": "serializable"},
    ], "defaultValue": "read-committed", "order": 1},
    {"name": "readOnly", "type": "boolean", "label": "Read Only", "defaultValue": False, "order": 2},
    {"name": "timeoutSeconds", "type": "number", "label": "Timeout (seconds)", "defaultValue": 300, "order": 3},
]

SCHEMAS["commit"] = [
    {"name": "comment", "type": "text", "label": "Comment", "description": "Optional commit comment for audit logging", "validation": {"required": False}, "order": 1},
]

SCHEMAS["rollback"] = [
    {"name": "savepoint", "type": "text", "label": "Savepoint", "validation": {"required": False}, "order": 1},
    {"name": "reason", "type": "textarea", "label": "Reason", "description": "Reason for rollback (for audit logging)", "validation": {"required": False}, "order": 2},
]

# ── Prepare Category Schemas ─────────────────────────────────────────────────
SCHEMAS["data-cleansing"] = [
    {"name": "targetColumns", "type": "multi-select", "label": "Target Columns", "description": "Columns to apply cleansing operations on", "options": [], "validation": {"required": True}, "order": 1},
    {"name": "cleansingOperation", "type": "select", "label": "Cleansing Operation", "description": "Type of cleansing to perform", "options": [
        {"label": "Trim", "value": "trim"}, {"label": "Lowercase", "value": "lowercase"},
        {"label": "Uppercase", "value": "uppercase"}, {"label": "Remove Special Characters", "value": "remove-special-characters"},
        {"label": "Normalize Whitespace", "value": "normalize-whitespace"},
    ], "validation": {"required": True}, "order": 2},
    {"name": "nullHandling", "type": "select", "label": "Null Handling", "description": "How to handle null values", "options": [
        {"label": "Skip", "value": "skip"}, {"label": "Replace with Empty", "value": "replace-empty"},
        {"label": "Replace with Default", "value": "replace-default"}, {"label": "Remove Row", "value": "remove-row"},
    ], "defaultValue": "skip", "order": 3},
    {"name": "applyToAllStrings", "type": "boolean", "label": "Apply to All String Columns", "description": "Apply the operation to all string-type columns", "defaultValue": False, "order": 4},
]

SCHEMAS["data-masking"] = [
    {"name": "targetColumns", "type": "multi-select", "label": "Target Columns", "description": "Columns to mask", "options": [], "validation": {"required": True}, "order": 1},
    {"name": "maskingStrategy", "type": "select", "label": "Masking Strategy", "description": "How to mask the data", "options": [
        {"label": "Full Mask", "value": "full-mask"}, {"label": "Partial Mask", "value": "partial-mask"},
        {"label": "Hash", "value": "hash"}, {"label": "Tokenize", "value": "tokenize"}, {"label": "Redact", "value": "redact"},
    ], "validation": {"required": True}, "order": 2},
    {"name": "maskCharacter", "type": "text", "label": "Mask Character", "description": "Character used for masking", "defaultValue": "*", "order": 3},
    {"name": "preserveFormat", "type": "boolean", "label": "Preserve Format", "description": "Maintain the original format while masking", "defaultValue": False, "order": 4},
]

SCHEMAS["deduplicate"] = [
    {"name": "keyColumns", "type": "multi-select", "label": "Key Columns", "description": "Columns to use as deduplication keys", "options": [], "validation": {"required": True}, "order": 1},
    {"name": "keepStrategy", "type": "select", "label": "Keep Strategy", "description": "Which duplicate to keep", "options": [
        {"label": "First", "value": "first"}, {"label": "Last", "value": "last"},
        {"label": "Min", "value": "min"}, {"label": "Max", "value": "max"},
    ], "defaultValue": "first", "validation": {"required": True}, "order": 2},
    {"name": "orderByColumn", "type": "text", "label": "Order By Column", "description": "Column to determine ordering for first/last strategy", "order": 3},
    {"name": "caseSensitive", "type": "boolean", "label": "Case Sensitive", "description": "Use case-sensitive comparison", "defaultValue": True, "order": 4},
]

SCHEMAS["prepare-filter"] = [
    {"name": "filterConditions", "type": "filter-conditions", "label": "Filter Conditions", "description": "Define multiple filter conditions using a table UI", "validation": {"required": False}, "order": 1},
    {"name": "combineCondition", "type": "select", "label": "Combine Condition", "description": "How to combine multiple filter conditions", "options": [
        {"label": "AND", "value": "and"}, {"label": "OR", "value": "or"}
    ], "defaultValue": "and", "validation": {"required": False}, "order": 2},
    {"name": "customFilter", "type": "code-editor", "label": "Custom Filter", "description": "Write a custom filter expression using code editor", "validation": {"required": False}, "order": 3},
]

SCHEMAS["filter"] = [
    {"name": "filterConditions", "type": "filter-conditions", "label": "Filter Conditions", "description": "Define multiple filter conditions using a table UI", "validation": {"required": False}, "order": 1},
    {"name": "combineCondition", "type": "select", "label": "Combine Condition", "description": "How to combine multiple filter conditions", "options": [
        {"label": "AND", "value": "and"}, {"label": "OR", "value": "or"}
    ], "defaultValue": "and", "validation": {"required": False}, "order": 2},
    {"name": "customFilter", "type": "code-editor", "label": "Custom Filter", "description": "Write a custom filter expression using code editor", "validation": {"required": False}, "order": 3},
]

SCHEMAS["find-duplicates"] = [
    {"name": "comparisonColumns", "type": "multi-select", "label": "Comparison Columns", "description": "Columns to compare for duplicates", "options": [], "validation": {"required": True}, "order": 1},
    {"name": "similarityThreshold", "type": "number", "label": "Similarity Threshold", "description": "Threshold for fuzzy matching (0-100)", "defaultValue": 100, "order": 2},
    {"name": "matchMode", "type": "select", "label": "Match Mode", "description": "How to match duplicates", "options": [
        {"label": "Exact", "value": "exact"}, {"label": "Fuzzy", "value": "fuzzy"}
    ], "defaultValue": "exact", "validation": {"required": True}, "order": 3},
    {"name": "outputMode", "type": "select", "label": "Output Mode", "description": "How to output duplicates", "options": [
        {"label": "Flag", "value": "flag"}, {"label": "Separate", "value": "separate"}, {"label": "Both", "value": "both"}
    ], "defaultValue": "flag", "validation": {"required": True}, "order": 4},
]

SCHEMAS["generate-rows"] = [
    {"name": "rowCount", "type": "number", "label": "Row Count", "description": "Number of rows to generate", "defaultValue": 100, "validation": {"required": True}, "order": 1},
    {"name": "generationMode", "type": "select", "label": "Generation Mode", "description": "How to generate row values", "options": [
        {"label": "Sequence", "value": "sequence"}, {"label": "Random", "value": "random"}, {"label": "Template", "value": "template"}
    ], "defaultValue": "sequence", "validation": {"required": True}, "order": 2},
    {"name": "startValue", "type": "number", "label": "Start Value", "description": "Starting value for sequence generation", "defaultValue": 1, "order": 3},
    {"name": "increment", "type": "number", "label": "Increment", "description": "Increment between generated values", "defaultValue": 1, "order": 4},
    {"name": "seed", "type": "number", "label": "Seed", "description": "Random seed for reproducibility", "order": 5},
]

SCHEMAS["limit"] = [
    {"name": "maxRows", "type": "number", "label": "Max Rows", "description": "Maximum number of rows to output", "defaultValue": 1000, "validation": {"required": True}, "order": 1},
    {"name": "offset", "type": "number", "label": "Offset", "description": "Number of rows to skip", "defaultValue": 0, "order": 2},
    {"name": "percentageBased", "type": "boolean", "label": "Percentage Based", "description": "Use percentage instead of absolute count", "defaultValue": False, "order": 3},
    {"name": "percentage", "type": "number", "label": "Percentage", "description": "Percentage of rows to return (1-100)", "visibleWhen": {"field": "percentageBased", "operator": "eq", "value": True}, "order": 4},
]

SCHEMAS["multi-column-edit"] = [
    {"name": "targetColumns", "type": "multi-select", "label": "Target Columns", "description": "Columns to edit", "options": [], "validation": {"required": True}, "order": 1},
    {"name": "editOperation", "type": "select", "label": "Edit Operation", "description": "Operation to apply", "options": [
        {"label": "Set Value", "value": "set-value"}, {"label": "Replace", "value": "replace"},
        {"label": "Trim", "value": "trim"}, {"label": "Pad", "value": "pad"}, {"label": "Format", "value": "format"},
    ], "validation": {"required": True}, "order": 2},
    {"name": "operationValue", "type": "text", "label": "Operation Value", "description": "Value or pattern for the operation", "order": 3},
]

SCHEMAS["multi-column-rename"] = [
    {"name": "renameMode", "type": "select", "label": "Rename Mode", "description": "How to rename columns", "options": [
        {"label": "Prefix", "value": "prefix"}, {"label": "Suffix", "value": "suffix"},
        {"label": "Find-Replace", "value": "find-replace"}, {"label": "Regex", "value": "regex"}, {"label": "Case Change", "value": "case-change"},
    ], "validation": {"required": True}, "order": 1},
    {"name": "findPattern", "type": "text", "label": "Find Pattern", "description": "Pattern to find in column names", "order": 2},
    {"name": "replacePattern", "type": "text", "label": "Replace Pattern", "description": "Replacement pattern", "order": 3},
    {"name": "preview", "type": "boolean", "label": "Preview", "description": "Preview changes before applying", "defaultValue": True, "order": 4},
]

SCHEMAS["order-by"] = [
    {"name": "sortColumn", "type": "text", "label": "Sort Column", "description": "Column to sort by", "validation": {"required": True}, "order": 1},
    {"name": "sortDirection", "type": "select", "label": "Sort Direction", "description": "Sort order", "options": [
        {"label": "Ascending", "value": "ascending"}, {"label": "Descending", "value": "descending"}
    ], "defaultValue": "ascending", "validation": {"required": True}, "order": 2},
    {"name": "nullPosition", "type": "select", "label": "Null Position", "description": "Where to place null values", "options": [
        {"label": "First", "value": "first"}, {"label": "Last", "value": "last"}
    ], "defaultValue": "last", "order": 3},
    {"name": "secondarySortColumn", "type": "text", "label": "Secondary Sort Column", "description": "Optional secondary sort column", "order": 4},
]

SCHEMAS["record-id"] = [
    {"name": "outputColumn", "type": "text", "label": "Output Column", "description": "Name of the ID column to create", "defaultValue": "record_id", "validation": {"required": True}, "order": 1},
    {"name": "idFormat", "type": "select", "label": "ID Format", "description": "Format of the generated ID", "options": [
        {"label": "Sequential", "value": "sequential"}, {"label": "UUID", "value": "uuid"}, {"label": "Hash", "value": "hash"}
    ], "defaultValue": "sequential", "validation": {"required": True}, "order": 2},
    {"name": "startValue", "type": "number", "label": "Start Value", "description": "Starting value for sequential IDs", "defaultValue": 1, "visibleWhen": {"field": "idFormat", "operator": "eq", "value": "sequential"}, "order": 3},
    {"name": "resetOnGroup", "type": "boolean", "label": "Reset on Group", "description": "Reset ID counter for each group", "defaultValue": False, "order": 4},
    {"name": "groupColumn", "type": "text", "label": "Group Column", "description": "Column to group by for ID reset", "visibleWhen": {"field": "resetOnGroup", "operator": "eq", "value": True}, "order": 5},
]

SCHEMAS["reformat"] = [
    {"name": "targetColumn", "type": "text", "label": "Target Column", "description": "Column to reformat", "validation": {"required": True}, "order": 1},
    {"name": "formatExpression", "type": "textarea", "label": "Format Expression", "description": "Expression defining the new format", "validation": {"required": True}, "order": 2},
    {"name": "outputColumnName", "type": "text", "label": "Output Column Name", "description": "Name for the reformatted output column", "order": 3},
    {"name": "outputDataType", "type": "select", "label": "Output Data Type", "description": "Data type of the output column", "options": [
        {"label": "String", "value": "string"}, {"label": "Number", "value": "number"},
        {"label": "Date", "value": "date"}, {"label": "Boolean", "value": "boolean"}, {"label": "JSON", "value": "json"},
    ], "validation": {"required": True}, "order": 4},
]

# ── Join/Parse Category Schemas ──────────────────────────────────────────────
SCHEMAS["except"] = [
    {"name": "matchMode", "type": "select", "label": "Match Mode", "description": "How to compare rows between inputs", "options": [{"label": "All Columns", "value": "all-columns"}, {"label": "Specific Columns", "value": "specific-columns"}], "defaultValue": "all-columns", "validation": {"required": True}, "order": 1},
    {"name": "comparisonColumns", "type": "multi-select", "label": "Comparison Columns", "description": "Columns to use for comparison", "options": [], "visibleWhen": {"field": "matchMode", "operator": "eq", "value": "specific-columns"}, "order": 2},
    {"name": "distinctOnly", "type": "boolean", "label": "Distinct Only", "description": "Return only distinct rows", "defaultValue": False, "order": 3},
]

SCHEMAS["intersect"] = [
    {"name": "matchMode", "type": "select", "label": "Match Mode", "description": "How to compare rows between inputs", "options": [{"label": "All Columns", "value": "all-columns"}, {"label": "Specific Columns", "value": "specific-columns"}], "defaultValue": "all-columns", "validation": {"required": True}, "order": 1},
    {"name": "comparisonColumns", "type": "multi-select", "label": "Comparison Columns", "description": "Columns to use for comparison", "options": [], "visibleWhen": {"field": "matchMode", "operator": "eq", "value": "specific-columns"}, "order": 2},
    {"name": "distinctOnly", "type": "boolean", "label": "Distinct Only", "description": "Return only distinct rows", "defaultValue": False, "order": 3},
]

SCHEMAS["join"] = [
    {"name": "joinType", "type": "select", "label": "Join Type", "description": "Type of join operation", "options": [
        {"label": "Inner Join", "value": "inner"}, {"label": "Left Join", "value": "left"},
        {"label": "Right Join", "value": "right"}, {"label": "Full Outer Join", "value": "full"}, {"label": "Cross Join", "value": "cross"},
    ], "defaultValue": "inner", "validation": {"required": True}, "order": 1},
    {"name": "leftKey", "type": "text", "label": "Left Key", "description": "Join key from the left input", "validation": {"required": True, "minLength": 1}, "order": 2},
    {"name": "rightKey", "type": "text", "label": "Right Key", "description": "Join key from the right input", "validation": {"required": True, "minLength": 1}, "order": 3},
]

SCHEMAS["union"] = [
    {"name": "unionMode", "type": "select", "label": "Union Mode", "description": "Whether to include all rows or only distinct", "options": [{"label": "All", "value": "all"}, {"label": "Distinct", "value": "distinct"}], "defaultValue": "all", "validation": {"required": True}, "order": 1},
    {"name": "columnAlignment", "type": "select", "label": "Column Alignment", "description": "How to align columns between inputs", "options": [{"label": "By Position", "value": "by-position"}, {"label": "By Name", "value": "by-name"}], "defaultValue": "by-position", "validation": {"required": True}, "order": 2},
    {"name": "fillMissingWithNull", "type": "boolean", "label": "Fill Missing With Null", "description": "Fill missing columns with null values", "defaultValue": True, "order": 3},
]

SCHEMAS["union-by-name"] = [
    {"name": "caseSensitiveMatching", "type": "boolean", "label": "Case-Sensitive Matching", "description": "Match column names with case sensitivity", "defaultValue": False, "order": 1},
    {"name": "missingColumnHandling", "type": "select", "label": "Missing Column Handling", "description": "How to handle columns that exist in one input but not the other", "options": [{"label": "Error", "value": "error"}, {"label": "Fill Null", "value": "fill-null"}, {"label": "Skip", "value": "skip"}], "defaultValue": "fill-null", "validation": {"required": True}, "order": 2},
    {"name": "strictTypeMatching", "type": "boolean", "label": "Strict Type Matching", "description": "Require matching column types", "defaultValue": False, "order": 3},
]

SCHEMAS["regex"] = [
    {"name": "sourceColumn", "type": "text", "label": "Source Column", "description": "Column to apply regex on", "validation": {"required": True}, "order": 1},
    {"name": "regexPattern", "type": "textarea", "label": "Regex Pattern", "description": "Regular expression pattern", "validation": {"required": True}, "order": 2},
    {"name": "captureGroupNames", "type": "text", "label": "Capture Group Names", "description": "Comma-separated names for capture groups", "order": 3},
    {"name": "outputMode", "type": "select", "label": "Output Mode", "description": "How to output regex results", "options": [{"label": "Replace", "value": "replace"}, {"label": "Extract", "value": "extract"}, {"label": "Split", "value": "split"}], "defaultValue": "extract", "validation": {"required": True}, "order": 4},
    {"name": "globalMatch", "type": "boolean", "label": "Global Match", "description": "Match all occurrences", "defaultValue": False, "order": 5},
]

SCHEMAS["text-to-columns"] = [
    {"name": "sourceColumn", "type": "text", "label": "Source Column", "description": "Column containing text to split", "validation": {"required": True}, "order": 1},
    {"name": "delimiter", "type": "text", "label": "Delimiter", "description": "Character or string to split on", "defaultValue": ",", "validation": {"required": True}, "order": 2},
    {"name": "outputColumnCount", "type": "number", "label": "Output Column Count", "description": "Number of output columns to generate", "defaultValue": 2, "validation": {"required": True}, "order": 3},
    {"name": "outputColumnPrefix", "type": "text", "label": "Output Column Prefix", "description": "Prefix for generated column names", "defaultValue": "col_", "order": 4},
    {"name": "trimResults", "type": "boolean", "label": "Trim Results", "description": "Trim whitespace from split values", "defaultValue": True, "order": 5},
]

# ── Logic Category Schemas ───────────────────────────────────────────────────
SCHEMAS["and"] = [
    {"name": "description", "type": "text", "label": "Description", "description": "Description of this And gate", "order": 1},
    {"name": "timeout", "type": "number", "label": "Timeout (seconds)", "description": "Maximum time to wait for all inputs", "defaultValue": 300, "order": 2},
]

SCHEMAS["end-failure"] = [
    {"name": "failureMessage", "type": "textarea", "label": "Failure Message", "description": "Message to display on pipeline failure", "validation": {"required": True}, "order": 1},
    {"name": "errorCode", "type": "text", "label": "Error Code", "description": "Error code for programmatic handling", "order": 2},
]

SCHEMAS["end-success"] = [
    {"name": "successMessage", "type": "text", "label": "Success Message", "description": "Message to display on pipeline success", "order": 1},
    {"name": "sendNotification", "type": "boolean", "label": "Send Notification", "description": "Send notification on completion", "defaultValue": False, "order": 2},
]

SCHEMAS["file-iterator"] = [
    {"name": "sourceLocation", "type": "select", "label": "Source Location", "description": "Where to read files from", "options": SHARED_STORAGE_OPTIONS, "validation": {"required": True}, "order": 1},
    {"name": "filePattern", "type": "text", "label": "File Pattern", "description": "Glob pattern to match files (e.g. *.csv)", "defaultValue": "*", "validation": {"required": True}, "order": 2},
    {"name": "recursive", "type": "boolean", "label": "Recursive", "description": "Search subdirectories", "defaultValue": False, "order": 3},
    {"name": "sortOrder", "type": "select", "label": "Sort Order", "options": [{"label": "Name Ascending", "value": "name-asc"}, {"label": "Name Descending", "value": "name-desc"}, {"label": "Date Ascending", "value": "date-asc"}, {"label": "Date Descending", "value": "date-desc"}], "defaultValue": "name-asc", "order": 4},
]

SCHEMAS["fixed-iterator"] = [
    {"name": "iterations", "type": "number", "label": "Iterations", "description": "Number of times to iterate", "defaultValue": 1, "validation": {"required": True}, "order": 1},
    {"name": "variableName", "type": "text", "label": "Variable Name", "description": "Loop counter variable name", "defaultValue": "i", "order": 2},
]

SCHEMAS["state-table-iterator"] = [
    {"name": "stateTable", "type": "text", "label": "State Table", "description": "Table containing iteration state", "validation": {"required": True}, "order": 1},
    {"name": "stateColumn", "type": "text", "label": "State Column", "description": "Column to track iteration progress", "validation": {"required": True}, "order": 2},
    {"name": "filterCondition", "type": "text", "label": "Filter Condition", "description": "SQL WHERE clause to filter rows", "order": 3},
]

SCHEMAS["if"] = [
    {"name": "condition", "type": "textarea", "label": "Condition", "description": "Boolean expression to evaluate", "validation": {"required": True}, "order": 1},
    {"name": "evaluationMode", "type": "select", "label": "Evaluation Mode", "options": [{"label": "SQL Expression", "value": "sql"}, {"label": "Variable", "value": "variable"}], "defaultValue": "sql", "order": 2},
]

SCHEMAS["loop-iterator"] = [
    {"name": "loopVariable", "type": "text", "label": "Loop Variable", "description": "Variable name for the loop counter", "defaultValue": "loop_index", "validation": {"required": True}, "order": 1},
    {"name": "startValue", "type": "number", "label": "Start Value", "defaultValue": 0, "order": 2},
    {"name": "endValue", "type": "number", "label": "End Value", "defaultValue": 10, "validation": {"required": True}, "order": 3},
    {"name": "stepValue", "type": "number", "label": "Step", "defaultValue": 1, "order": 4},
]

SCHEMAS["or"] = [
    {"name": "description", "type": "text", "label": "Description", "description": "Description of this Or gate", "order": 1},
    {"name": "timeout", "type": "number", "label": "Timeout (seconds)", "description": "Maximum time to wait for any input", "defaultValue": 300, "order": 2},
]

SCHEMAS["retry"] = [
    {"name": "maxRetries", "type": "number", "label": "Max Retries", "description": "Maximum number of retry attempts", "defaultValue": 3, "validation": {"required": True}, "order": 1},
    {"name": "retryDelay", "type": "number", "label": "Retry Delay (seconds)", "description": "Delay between retries", "defaultValue": 5, "order": 2},
    {"name": "backoffMultiplier", "type": "number", "label": "Backoff Multiplier", "description": "Multiplier for exponential backoff", "defaultValue": 2, "order": 3},
    {"name": "retryOn", "type": "select", "label": "Retry On", "options": [{"label": "Any Error", "value": "any"}, {"label": "Timeout", "value": "timeout"}, {"label": "Connection Error", "value": "connection"}], "defaultValue": "any", "order": 4},
]

SCHEMAS["start"] = [
    {"name": "description", "type": "text", "label": "Description", "description": "Description of the pipeline start point", "order": 1},
    {"name": "triggerType", "type": "select", "label": "Trigger Type", "options": [{"label": "Manual", "value": "manual"}, {"label": "Scheduled", "value": "scheduled"}, {"label": "Event", "value": "event"}], "defaultValue": "manual", "order": 2},
]

SCHEMAS["table-iterator"] = [
    {"name": "database", "type": "select", "label": "Database", "options": SHARED_DATABASE_OPTIONS, "validation": {"required": True}, "order": 1},
    {"name": "schema", "type": "select", "label": "Schema", "options": SHARED_SCHEMA_OPTIONS, "validation": {"required": True}, "order": 2},
    {"name": "tableName", "type": "text", "label": "Table", "description": "Table to iterate over", "validation": {"required": True}, "order": 3},
    {"name": "iteratorColumn", "type": "text", "label": "Iterator Column", "description": "Column whose values drive iteration", "validation": {"required": True}, "order": 4},
    {"name": "filterCondition", "type": "text", "label": "Filter Condition", "description": "Optional WHERE clause", "order": 5},
]

# ── Rules Category Schemas ───────────────────────────────────────────────────
SCHEMAS["validation-rule"] = [
    {"name": "ruleName", "type": "text", "label": "Rule Name", "validation": {"required": True}, "order": 1},
    {"name": "targetColumn", "type": "text", "label": "Target Column", "validation": {"required": True}, "order": 2},
    {"name": "validationType", "type": "select", "label": "Validation Type", "options": [
        {"label": "Not Null", "value": "not-null"}, {"label": "Unique", "value": "unique"},
        {"label": "Range", "value": "range"}, {"label": "Regex", "value": "regex"},
        {"label": "Enum", "value": "enum"}, {"label": "Custom SQL", "value": "custom-sql"},
    ], "validation": {"required": True}, "order": 3},
    {"name": "expression", "type": "textarea", "label": "Expression", "description": "Validation expression or allowed values", "order": 4},
    {"name": "onFailure", "type": "select", "label": "On Failure", "options": [
        {"label": "Reject Row", "value": "reject"}, {"label": "Flag Row", "value": "flag"},
        {"label": "Abort", "value": "abort"}, {"label": "Warn", "value": "warn"},
    ], "defaultValue": "reject", "order": 5},
]

SCHEMAS["business-rule"] = [
    {"name": "ruleName", "type": "text", "label": "Rule Name", "validation": {"required": True}, "order": 1},
    {"name": "ruleExpression", "type": "code-editor", "label": "Rule Expression", "description": "SQL or Python expression defining the business rule", "validation": {"required": True}, "order": 2},
    {"name": "severity", "type": "select", "label": "Severity", "options": [
        {"label": "Critical", "value": "critical"}, {"label": "Warning", "value": "warning"}, {"label": "Info", "value": "info"},
    ], "defaultValue": "warning", "order": 3},
    {"name": "onFailure", "type": "select", "label": "On Failure", "options": [
        {"label": "Reject Row", "value": "reject"}, {"label": "Flag Row", "value": "flag"},
        {"label": "Abort", "value": "abort"}, {"label": "Warn", "value": "warn"},
    ], "defaultValue": "flag", "order": 4},
]

SCHEMAS["quality-check"] = [
    {"name": "checkName", "type": "text", "label": "Check Name", "validation": {"required": True}, "order": 1},
    {"name": "checkType", "type": "select", "label": "Check Type", "options": [
        {"label": "Completeness", "value": "completeness"}, {"label": "Accuracy", "value": "accuracy"},
        {"label": "Consistency", "value": "consistency"}, {"label": "Timeliness", "value": "timeliness"},
        {"label": "Uniqueness", "value": "uniqueness"},
    ], "validation": {"required": True}, "order": 2},
    {"name": "threshold", "type": "number", "label": "Threshold (%)", "description": "Minimum acceptable quality score", "defaultValue": 95, "order": 3},
    {"name": "targetColumns", "type": "multi-select", "label": "Target Columns", "options": [], "order": 4},
    {"name": "onFailure", "type": "select", "label": "On Failure", "options": [
        {"label": "Abort", "value": "abort"}, {"label": "Warn", "value": "warn"}, {"label": "Continue", "value": "continue"},
    ], "defaultValue": "warn", "order": 5},
]

SCHEMAS["compliance-rule"] = [
    {"name": "ruleName", "type": "text", "label": "Rule Name", "validation": {"required": True}, "order": 1},
    {"name": "regulation", "type": "select", "label": "Regulation", "options": [
        {"label": "GDPR", "value": "gdpr"}, {"label": "HIPAA", "value": "hipaa"},
        {"label": "SOX", "value": "sox"}, {"label": "PCI-DSS", "value": "pci-dss"}, {"label": "Custom", "value": "custom"},
    ], "validation": {"required": True}, "order": 2},
    {"name": "targetColumns", "type": "multi-select", "label": "Target Columns", "options": [], "order": 3},
    {"name": "complianceExpression", "type": "code-editor", "label": "Compliance Expression", "description": "Expression to check compliance", "validation": {"required": True}, "order": 4},
    {"name": "onFailure", "type": "select", "label": "On Failure", "options": [
        {"label": "Abort", "value": "abort"}, {"label": "Quarantine", "value": "quarantine"}, {"label": "Flag", "value": "flag"},
    ], "defaultValue": "abort", "order": 5},
]

SCHEMAS["schema-validation"] = [
    {"name": "expectedSchema", "type": "code-editor", "label": "Expected Schema", "description": "JSON schema definition to validate against", "validation": {"required": True}, "order": 1},
    {"name": "strictMode", "type": "boolean", "label": "Strict Mode", "description": "Fail on extra columns not in schema", "defaultValue": False, "order": 2},
    {"name": "onFailure", "type": "select", "label": "On Failure", "options": [
        {"label": "Abort", "value": "abort"}, {"label": "Warn", "value": "warn"}, {"label": "Auto-fix", "value": "auto-fix"},
    ], "defaultValue": "abort", "order": 3},
]

SCHEMAS["error-handler"] = [
    {"name": "errorType", "type": "select", "label": "Error Type", "options": [
        {"label": "All Errors", "value": "all"}, {"label": "Data Error", "value": "data"},
        {"label": "Connection Error", "value": "connection"}, {"label": "Timeout", "value": "timeout"},
    ], "defaultValue": "all", "order": 1},
    {"name": "action", "type": "select", "label": "Action", "options": [
        {"label": "Log and Continue", "value": "log-continue"}, {"label": "Retry", "value": "retry"},
        {"label": "Abort Pipeline", "value": "abort"}, {"label": "Route to Error Table", "value": "error-table"},
    ], "validation": {"required": True}, "order": 2},
    {"name": "errorTable", "type": "text", "label": "Error Table", "description": "Table to store error records", "visibleWhen": {"field": "action", "operator": "eq", "value": "error-table"}, "order": 3},
    {"name": "maxErrors", "type": "number", "label": "Max Errors", "description": "Maximum errors before abort", "defaultValue": 100, "order": 4},
]

# ── Custom Node Schemas ──────────────────────────────────────────────────────
SCHEMAS["alter-warehouse"] = [
    {"name": "warehouseName", "type": "text", "label": "Warehouse Name", "validation": {"required": True}, "order": 1},
    {"name": "operation", "type": "select", "label": "Operation", "options": [
        {"label": "Resume", "value": "resume"}, {"label": "Suspend", "value": "suspend"},
        {"label": "Resize", "value": "resize"}, {"label": "Set Properties", "value": "set-properties"},
    ], "validation": {"required": True}, "order": 2},
    {"name": "size", "type": "select", "label": "Size", "options": [
        {"label": "X-Small", "value": "xsmall"}, {"label": "Small", "value": "small"},
        {"label": "Medium", "value": "medium"}, {"label": "Large", "value": "large"},
        {"label": "X-Large", "value": "xlarge"},
    ], "visibleWhen": {"field": "operation", "operator": "eq", "value": "resize"}, "order": 3},
]

SCHEMAS["assert-external-table"] = [
    {"name": "database", "type": "select", "label": "Database", "options": SHARED_DATABASE_OPTIONS, "validation": {"required": True}, "order": 1},
    {"name": "schema", "type": "select", "label": "Schema", "options": SHARED_SCHEMA_OPTIONS, "validation": {"required": True}, "order": 2},
    {"name": "tableName", "type": "text", "label": "Table Name", "validation": {"required": True}, "order": 3},
    {"name": "assertCondition", "type": "textarea", "label": "Assert Condition", "description": "SQL condition that must be true", "validation": {"required": True}, "order": 4},
]

SCHEMAS["assert-state-variables"] = [
    {"name": "variables", "type": "textarea", "label": "Variables", "description": "Comma-separated variable names to assert", "validation": {"required": True}, "order": 1},
    {"name": "assertCondition", "type": "textarea", "label": "Assert Condition", "description": "Expression that must evaluate to true", "validation": {"required": True}, "order": 2},
]

SCHEMAS["assert-table"] = [
    {"name": "database", "type": "select", "label": "Database", "options": SHARED_DATABASE_OPTIONS, "validation": {"required": True}, "order": 1},
    {"name": "schema", "type": "select", "label": "Schema", "options": SHARED_SCHEMA_OPTIONS, "validation": {"required": True}, "order": 2},
    {"name": "tableName", "type": "text", "label": "Table Name", "validation": {"required": True}, "order": 3},
    {"name": "assertType", "type": "select", "label": "Assert Type", "options": [
        {"label": "Row Count", "value": "row-count"}, {"label": "Column Exists", "value": "column-exists"},
        {"label": "Not Empty", "value": "not-empty"}, {"label": "Custom SQL", "value": "custom-sql"},
    ], "validation": {"required": True}, "order": 4},
    {"name": "expression", "type": "textarea", "label": "Expression", "order": 5},
]

SCHEMAS["azure-queue-message"] = [
    {"name": "queueName", "type": "text", "label": "Queue Name", "validation": {"required": True}, "order": 1},
    {"name": "messageBody", "type": "textarea", "label": "Message Body", "validation": {"required": True}, "order": 2},
    {"name": "ttlSeconds", "type": "number", "label": "TTL (seconds)", "defaultValue": 604800, "order": 3},
]

SCHEMAS["cloud-pubsub"] = [
    {"name": "projectId", "type": "text", "label": "Project ID", "validation": {"required": True}, "order": 1},
    {"name": "topicName", "type": "text", "label": "Topic Name", "validation": {"required": True}, "order": 2},
    {"name": "messageBody", "type": "textarea", "label": "Message Body", "validation": {"required": True}, "order": 3},
    {"name": "attributes", "type": "textarea", "label": "Attributes (JSON)", "description": "Key-value attributes as JSON", "order": 4},
]

SCHEMAS["cloudwatch-publish"] = [
    {"name": "namespace", "type": "text", "label": "Namespace", "validation": {"required": True}, "order": 1},
    {"name": "metricName", "type": "text", "label": "Metric Name", "validation": {"required": True}, "order": 2},
    {"name": "value", "type": "text", "label": "Value", "description": "Metric value expression", "validation": {"required": True}, "order": 3},
    {"name": "unit", "type": "select", "label": "Unit", "options": [
        {"label": "Count", "value": "Count"}, {"label": "Seconds", "value": "Seconds"},
        {"label": "Bytes", "value": "Bytes"}, {"label": "Percent", "value": "Percent"}, {"label": "None", "value": "None"},
    ], "defaultValue": "Count", "order": 4},
]

SCHEMAS["create-file-format"] = [
    {"name": "database", "type": "select", "label": "Database", "options": SHARED_DATABASE_OPTIONS, "validation": {"required": True}, "order": 1},
    {"name": "schema", "type": "select", "label": "Schema", "options": SHARED_SCHEMA_OPTIONS, "validation": {"required": True}, "order": 2},
    {"name": "formatName", "type": "text", "label": "Format Name", "validation": {"required": True}, "order": 3},
    {"name": "formatType", "type": "select", "label": "Format Type", "options": [
        {"label": "CSV", "value": "csv"}, {"label": "JSON", "value": "json"},
        {"label": "Parquet", "value": "parquet"}, {"label": "Avro", "value": "avro"}, {"label": "ORC", "value": "orc"},
    ], "validation": {"required": True}, "order": 4},
    {"name": "compression", "type": "select", "label": "Compression", "options": [
        {"label": "Auto", "value": "auto"}, {"label": "GZIP", "value": "gzip"},
        {"label": "Snappy", "value": "snappy"}, {"label": "None", "value": "none"},
    ], "defaultValue": "auto", "order": 5},
    {"name": "ifNotExists", "type": "boolean", "label": "IF NOT EXISTS", "defaultValue": True, "order": 6},
]

SCHEMAS["print-variables"] = [
    {"name": "variables", "type": "textarea", "label": "Variables", "description": "Comma-separated variable names to print", "validation": {"required": True}, "order": 1},
    {"name": "outputFormat", "type": "select", "label": "Output Format", "options": [
        {"label": "Table", "value": "table"}, {"label": "JSON", "value": "json"}, {"label": "Plain Text", "value": "plain"},
    ], "defaultValue": "table", "order": 2},
]

SCHEMAS["python-pushdown"] = [
    {"name": "code", "type": "code-editor", "label": "Python Code", "description": "Python script to execute", "validation": {"required": True}, "order": 1},
    {"name": "inputVariables", "type": "text", "label": "Input Variables", "description": "Comma-separated pipeline variables to pass in", "order": 2},
    {"name": "outputVariable", "type": "text", "label": "Output Variable", "description": "Variable name to store the result", "order": 3},
]

SCHEMAS["run-orchestration"] = [
    {"name": "orchestrationName", "type": "text", "label": "Orchestration Name", "validation": {"required": True}, "order": 1},
    {"name": "waitForCompletion", "type": "boolean", "label": "Wait for Completion", "defaultValue": True, "order": 2},
    {"name": "timeout", "type": "number", "label": "Timeout (seconds)", "defaultValue": 3600, "order": 3},
]

SCHEMAS["run-shared-pipeline"] = [
    {"name": "pipelineName", "type": "text", "label": "Pipeline Name", "validation": {"required": True}, "order": 1},
    {"name": "parameters", "type": "textarea", "label": "Parameters (JSON)", "description": "JSON object of parameters to pass", "order": 2},
    {"name": "waitForCompletion", "type": "boolean", "label": "Wait for Completion", "defaultValue": True, "order": 3},
]

SCHEMAS["run-transformation"] = [
    {"name": "transformationName", "type": "text", "label": "Transformation Name", "validation": {"required": True}, "order": 1},
    {"name": "parameters", "type": "textarea", "label": "Parameters (JSON)", "order": 2},
    {"name": "waitForCompletion", "type": "boolean", "label": "Wait for Completion", "defaultValue": True, "order": 3},
]

SCHEMAS["send-email"] = [
    {"name": "to", "type": "text", "label": "To", "description": "Recipient email addresses (comma-separated)", "validation": {"required": True}, "order": 1},
    {"name": "subject", "type": "text", "label": "Subject", "validation": {"required": True}, "order": 2},
    {"name": "body", "type": "textarea", "label": "Body", "validation": {"required": True}, "order": 3},
    {"name": "attachResults", "type": "boolean", "label": "Attach Results", "description": "Attach pipeline results as CSV", "defaultValue": False, "order": 4},
]

SCHEMAS["sns-message"] = [
    {"name": "topicArn", "type": "text", "label": "Topic ARN", "validation": {"required": True}, "order": 1},
    {"name": "messageBody", "type": "textarea", "label": "Message Body", "validation": {"required": True}, "order": 2},
    {"name": "subject", "type": "text", "label": "Subject", "order": 3},
]

SCHEMAS["sqs-message"] = [
    {"name": "queueUrl", "type": "text", "label": "Queue URL", "validation": {"required": True}, "order": 1},
    {"name": "messageBody", "type": "textarea", "label": "Message Body", "validation": {"required": True}, "order": 2},
    {"name": "delaySeconds", "type": "number", "label": "Delay (seconds)", "defaultValue": 0, "order": 3},
]

SCHEMAS["update-state"] = [
    {"name": "variableName", "type": "text", "label": "Variable Name", "validation": {"required": True}, "order": 1},
    {"name": "expression", "type": "textarea", "label": "Expression", "description": "Value or expression to assign", "validation": {"required": True}, "order": 2},
    {"name": "scope", "type": "select", "label": "Scope", "options": [
        {"label": "Pipeline", "value": "pipeline"}, {"label": "Job", "value": "job"}, {"label": "Global", "value": "global"},
    ], "defaultValue": "pipeline", "order": 3},
]

SCHEMAS["webhook-post"] = [
    {"name": "url", "type": "text", "label": "URL", "validation": {"required": True}, "order": 1},
    {"name": "method", "type": "select", "label": "Method", "options": SHARED_HTTP_METHOD_OPTIONS, "defaultValue": "POST", "order": 2},
    {"name": "headers", "type": "textarea", "label": "Headers (JSON)", "order": 3},
    {"name": "body", "type": "textarea", "label": "Body", "order": 4},
    {"name": "authMethod", "type": "select", "label": "Auth Method", "options": SHARED_AUTH_METHOD_OPTIONS, "order": 5},
]

SCHEMAS["email-report"] = [
    {"name": "to", "type": "text", "label": "To", "validation": {"required": True}, "order": 1},
    {"name": "subject", "type": "text", "label": "Subject", "validation": {"required": True}, "order": 2},
    {"name": "reportFormat", "type": "select", "label": "Report Format", "options": [
        {"label": "PDF", "value": "pdf"}, {"label": "HTML", "value": "html"},
        {"label": "CSV", "value": "csv"}, {"label": "Excel", "value": "excel"},
    ], "defaultValue": "pdf", "order": 3},
    {"name": "includeCharts", "type": "boolean", "label": "Include Charts", "defaultValue": True, "order": 4},
]

SCHEMAS["powerbi-write"] = [
    {"name": "datasetId", "type": "text", "label": "Dataset ID", "validation": {"required": True}, "order": 1},
    {"name": "tableName", "type": "text", "label": "Table Name", "validation": {"required": True}, "order": 2},
    {"name": "writeMode", "type": "select", "label": "Write Mode", "options": SHARED_WRITE_MODE_OPTIONS, "defaultValue": "append", "order": 3},
    {"name": "authMethod", "type": "select", "label": "Auth Method", "options": SHARED_AUTH_METHOD_OPTIONS, "defaultValue": "oauth2", "order": 4},
]

SCHEMAS["tableau-write"] = [
    {"name": "serverUrl", "type": "text", "label": "Server URL", "validation": {"required": True}, "order": 1},
    {"name": "projectName", "type": "text", "label": "Project Name", "validation": {"required": True}, "order": 2},
    {"name": "datasourceName", "type": "text", "label": "Datasource Name", "validation": {"required": True}, "order": 3},
    {"name": "writeMode", "type": "select", "label": "Write Mode", "options": SHARED_WRITE_MODE_OPTIONS, "defaultValue": "overwrite", "order": 4},
    {"name": "authMethod", "type": "select", "label": "Auth Method", "options": SHARED_AUTH_METHOD_OPTIONS, "defaultValue": "service-account", "order": 5},
]

SCHEMAS["visualize"] = [
    {"name": "chartType", "type": "select", "label": "Chart Type", "options": [
        {"label": "Bar", "value": "bar"}, {"label": "Line", "value": "line"},
        {"label": "Pie", "value": "pie"}, {"label": "Scatter", "value": "scatter"}, {"label": "Table", "value": "table"},
    ], "validation": {"required": True}, "order": 1},
    {"name": "xAxis", "type": "text", "label": "X Axis Column", "order": 2},
    {"name": "yAxis", "type": "text", "label": "Y Axis Column", "order": 3},
    {"name": "title", "type": "text", "label": "Chart Title", "order": 4},
]

# ── Semantic Model Schemas ───────────────────────────────────────────────────
SCHEMAS["core-patient-schema"] = [
    {"name": "sourceDatabase", "type": "select", "label": "Source Database", "options": SHARED_DATABASE_OPTIONS, "validation": {"required": True}, "order": 1},
    {"name": "sourceSchema", "type": "select", "label": "Source Schema", "options": SHARED_SCHEMA_OPTIONS, "validation": {"required": True}, "order": 2},
    {"name": "patientIdColumn", "type": "text", "label": "Patient ID Column", "defaultValue": "patient_id", "validation": {"required": True}, "order": 3},
    {"name": "deduplicationStrategy", "type": "select", "label": "Deduplication Strategy", "options": [
        {"label": "Latest Record", "value": "latest"}, {"label": "Most Complete", "value": "most-complete"}, {"label": "Manual Merge", "value": "manual"},
    ], "defaultValue": "latest", "order": 4},
]

SCHEMAS["global-invoice"] = [
    {"name": "sourceDatabase", "type": "select", "label": "Source Database", "options": SHARED_DATABASE_OPTIONS, "validation": {"required": True}, "order": 1},
    {"name": "sourceSchema", "type": "select", "label": "Source Schema", "options": SHARED_SCHEMA_OPTIONS, "validation": {"required": True}, "order": 2},
    {"name": "invoiceIdColumn", "type": "text", "label": "Invoice ID Column", "defaultValue": "invoice_id", "validation": {"required": True}, "order": 3},
    {"name": "currencyHandling", "type": "select", "label": "Currency Handling", "options": [
        {"label": "Convert to Base", "value": "convert"}, {"label": "Keep Original", "value": "keep"}, {"label": "Both", "value": "both"},
    ], "defaultValue": "convert", "order": 4},
]

SCHEMAS["inventory-ledger"] = [
    {"name": "sourceDatabase", "type": "select", "label": "Source Database", "options": SHARED_DATABASE_OPTIONS, "validation": {"required": True}, "order": 1},
    {"name": "sourceSchema", "type": "select", "label": "Source Schema", "options": SHARED_SCHEMA_OPTIONS, "validation": {"required": True}, "order": 2},
    {"name": "skuColumn", "type": "text", "label": "SKU Column", "defaultValue": "sku", "validation": {"required": True}, "order": 3},
    {"name": "valuationMethod", "type": "select", "label": "Valuation Method", "options": [
        {"label": "FIFO", "value": "fifo"}, {"label": "LIFO", "value": "lifo"}, {"label": "Weighted Average", "value": "weighted-avg"},
    ], "defaultValue": "fifo", "order": 4},
]

SCHEMAS["customer-dimension"] = [
    {"name": "sourceDatabase", "type": "select", "label": "Source Database", "options": SHARED_DATABASE_OPTIONS, "validation": {"required": True}, "order": 1},
    {"name": "sourceSchema", "type": "select", "label": "Source Schema", "options": SHARED_SCHEMA_OPTIONS, "validation": {"required": True}, "order": 2},
    {"name": "customerIdColumn", "type": "text", "label": "Customer ID Column", "defaultValue": "customer_id", "validation": {"required": True}, "order": 3},
    {"name": "scdType", "type": "select", "label": "SCD Type", "options": [
        {"label": "Type 1 (Overwrite)", "value": "scd1"}, {"label": "Type 2 (History)", "value": "scd2"}, {"label": "Type 3 (Previous)", "value": "scd3"},
    ], "defaultValue": "scd2", "order": 4},
]

SCHEMAS["sales-fact"] = [
    {"name": "sourceDatabase", "type": "select", "label": "Source Database", "options": SHARED_DATABASE_OPTIONS, "validation": {"required": True}, "order": 1},
    {"name": "sourceSchema", "type": "select", "label": "Source Schema", "options": SHARED_SCHEMA_OPTIONS, "validation": {"required": True}, "order": 2},
    {"name": "transactionIdColumn", "type": "text", "label": "Transaction ID Column", "defaultValue": "transaction_id", "validation": {"required": True}, "order": 3},
    {"name": "granularity", "type": "select", "label": "Granularity", "options": [
        {"label": "Transaction", "value": "transaction"}, {"label": "Daily", "value": "daily"}, {"label": "Monthly", "value": "monthly"},
    ], "defaultValue": "transaction", "order": 4},
]

# ── Domain Model Schemas ─────────────────────────────────────────────────────
SCHEMAS["healthcare"] = [
    {"name": "dataStandard", "type": "select", "label": "Data Standard", "options": [
        {"label": "HL7 FHIR", "value": "fhir"}, {"label": "HL7 v2", "value": "hl7v2"}, {"label": "CDA", "value": "cda"}, {"label": "Custom", "value": "custom"},
    ], "validation": {"required": True}, "order": 1},
    {"name": "complianceMode", "type": "select", "label": "Compliance Mode", "options": [
        {"label": "HIPAA", "value": "hipaa"}, {"label": "GDPR", "value": "gdpr"}, {"label": "Both", "value": "both"},
    ], "defaultValue": "hipaa", "order": 2},
    {"name": "deidentify", "type": "boolean", "label": "De-identify PHI", "defaultValue": True, "order": 3},
]

SCHEMAS["insurance"] = [
    {"name": "dataStandard", "type": "select", "label": "Data Standard", "options": [
        {"label": "ACORD", "value": "acord"}, {"label": "Custom", "value": "custom"},
    ], "validation": {"required": True}, "order": 1},
    {"name": "lineOfBusiness", "type": "select", "label": "Line of Business", "options": [
        {"label": "Property", "value": "property"}, {"label": "Casualty", "value": "casualty"},
        {"label": "Life", "value": "life"}, {"label": "Health", "value": "health"},
    ], "order": 2},
    {"name": "regulatoryRegion", "type": "select", "label": "Regulatory Region", "options": [
        {"label": "US", "value": "us"}, {"label": "EU", "value": "eu"}, {"label": "UK", "value": "uk"}, {"label": "APAC", "value": "apac"},
    ], "order": 3},
]

SCHEMAS["manufacturing"] = [
    {"name": "dataStandard", "type": "select", "label": "Data Standard", "options": [
        {"label": "ISA-95", "value": "isa95"}, {"label": "OPC-UA", "value": "opcua"}, {"label": "Custom", "value": "custom"},
    ], "validation": {"required": True}, "order": 1},
    {"name": "plantId", "type": "text", "label": "Plant ID", "order": 2},
    {"name": "timeGranularity", "type": "select", "label": "Time Granularity", "options": [
        {"label": "Second", "value": "second"}, {"label": "Minute", "value": "minute"},
        {"label": "Hour", "value": "hour"}, {"label": "Shift", "value": "shift"},
    ], "defaultValue": "minute", "order": 3},
]

SCHEMAS["retail"] = [
    {"name": "dataStandard", "type": "select", "label": "Data Standard", "options": [
        {"label": "GS1", "value": "gs1"}, {"label": "Custom", "value": "custom"},
    ], "validation": {"required": True}, "order": 1},
    {"name": "channelType", "type": "select", "label": "Channel Type", "options": [
        {"label": "Online", "value": "online"}, {"label": "In-Store", "value": "in-store"},
        {"label": "Omnichannel", "value": "omnichannel"},
    ], "defaultValue": "omnichannel", "order": 2},
    {"name": "currencyCode", "type": "text", "label": "Currency Code", "defaultValue": "USD", "order": 3},
]

SCHEMAS["finance"] = [
    {"name": "dataStandard", "type": "select", "label": "Data Standard", "options": [
        {"label": "XBRL", "value": "xbrl"}, {"label": "FIX", "value": "fix"}, {"label": "ISO 20022", "value": "iso20022"}, {"label": "Custom", "value": "custom"},
    ], "validation": {"required": True}, "order": 1},
    {"name": "complianceMode", "type": "select", "label": "Compliance Mode", "options": [
        {"label": "SOX", "value": "sox"}, {"label": "Basel III", "value": "basel3"}, {"label": "MiFID II", "value": "mifid2"},
    ], "order": 2},
    {"name": "baseCurrency", "type": "text", "label": "Base Currency", "defaultValue": "USD", "order": 3},
]

SCHEMAS["logistics"] = [
    {"name": "dataStandard", "type": "select", "label": "Data Standard", "options": [
        {"label": "EDI", "value": "edi"}, {"label": "GS1", "value": "gs1"}, {"label": "Custom", "value": "custom"},
    ], "validation": {"required": True}, "order": 1},
    {"name": "trackingGranularity", "type": "select", "label": "Tracking Granularity", "options": [
        {"label": "Shipment", "value": "shipment"}, {"label": "Package", "value": "package"}, {"label": "Item", "value": "item"},
    ], "defaultValue": "shipment", "order": 2},
    {"name": "geoEnabled", "type": "boolean", "label": "Geo-tracking Enabled", "defaultValue": False, "order": 3},
]

SCHEMAS["energy"] = [
    {"name": "dataStandard", "type": "select", "label": "Data Standard", "options": [
        {"label": "CIM", "value": "cim"}, {"label": "Green Button", "value": "green-button"}, {"label": "Custom", "value": "custom"},
    ], "validation": {"required": True}, "order": 1},
    {"name": "meterType", "type": "select", "label": "Meter Type", "options": [
        {"label": "Smart Meter", "value": "smart"}, {"label": "AMI", "value": "ami"}, {"label": "SCADA", "value": "scada"},
    ], "order": 2},
    {"name": "intervalMinutes", "type": "number", "label": "Interval (minutes)", "defaultValue": 15, "order": 3},
]

SCHEMAS["telecommunications"] = [
    {"name": "dataStandard", "type": "select", "label": "Data Standard", "options": [
        {"label": "TM Forum", "value": "tmforum"}, {"label": "3GPP", "value": "3gpp"}, {"label": "Custom", "value": "custom"},
    ], "validation": {"required": True}, "order": 1},
    {"name": "recordType", "type": "select", "label": "Record Type", "options": [
        {"label": "CDR", "value": "cdr"}, {"label": "Network Event", "value": "network-event"}, {"label": "Billing", "value": "billing"},
    ], "order": 2},
    {"name": "aggregationWindow", "type": "select", "label": "Aggregation Window", "options": [
        {"label": "Real-time", "value": "realtime"}, {"label": "Hourly", "value": "hourly"}, {"label": "Daily", "value": "daily"},
    ], "defaultValue": "hourly", "order": 3},
]

# ── Additional Custom Node Schemas ───────────────────────────────────────────
SCHEMAS["condition"] = [
    {"name": "condition", "type": "textarea", "label": "Condition", "description": "SQL expression that evaluates to true/false", "validation": {"required": True}, "order": 1},
    {"name": "trueLabel", "type": "text", "label": "True Label", "defaultValue": "True", "order": 2},
    {"name": "falseLabel", "type": "text", "label": "False Label", "defaultValue": "False", "order": 3},
]

SCHEMAS["directory"] = [
    {"name": "path", "type": "text", "label": "Directory Path", "validation": {"required": True}, "order": 1},
    {"name": "storageType", "type": "select", "label": "Storage Type", "options": SHARED_STORAGE_OPTIONS, "validation": {"required": True}, "order": 2},
    {"name": "recursive", "type": "boolean", "label": "Recursive", "defaultValue": False, "order": 3},
    {"name": "filePattern", "type": "text", "label": "File Pattern", "defaultValue": "*", "order": 4},
]

SCHEMAS["dynamic-input"] = [
    {"name": "sourceQuery", "type": "code-editor", "label": "Source Query", "description": "SQL query that returns the input data", "validation": {"required": True}, "order": 1},
    {"name": "database", "type": "select", "label": "Database", "options": SHARED_DATABASE_OPTIONS, "order": 2},
    {"name": "schema", "type": "select", "label": "Schema", "options": SHARED_SCHEMA_OPTIONS, "order": 3},
]

SCHEMAS["macro"] = [
    {"name": "macroName", "type": "text", "label": "Macro Name", "validation": {"required": True}, "order": 1},
    {"name": "parameters", "type": "textarea", "label": "Parameters (JSON)", "description": "JSON array of parameter definitions", "order": 2},
    {"name": "code", "type": "code-editor", "label": "Macro Code", "description": "SQL or Jinja template code", "validation": {"required": True}, "order": 3},
]

SCHEMAS["pipeline"] = [
    {"name": "pipelineName", "type": "text", "label": "Pipeline Name", "validation": {"required": True}, "order": 1},
    {"name": "parameters", "type": "textarea", "label": "Parameters (JSON)", "order": 2},
    {"name": "waitForCompletion", "type": "boolean", "label": "Wait for Completion", "defaultValue": True, "order": 3},
    {"name": "onFailure", "type": "select", "label": "On Failure", "options": [
        {"label": "Abort", "value": "abort"}, {"label": "Continue", "value": "continue"}, {"label": "Retry", "value": "retry"},
    ], "defaultValue": "abort", "order": 4},
]

SCHEMAS["rest-api"] = [
    {"name": "url", "type": "text", "label": "URL", "validation": {"required": True}, "order": 1},
    {"name": "method", "type": "select", "label": "Method", "options": SHARED_HTTP_METHOD_OPTIONS, "defaultValue": "GET", "validation": {"required": True}, "order": 2},
    {"name": "headers", "type": "textarea", "label": "Headers (JSON)", "order": 3},
    {"name": "body", "type": "textarea", "label": "Request Body", "order": 4},
    {"name": "authMethod", "type": "select", "label": "Auth Method", "options": SHARED_AUTH_METHOD_OPTIONS, "order": 5},
    {"name": "pagination", "type": "select", "label": "Pagination", "options": [
        {"label": "None", "value": "none"}, {"label": "Offset", "value": "offset"},
        {"label": "Cursor", "value": "cursor"}, {"label": "Link Header", "value": "link-header"},
    ], "defaultValue": "none", "order": 6},
]

SCHEMAS["run-stored-procedure"] = [
    {"name": "database", "type": "select", "label": "Database", "options": SHARED_DATABASE_OPTIONS, "validation": {"required": True}, "order": 1},
    {"name": "schema", "type": "select", "label": "Schema", "options": SHARED_SCHEMA_OPTIONS, "validation": {"required": True}, "order": 2},
    {"name": "procedureName", "type": "text", "label": "Procedure Name", "validation": {"required": True}, "order": 3},
    {"name": "parameters", "type": "textarea", "label": "Parameters (JSON)", "description": "JSON array of parameter values", "order": 4},
]

SCHEMAS["script"] = [
    {"name": "language", "type": "select", "label": "Language", "options": [
        {"label": "SQL", "value": "sql"}, {"label": "Python", "value": "python"}, {"label": "JavaScript", "value": "javascript"},
    ], "defaultValue": "sql", "validation": {"required": True}, "order": 1},
    {"name": "code", "type": "code-editor", "label": "Code", "validation": {"required": True}, "order": 2},
    {"name": "timeout", "type": "number", "label": "Timeout (seconds)", "defaultValue": 300, "order": 3},
]

SCHEMAS["sql-statement"] = [
    {"name": "database", "type": "select", "label": "Database", "options": SHARED_DATABASE_OPTIONS, "order": 1},
    {"name": "schema", "type": "select", "label": "Schema", "options": SHARED_SCHEMA_OPTIONS, "order": 2},
    {"name": "code", "type": "code-editor", "label": "SQL Statement", "validation": {"required": True}, "order": 3},
]

SCHEMAS["todo"] = [
    {"name": "description", "type": "textarea", "label": "Description", "description": "What needs to be done", "validation": {"required": True}, "order": 1},
    {"name": "assignee", "type": "text", "label": "Assignee", "order": 2},
    {"name": "priority", "type": "select", "label": "Priority", "options": [
        {"label": "Low", "value": "low"}, {"label": "Medium", "value": "medium"}, {"label": "High", "value": "high"},
    ], "defaultValue": "medium", "order": 3},
]

# ── Transform-pipeline subtypes not yet covered ─────────────────────────────
SCHEMAS["rename-columns"] = [
    {"name": "renameRules", "type": "rules-table", "label": "Rename Rules",
     "description": "Define column rename mappings",
     "tableColumns": [
         {"key": "oldName", "label": "Current Name", "type": "select", "useUpstreamColumns": True, "placeholder": "Select column"},
         {"key": "newName", "label": "New Name", "type": "text", "placeholder": "Enter new name"},
     ], "validation": {"required": True}, "order": 1},
]

SCHEMAS["type-cast"] = [
    {"name": "castRules", "type": "rules-table", "label": "Type Cast Rules",
     "description": "Define type casting for columns",
     "tableColumns": [
         {"key": "column", "label": "Column", "type": "select", "useUpstreamColumns": True, "placeholder": "Select column"},
         {"key": "targetType", "label": "Target Type", "type": "select", "options": [
             {"label": "VARCHAR", "value": "VARCHAR"}, {"label": "INTEGER", "value": "INTEGER"},
             {"label": "DECIMAL", "value": "DECIMAL"}, {"label": "BOOLEAN", "value": "BOOLEAN"},
             {"label": "DATE", "value": "DATE"}, {"label": "TIMESTAMP", "value": "TIMESTAMP"},
             {"label": "FLOAT", "value": "FLOAT"}, {"label": "BIGINT", "value": "BIGINT"},
         ], "placeholder": "Select type"},
     ], "validation": {"required": True}, "order": 1},
]

SCHEMAS["pivot"] = [
    {"name": "pivotColumn", "type": "text", "label": "Pivot Column", "description": "Column whose values become new columns", "validation": {"required": True}, "order": 1},
    {"name": "valueColumn", "type": "text", "label": "Value Column", "description": "Column containing the values to aggregate", "validation": {"required": True}, "order": 2},
    {"name": "aggregateFunction", "type": "select", "label": "Aggregate Function", "options": SHARED_AGGREGATE_FUNCTION_OPTIONS, "defaultValue": "SUM", "validation": {"required": True}, "order": 3},
    {"name": "groupByColumns", "type": "multi-select", "label": "Group By Columns", "options": [], "order": 4},
]

SCHEMAS["unpivot"] = [
    {"name": "valueColumns", "type": "multi-select", "label": "Value Columns", "description": "Columns to unpivot into rows", "options": [], "validation": {"required": True}, "order": 1},
    {"name": "nameColumn", "type": "text", "label": "Name Column", "description": "Name for the new column holding original column names", "defaultValue": "attribute", "validation": {"required": True}, "order": 2},
    {"name": "valueColumn", "type": "text", "label": "Value Column", "description": "Name for the new column holding values", "defaultValue": "value", "validation": {"required": True}, "order": 3},
]

# ── Standalone node schemas (mapping, table-input, etc.) ─────────────────────
# These are defined directly in the output JSON and not derived from SCHEMAS.
# We store them here so the generator can include them.
SCHEMAS["mapping"] = [
    {"name": "sourceSchema", "type": "select", "label": "Source Schema", "description": "Select the source table to map columns from", "options": [], "validation": {"required": True}, "order": 1},
    {"name": "targetSchema", "type": "select", "label": "Target Schema", "description": "Select the target table to map columns to", "options": [], "validation": {"required": True}, "order": 2},
    {"name": "mappings", "type": "key-value-list", "label": "Column Mappings", "description": "1-to-1 column mappings from source to target", "validation": {}, "order": 3},
]

SCHEMAS["table-input"] = [
    {"name": "preview_sql", "type": "toggle", "label": "Preview SQL", "description": "Show generated SQL without executing", "defaultValue": False, "order": 1},
    {"name": "database", "type": "select", "label": "Database", "description": "Runtime database name", "placeholder": "Environment Default", "defaultValue": "", "options": [], "disabled": True, "order": 2},
    {"name": "schema", "type": "select", "label": "Schema", "description": "Runtime schema name", "placeholder": "Environment Default", "defaultValue": "", "options": [], "order": 3},
    {"name": "table", "type": "select", "label": "Target Table", "description": "Table to select data from", "options": [], "validation": {"required": True}, "order": 4},
    {"name": "columns", "type": "text", "label": "Column Names", "description": "Comma-separated column names (leave empty for SELECT *)", "defaultValue": "", "order": 5},
    {"name": "time_offset", "type": "text", "label": "Time Offset", "description": "Optional time offset for incremental loads", "defaultValue": "", "validation": {"required": False}, "order": 6},
]

SCHEMAS["multi-table-input"] = [
    {"name": "preview_sql", "type": "toggle", "label": "Preview SQL", "description": "Show generated SQL without executing", "defaultValue": False, "order": 1},
    {"name": "database", "type": "select", "label": "Database", "description": "Runtime database name", "placeholder": "Environment Default", "defaultValue": "", "options": [], "disabled": True, "order": 2},
    {"name": "schema", "type": "select", "label": "Schema", "description": "Runtime schema name", "placeholder": "Environment Default", "defaultValue": "", "options": [], "order": 3},
    {"name": "pattern_type", "type": "select", "label": "Pattern Type", "description": "Method for matching table names", "defaultValue": "like", "options": [{"label": "Like", "value": "like"}, {"label": "Regex", "value": "regex"}, {"label": "Prefix", "value": "prefix"}], "order": 4},
    {"name": "pattern", "type": "text", "label": "Pattern", "description": "Table name matching expression (e.g. SALES_%)", "validation": {"required": True}, "order": 5},
    {"name": "cast_types", "type": "select", "label": "Cast Types", "description": "Cast all columns to VARCHAR for union compatibility", "defaultValue": "no", "options": [{"label": "No", "value": "no"}, {"label": "Yes", "value": "yes"}], "order": 6},
    {"name": "add_source_table", "type": "select", "label": "Add Source Table", "description": "Include a column identifying the bridge table name", "defaultValue": "no", "options": [{"label": "No", "value": "no"}, {"label": "Yes", "value": "yes"}], "order": 7},
    {"name": "columns", "type": "text", "label": "Columns", "description": "Comma-separated column names (leave empty for SELECT *)", "defaultValue": "", "order": 8},
]

SCHEMAS["table-output"] = [
    {"name": "preview_sql", "type": "toggle", "label": "Preview SQL", "description": "Show generated SQL without executing", "defaultValue": False, "order": 1},
    {"name": "warehouse", "type": "select", "label": "Warehouse", "description": "Compute warehouse to use", "placeholder": "Environment Default", "defaultValue": "", "options": [], "order": 2},
    {"name": "database", "type": "select", "label": "Database", "description": "Target database", "placeholder": "Environment Default", "defaultValue": "", "options": [], "disabled": True, "order": 3},
    {"name": "schema", "type": "select", "label": "Schema", "description": "Target schema", "placeholder": "Environment Default", "defaultValue": "", "options": [], "order": 4},
    {"name": "table", "type": "select", "label": "Target Table", "description": "Table to write data into", "options": [], "validation": {"required": True}, "order": 5},
    {"name": "fix_data_types", "type": "select", "label": "Fix data type mismatches", "description": "Automatically cast source columns to match target schema", "defaultValue": "no", "options": [{"label": "No", "value": "no"}, {"label": "Yes", "value": "yes"}], "order": 6},
    {"name": "column_mapping", "type": "text", "label": "Column mapping", "description": "Map source columns to target columns (leave empty for auto-map)", "defaultValue": "", "order": 7},
    {"name": "order_by", "type": "text", "label": "Order by", "description": "Optional ORDER BY clause for the INSERT SELECT", "defaultValue": "", "validation": {"required": False}, "order": 8},
    {"name": "write_mode", "type": "select", "label": "Write mode", "description": "Append rows or truncate table first", "defaultValue": "append", "options": [{"label": "Append", "value": "append"}, {"label": "Truncate", "value": "truncate"}], "order": 9},
]

SCHEMAS["rewrite-table"] = [
    {"name": "preview_sql", "type": "toggle", "label": "Preview SQL", "description": "Show generated SQL without executing", "defaultValue": False, "order": 1},
    {"name": "warehouse", "type": "select", "label": "Warehouse", "description": "Compute warehouse to use", "placeholder": "Environment Default", "defaultValue": "", "options": [], "order": 2},
    {"name": "database", "type": "select", "label": "Database", "description": "Target database", "placeholder": "Environment Default", "defaultValue": "", "options": [], "disabled": True, "order": 3},
    {"name": "schema", "type": "select", "label": "Schema", "description": "Target schema", "placeholder": "Environment Default", "defaultValue": "", "options": [], "order": 4},
    {"name": "table", "type": "text", "label": "Target table", "description": "Table name to create or replace", "validation": {"required": True}, "order": 5},
    {"name": "order_by", "type": "text", "label": "Order by", "description": "Optional ORDER BY clause", "defaultValue": "", "validation": {"required": False}, "order": 6},
]

SCHEMAS["table-update"] = [
    {"name": "preview_sql", "type": "toggle", "label": "Preview SQL", "description": "Show generated SQL without executing", "defaultValue": False, "order": 1},
    {"name": "warehouse", "type": "select", "label": "Warehouse", "description": "Compute warehouse to use", "placeholder": "Environment Default", "defaultValue": "", "options": [], "order": 2},
    {"name": "database", "type": "select", "label": "Database", "description": "Target database", "placeholder": "Environment Default", "defaultValue": "", "options": [], "disabled": True, "order": 3},
    {"name": "schema", "type": "select", "label": "Schema", "description": "Target schema", "placeholder": "Environment Default", "defaultValue": "", "options": [], "order": 4},
    {"name": "table", "type": "select", "label": "Target table", "description": "Table to merge/update into", "options": [], "validation": {"required": True}, "order": 5},
    {"name": "target_alias", "type": "text", "label": "Target alias", "description": "Alias for the target table in the MERGE statement", "defaultValue": "target", "order": 6},
    {"name": "source_alias", "type": "text", "label": "Source alias", "description": "Alias for the source data in the MERGE statement", "defaultValue": "input", "order": 7},
    {"name": "join_expression", "type": "text", "label": "Join expression", "description": "ON condition for MERGE (e.g. target.id = input.id)", "validation": {"required": True}, "order": 8},
    {"name": "when_matched", "type": "text", "label": "When matched", "description": "Optional additional WHEN MATCHED condition", "defaultValue": "", "validation": {"required": False}, "order": 9},
    {"name": "update_mapping", "type": "text", "label": "Update mapping", "description": "SET clause for matched rows (e.g. target.name = input.name)", "validation": {"required": True}, "order": 10},
    {"name": "include_not_matched", "type": "select", "label": "Include not matched", "description": "Insert rows from source that have no match in target", "defaultValue": "no", "options": [{"label": "No", "value": "no"}, {"label": "Yes", "value": "yes"}], "order": 11},
]

SCHEMAS["s3-load"] = [
    {"name": "credentialId", "type": "select", "label": "Cloud Credential", "description": "AWS credential for S3 access", "options": [], "validation": {"required": True}, "order": 1},
    {"name": "stageName", "type": "text", "label": "Stage Name", "description": "Snowflake external stage name", "validation": {"required": True}, "order": 2},
    {"name": "s3Prefix", "type": "text", "label": "S3 Object Prefix", "description": "Path prefix within the stage", "defaultValue": "", "order": 3},
    {"name": "pattern", "type": "text", "label": "Pattern", "description": "Regex pattern to filter files", "defaultValue": "", "order": 4},
    {"name": "warehouse", "type": "select", "label": "Warehouse", "description": "Compute warehouse to use", "placeholder": "Environment Default", "defaultValue": "", "options": [], "order": 5},
    {"name": "database", "type": "select", "label": "Database", "description": "Target database", "placeholder": "Environment Default", "defaultValue": "", "options": [], "order": 6},
    {"name": "schema", "type": "select", "label": "Schema", "description": "Target schema", "placeholder": "Environment Default", "defaultValue": "", "options": [], "order": 7},
    {"name": "targetTable", "type": "text", "label": "Target Table", "description": "Table to load data into", "validation": {"required": True}, "order": 8},
    {"name": "loadColumns", "type": "text", "label": "Load Columns", "description": "Comma-separated list of columns to load into", "defaultValue": "", "order": 9},
    {"name": "fileType", "type": "select", "label": "File Type", "description": "Source file format", "defaultValue": "CSV", "options": [
        {"label": "CSV", "value": "CSV"}, {"label": "JSON", "value": "JSON"}, {"label": "AVRO", "value": "AVRO"},
        {"label": "ORC", "value": "ORC"}, {"label": "PARQUET", "value": "PARQUET"}, {"label": "XML", "value": "XML"},
    ], "order": 10},
    {"name": "compression", "type": "text", "label": "Compression", "description": "File compression type (e.g. GZIP, BZIP2, AUTO)", "defaultValue": "", "order": 11},
    {"name": "onError", "type": "select", "label": "On Error", "description": "Error handling behavior", "defaultValue": "", "options": [
        {"label": "Continue", "value": "CONTINUE"}, {"label": "Skip File", "value": "SKIP_FILE"}, {"label": "Abort Statement", "value": "ABORT_STATEMENT"},
    ], "order": 12},
    {"name": "purge", "type": "toggle", "label": "Purge Files", "description": "Delete files from stage after successful load", "defaultValue": False, "order": 13},
    {"name": "truncateColumns", "type": "toggle", "label": "Truncate Columns", "description": "Truncate values that exceed column length", "defaultValue": False, "order": 14},
    {"name": "force", "type": "toggle", "label": "Force Load", "description": "Force load even if files were previously loaded", "defaultValue": False, "order": 15},
]


# ══════════════════════════════════════════════════════════════════════════════
# OUTPUT GENERATION
# ══════════════════════════════════════════════════════════════════════════════

def get_schema_key(node_type: str) -> str:
    """
    Determine the schema lookup key for a given node_type.
    
    Rules:
    - source-table:* nodes all share "source-table"
    - transform-pipeline:* nodes share "transform-pipeline" BUT also have
      subtype-specific fields, so we check subtype first
    - ddl:* uses the subtype (e.g. "create-table")
    - transaction:* uses the subtype (e.g. "begin")
    - transform:* uses the subtype (e.g. "data-cleansing")
    - join:* uses the subtype (e.g. "join")
    - logic:* uses the subtype (e.g. "and")
    - rules:* uses the subtype (e.g. "validation-rule")
    - custom:* uses the subtype (e.g. "alter-warehouse")
    - semantic-model:* uses the subtype (e.g. "core-patient-schema")
    - domain-model:* uses the subtype (e.g. "healthcare")
    - Standalone nodes (mapping, table-input, etc.) use the full node_type
    """
    if ":" in node_type:
        prefix, subtype = node_type.split(":", 1)
        if prefix == "source-table":
            return "source-table"
        elif prefix == "transform-pipeline":
            # Check if subtype has its own schema, otherwise use shared
            if subtype in SCHEMAS:
                return subtype
            return "transform-pipeline"
        else:
            return subtype
    else:
        return node_type


def build_output():
    """Build the final list of {node_type, fields} objects."""
    output = []
    missing = []

    for node_def in node_defs:
        nt = node_def["node_type"]
        key = get_schema_key(nt)

        if key in SCHEMAS:
            output.append({"node_type": nt, "fields": SCHEMAS[key]})
        else:
            missing.append(nt)
            # Still include with empty fields so the frontend doesn't break
            output.append({"node_type": nt, "fields": []})

    if missing:
        print(f"WARNING: {len(missing)} node types have no schema defined:")
        for m in missing:
            print(f"  - {m}")

    return output


result = build_output()

with open(OUTPUT_FILE, "w") as f:
    json.dump(result, f, indent=2)

print(f"Generated {OUTPUT_FILE}")
print(f"Total entries: {len(result)}")
