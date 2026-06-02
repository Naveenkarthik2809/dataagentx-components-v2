"""
Code Generator Service — Python port of frontend template-engine.ts.

Resolves node config into placeholder values, fetches matching templates
from the code_templates table, interpolates them, and returns a LanguageMap
with generated code in SQL, Python, YAML, JSON, and SnowSQL.
"""

import re
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.data import CodeTemplate
from app.schemas.code_generation import CodeGenerationRequest

LANGUAGES = ("sql", "python", "yaml", "json", "snowsql")

# Execution languages — used at runtime for language-specific code generation.
# Maps runtime language identifiers to template language keys.
EXECUTION_LANGUAGE_MAP: dict[str, str] = {
    "sql": "sql",
    "snowsql": "snowsql",
    "python_snowpark": "snowpark",
    "python_pyspark": "python",
    "python": "python",
    "java": "sql",
    "scala": "sql",
}


# ── Template Key Resolution ──────────────────────────────────────────────────

def get_template_key(node_type: str, node_label: str, config: dict[str, Any]) -> str:
    """Map node_type + config/label to a template key."""
    label_key = re.sub(r"\s+", "", node_label.lower())

    if node_type == "transform":
        transform_type = config.get("transformType", "")
        transform_map = {
            "deduplication": "dedup",
            "type-casting": "typecast",
            "null-handling": "null",
            "data-validation": "validate",
            "standardization": "standardize",
            "pii-masking": "pii",
            "filter": "filter",
            "join": "join",
            "aggregate": "aggregate",
            "custom-expression": "custom",
        }
        if transform_type and transform_type in transform_map:
            return transform_map[transform_type]
        prepare_map = {
            "datacleansing": "prepare_cleansing",
            "datamasking": "prepare_masking",
            "deduplicate": "prepare_deduplicate",
            "filter": "prepare_filter",
            "findduplicates": "prepare_find_duplicates",
            "generaterows": "prepare_generate_rows",
            "limit": "prepare_limit",
            "multicolumnedit": "prepare_multi_column_edit",
            "multicolumnrename": "prepare_multi_column_rename",
            "orderby": "prepare_order_by",
            "recordid": "prepare_record_id",
            "reformat": "prepare_reformat",
        }
        join_parse_map = {
            "except": "join_except",
            "intersect": "join_intersect",
            "union": "join_union",
            "unionbyname": "join_union_by_name",
            "regex": "join_regex",
            "texttocolumns": "join_text_to_columns",
        }
        if label_key in prepare_map:
            return prepare_map[label_key]
        if label_key in join_parse_map:
            return join_parse_map[label_key]
        return "custom"

    if node_type == "transform-pipeline":
        transform_type = config.get("transformType", "custom")
        tp_map = {
            "deduplication": "dedup",
            "null-handling": "null",
            "pii-masking": "pii",
            "aggregate": "aggregate",
            "filter": "filter",
            "type-casting": "typecast",
            "data-validation": "validate",
            "pivot": "tp_pivot",
            "unpivot": "tp_unpivot",
        }
        return tp_map.get(transform_type, "transform_pipeline")

    if node_type == "ddl":
        subtype = config.get("subtype", "sql-script")
        ddl_map = {
            "create-table": "ddl_create_table",
            "alter-table": "ddl_alter_table",
            "drop-table": "ddl_drop_table",
            "truncate-table": "ddl_truncate",
            "sql-script": "ddl_sql_script",
            "create-external-table": "ddl_create_external_table",
            "create-stream": "ddl_create_stream",
            "delete-tables": "ddl_delete_tables",
            "refresh-external-table": "ddl_refresh_external_table",
        }
        return ddl_map.get(subtype, "ddl_sql_script")

    if node_type == "transaction":
        subtype = config.get("subtype", "begin")
        txn_map = {
            "begin": "transaction_begin",
            "commit": "transaction_commit",
            "rollback": "transaction_rollback",
        }
        return txn_map.get(subtype, "transaction_begin")

    if node_type == "logic":
        logic_label_map = {
            "and": "logic_and",
            "or": "logic_or",
            "if": "logic_if",
            "end failure": "logic_end_failure",
            "end success": "logic_end_success",
            "file iterator": "logic_file_iterator",
            "fixed iterator": "logic_fixed_iterator",
            "grid iterator": "logic_grid_iterator",
            "loop iterator": "logic_loop_iterator",
            "retry": "logic_retry",
            "start": "logic_start",
            "table iterator": "logic_table_iterator",
        }
        return logic_label_map.get(node_label.lower(), "logic")

    if node_type == "custom":
        action = config.get("action", "")
        action_map = {
            "run-transformation": "action_run_transformation",
            "run-orchestration": "action_run_orchestration",
            "send-email": "action_send_email",
            "webhook-post": "action_webhook",
            "python-pushdown": "action_python_pushdown",
            "sns-message": "action_sns",
            "sqs-message": "action_sqs",
            "azure-queue-message": "action_azure_queue",
            "cloud-pubsub": "action_pubsub",
            "cloudwatch-publish": "action_cloudwatch",
            "alter-warehouse": "action_alter_warehouse",
            "create-file-format": "action_create_file_format",
            "print-variables": "action_print_variables",
            "update-scalar": "action_update_scalar",
            "powerbi-write": "action_powerbi",
            "tableau-write": "action_tableau",
            "visualize": "action_visualize",
            "email": "action_send_email",
        }
        if action and action in action_map:
            return action_map[action]
        return "custom"

    simple_map = {
        "join": "join",
        "merge": "merge",
        "filter": "filter",
        "aggregate": "aggregate",
        "rules": "rules",
        "import": "import",
        "destination": "destination",
        "virtual-object": "virtual_object",
        "test": "test",
        "snapshot": "snapshot",
        "exposure": "exposure",
        "model": "model",
        "semantic-model": "semantic_model",
        "domain-model": "domain_model",
        # Destination node types
        "table-output": "table_output",
        "rewrite-table": "rewrite_table",
        "table-update": "table_update",
        # Bridge input node types (resolved via connector like source nodes)
        "table-input": "table_input",
        "multi-table-input": "table_input",
        # S3 Load node
        "s3-load": "s3_load",
    }
    if node_type in simple_map:
        return simple_map[node_type]

    if node_type in ("source", "source-table"):
        connector = config.get("connector", "generic")
        # Normalise connector name: spaces and hyphens → underscores
        key = re.sub(r"[\s\-]+", "_", connector.lower())
        return f"source_{key}"

    return "custom"


# ── Placeholder Resolution ───────────────────────────────────────────────────

def _str(val: Any, default: str = "") -> str:
    return str(val) if val is not None else default


def build_placeholders(node_type: str, node_label: str, config: dict[str, Any], language: str = "sql") -> dict[str, str]:
    """Build the full placeholder map from node config — port of buildPlaceholders().

    Args:
        node_type: The pipeline node type.
        node_label: Human-readable node label.
        config: The node's UI configuration dict.
        language: Target language for expression generation
                  (sql, python_snowpark, python_pyspark, python).
                  Defaults to "sql" for backward compatibility.
    """
    from app.services.pipelines.condition_builder import ConditionBuilder

    cb = ConditionBuilder(language)

    # For "transform" nodes sub-config is nested under transformConfig
    tc: dict[str, Any] = (
        config.get("transformConfig", {}) or {}
        if node_type == "transform" and config.get("transformConfig")
        else config
    )

    label_snake = re.sub(r"[^a-z0-9_]", "", node_label.lower().replace(" ", "_"))
    table_default = node_label.lower().replace(" ", "_")

    ph: dict[str, str] = {
        "label": node_label,
        "label_snake": label_snake,
        "label_snake_sql": label_snake,
        "schema": _str(config.get("schema"), "public"),
        "schema_sql": _str(config.get("schema"), "public"),
        "schema_py": _str(config.get("schema"), "public"),
        "table_name": _str(config.get("table"), table_default),
        "table_name_sql": _str(config.get("table"), table_default),
        "table_name_py": _str(config.get("table"), table_default),
        "connector": _str(config.get("connector"), "generic"),
        "connector_label": node_label,
    }

    # Source connector-specific
    ph["bucket_name"] = _str(tc.get("bucket"), "my-bucket")
    ph["file_path"] = _str(tc.get("path") or tc.get("filePath"), "data/input.csv")
    ph["container_name"] = _str(tc.get("container"), "my-container")
    ph["sftp_host"] = _str(tc.get("host"), "sftp.example.com")
    ph["kafka_topic"] = _str(tc.get("topic"), "pipeline-events")
    ph["kinesis_stream"] = _str(tc.get("stream"), "my-stream")
    ph["api_endpoint"] = _str(tc.get("endpoint") or tc.get("url"), "https://api.example.com/data")

    # All columns
    columns: list = config.get("columns") or []
    # Handle both formats: list of dicts [{"name": "col"}] and list of strings ["col"]
    if columns and isinstance(columns[0], dict):
        all_col_names = ", ".join(c["name"] for c in columns) if columns else "*"
    elif columns and isinstance(columns[0], str):
        all_col_names = ", ".join(columns)
    else:
        all_col_names = "*"
    ph["all_columns_sql"] = all_col_names

    # Dedup — frontend sends deduplicationRules (array) or legacy keyColumns/keepStrategy/orderByColumn
    dedup_rules = tc.get("deduplicationRules") or []
    key_cols_raw = tc.get("keyColumns") or []
    if dedup_rules and isinstance(dedup_rules, list) and len(dedup_rules) > 0 and isinstance(dedup_rules[0], dict):
        # New format: [{keyColumn, keepStrategy, orderByColumn}, ...]
        key_cols_raw = [r.get("keyColumn", "") for r in dedup_rules if r.get("keyColumn")]
        keep_rule = _str(dedup_rules[0].get("keepStrategy"), "first")
        order_by = _str(dedup_rules[0].get("orderByColumn"), key_cols_raw[0] if key_cols_raw else "id")
    elif isinstance(key_cols_raw, list) and key_cols_raw:
        keep_rule = _str(tc.get("keepStrategy"), "first")
        order_by = _str(tc.get("orderByColumn") or tc.get("orderBy"), str(key_cols_raw[0]))
    else:
        key_col_single = _str(tc.get("column"), "id")
        key_cols_raw = [key_col_single]
        keep_rule = _str(tc.get("keepStrategy"), "first")
        order_by = _str(tc.get("orderByColumn") or tc.get("orderBy"), key_col_single)

    if key_cols_raw:
        key_col_single = str(key_cols_raw[0])
        key_col = ", ".join(f'"{c}"' for c in key_cols_raw)
    else:
        key_col_single = "id"
        key_col = '"id"'
    ph["key_columns_sql"] = key_col
    ph["key_columns_py"] = f'"{key_col_single}"'
    ph["key_columns_json"] = f'"{key_col_single}"'
    ph["key_columns_yaml"] = f"- {key_col_single}"
    ph["keep_rule"] = keep_rule
    ph["dedup_order_sql"] = f'"{order_by}" {"DESC" if keep_rule == "last" else "ASC"}'
    ph["dedup_order_yaml"] = order_by
    ph["dedup_order"] = order_by

    # Typecast
    cast_col = _str(tc.get("column"), "value")
    to_type = _str(tc.get("toType"), "VARCHAR")
    ph["typecast_select_sql"] = f"CAST({cast_col} AS {to_type}) AS {cast_col}_casted, *"
    ph["typecast_select_snowsql"] = f"TRY_CAST({cast_col} AS {to_type}) AS {cast_col}_casted, *"
    ph["typecast_rules_py"] = f'("{cast_col}", "{to_type.lower()}")'
    ph["typecast_rules_json"] = f'{{"column": "{cast_col}", "type": "{to_type}"}}'
    ph["typecast_rules_yaml"] = f"- column: {cast_col}\n          type: {to_type}"

    # Null handling — frontend sends nullHandlingRules (array) or legacy nullColumns/nullStrategy/staticValue
    null_rules = tc.get("nullHandlingRules") or []
    null_cols_raw = tc.get("nullColumns") or []
    if null_rules and isinstance(null_rules, list) and len(null_rules) > 0 and isinstance(null_rules[0], dict):
        # New format: [{column, strategy, fillValue}, ...]
        _null_target_cols = [r.get("column", "") for r in null_rules if r.get("column")]
        null_col = _null_target_cols[0] if _null_target_cols else "value"
        # Use the first rule's strategy as the primary strategy
        _null_strategy_raw = _str(null_rules[0].get("strategy"), "static_value")
        static_value = _str(null_rules[0].get("fillValue"), "0") or "0"
    elif isinstance(null_cols_raw, list) and null_cols_raw:
        null_col = str(null_cols_raw[0])
        _null_target_cols = null_cols_raw
        _null_strategy_raw = _str(tc.get("nullStrategy") or tc.get("strategy"), "static")
        static_value = _str(tc.get("staticValue"), "0") or "0"
    else:
        null_col = _str(tc.get("column"), "value")
        _null_target_cols = [null_col]
        _null_strategy_raw = _str(tc.get("nullStrategy") or tc.get("strategy"), "static")
        static_value = _str(tc.get("staticValue"), "0") or "0"

    _null_label_map = {
        "drop row": "drop", "drop rows": "drop", "droprow": "drop", "drop_row": "drop",
        "fill": "static", "fill value": "static", "static value": "static", "static_value": "static",
        "forward fill": "forward_fill", "forwardfill": "forward_fill",
        "backward fill": "backward_fill", "backwardfill": "backward_fill",
        "mean": "mean", "median": "median",
    }
    null_strategy = _null_label_map.get(_null_strategy_raw.lower(), _null_strategy_raw)

    if not _null_target_cols:
        _null_target_cols = [null_col]

    # For multi-rule null handling, build per-column expressions
    if null_rules and isinstance(null_rules, list) and len(null_rules) > 0 and isinstance(null_rules[0], dict):
        drop_cols = [r.get("column", "") for r in null_rules if _null_label_map.get(r.get("strategy", "").lower(), r.get("strategy", "")) == "drop"]
        fill_rules = [(r.get("column", ""), _str(r.get("fillValue"), "0") or "0") for r in null_rules if _null_label_map.get(r.get("strategy", "").lower(), r.get("strategy", "")) != "drop" and r.get("column")]

        if drop_cols and not fill_rules:
            ph["null_select_sql"] = "*"
            ph["null_select_snowsql"] = "*"
            ph["null_where_sql"] = " AND ".join(f'"{c}" IS NOT NULL' for c in drop_cols)
        elif fill_rules:
            ph["null_select_sql"] = ", ".join(f'COALESCE("{c}", {v}) AS "{c}"' for c, v in fill_rules) + ", *"
            ph["null_select_snowsql"] = ", ".join(f'IFF("{c}" IS NULL, {v}, "{c}") AS "{c}"' for c, v in fill_rules) + ", *"
            if drop_cols:
                ph["null_where_sql"] = " AND ".join(f'"{c}" IS NOT NULL' for c in drop_cols)
            else:
                ph["null_where_sql"] = "1=1"
        else:
            ph["null_select_sql"] = "*"
            ph["null_select_snowsql"] = "*"
            ph["null_where_sql"] = "1=1"
    elif null_strategy == "drop":
        ph["null_select_sql"] = "*"
        ph["null_select_snowsql"] = "*"
        ph["null_where_sql"] = " AND ".join(f'"{c}" IS NOT NULL' for c in _null_target_cols)
    else:
        ph["null_select_sql"] = ", ".join(f'COALESCE("{c}", {static_value}) AS "{c}"' for c in _null_target_cols) + ", *"
        ph["null_select_snowsql"] = ", ".join(f'IFF("{c}" IS NULL, {static_value}, "{c}") AS "{c}"' for c in _null_target_cols) + ", *"
        ph["null_where_sql"] = "1=1"
    ph["null_rules_py"] = f'("{null_col}", "{null_strategy}", "{static_value}")'
    ph["null_rules_json"] = f'{{"column": "{null_col}", "strategy": "{null_strategy}", "fill_value": "{static_value}"}}'
    ph["null_rules_yaml"] = f"- column: {null_col}\n          strategy: {null_strategy}\n          fill_value: \"{static_value}\""

    # Validate
    val_col = _str(tc.get("column"), "email")
    val_rule = _str(tc.get("rule"), "not_null")
    ph["validate_where_sql"] = f"{val_col} IS NOT NULL"
    ph["validate_rules_py"] = f'("{val_col}", "{val_rule}", "")'
    ph["validate_rules_json"] = f'{{"column": "{val_col}", "rule": "{val_rule}"}}'
    ph["validate_rules_yaml"] = f"- column: {val_col}\n          rule: {val_rule}"

    # Standardize
    std_col = _str(tc.get("column"), "name")
    std_method = _str(tc.get("method"), "trim")
    ph["standardize_select_sql"] = f"LOWER(TRIM({std_col})) AS {std_col}_standardized, *"
    ph["standardize_select_snowsql"] = f"LOWER(TRIM({std_col})) AS {std_col}_standardized, *"
    ph["standardize_rules_py"] = f'("{std_col}", "{std_method}")'
    ph["standardize_rules_json"] = f'{{"column": "{std_col}", "method": "{std_method}"}}'
    ph["standardize_rules_yaml"] = f"- column: {std_col}\n          method: {std_method}"

    # PII masking
    # Support: maskingRules (array from UI), legacy columns+maskingStrategy, or singular column/strategy
    masking_rules = tc.get("maskingRules") or []
    pii_columns: list[str] = tc.get("columns") or []

    if masking_rules and isinstance(masking_rules, list) and len(masking_rules) > 0 and isinstance(masking_rules[0], dict):
        # New format: [{column, strategy, maskChar}, ...]
        pii_target_cols = [r.get("column", "") for r in masking_rules if r.get("column")]
        pii_col = pii_target_cols[0] if pii_target_cols else "ssn"
        # Build per-column expressions with individual strategies
        pii_select_parts = []
        pii_select_snow_parts = []
        for rule in masking_rules:
            col = rule.get("column", "")
            if not col:
                continue
            strategy = _str(rule.get("strategy"), "full_mask")
            if strategy == "hash":
                pii_select_parts.append(f'MD5("{col}") AS "{col}"')
                pii_select_snow_parts.append(f'SHA2("{col}", 256) AS "{col}"')
            elif strategy == "partial_mask":
                pii_select_parts.append(f'CONCAT(LEFT("{col}", 1), REPEAT(\'*\', LENGTH("{col}") - 2), RIGHT("{col}", 1)) AS "{col}"')
                pii_select_snow_parts.append(f'CONCAT(LEFT("{col}", 1), REPEAT(\'*\', LENGTH("{col}") - 2), RIGHT("{col}", 1)) AS "{col}"')
            elif strategy == "tokenize":
                pii_select_parts.append(f'MD5("{col}") AS "{col}"')
                pii_select_snow_parts.append(f'SHA2("{col}", 256) AS "{col}"')
            else:  # full_mask
                pii_select_parts.append(f'REPEAT(\'*\', LENGTH("{col}")) AS "{col}"')
                pii_select_snow_parts.append(f'REPEAT(\'*\', LENGTH("{col}")) AS "{col}"')
        pii_strategy = _str(masking_rules[0].get("strategy"), "full_mask")
    else:
        # Legacy format: columns list + single maskingStrategy
        pii_col = pii_columns[0] if pii_columns else _str(tc.get("column"), "ssn")
        pii_strategy = _str(tc.get("maskingStrategy") or tc.get("strategy"), "full_mask")
        pii_target_cols = pii_columns if pii_columns else [pii_col]
        pii_select_parts = []
        pii_select_snow_parts = []
        for col in pii_target_cols:
            if pii_strategy == "hash":
                pii_select_parts.append(f'MD5("{col}") AS "{col}"')
                pii_select_snow_parts.append(f'SHA2("{col}", 256) AS "{col}"')
            elif pii_strategy == "partial_mask":
                pii_select_parts.append(f'CONCAT(LEFT("{col}", 1), REPEAT(\'*\', LENGTH("{col}") - 2), RIGHT("{col}", 1)) AS "{col}"')
                pii_select_snow_parts.append(f'CONCAT(LEFT("{col}", 1), REPEAT(\'*\', LENGTH("{col}") - 2), RIGHT("{col}", 1)) AS "{col}"')
            else:
                pii_select_parts.append(f'REPEAT(\'*\', LENGTH("{col}")) AS "{col}"')
                pii_select_snow_parts.append(f'REPEAT(\'*\', LENGTH("{col}")) AS "{col}"')

    # Build the final pii_select_sql using Snowflake's * REPLACE() to avoid duplicate columns
    if pii_select_parts:
        # Use * REPLACE(expr AS col, ...) syntax — replaces columns in-place without duplicates
        replace_parts = []
        for rule in (masking_rules if masking_rules and isinstance(masking_rules, list) and len(masking_rules) > 0 and isinstance(masking_rules[0], dict) else []):
            col = rule.get("column", "")
            if not col:
                continue
            strategy = _str(rule.get("strategy"), "full_mask")
            if strategy == "hash":
                replace_parts.append(f'MD5("{col}") AS "{col}"')
            elif strategy == "partial_mask":
                replace_parts.append(f'CONCAT(LEFT("{col}", 1), REPEAT(\'*\', LENGTH("{col}") - 2), RIGHT("{col}", 1)) AS "{col}"')
            elif strategy == "tokenize":
                replace_parts.append(f'MD5("{col}") AS "{col}"')
            else:
                replace_parts.append(f'REPEAT(\'*\', LENGTH("{col}")) AS "{col}"')

        if not replace_parts:
            # Legacy format fallback
            for col in pii_target_cols:
                if pii_strategy == "hash":
                    replace_parts.append(f'MD5("{col}") AS "{col}"')
                elif pii_strategy == "partial_mask":
                    replace_parts.append(f'CONCAT(LEFT("{col}", 1), REPEAT(\'*\', LENGTH("{col}") - 2), RIGHT("{col}", 1)) AS "{col}"')
                else:
                    replace_parts.append(f'REPEAT(\'*\', LENGTH("{col}")) AS "{col}"')

        ph["pii_select_sql"] = "* REPLACE(\n  " + ",\n  ".join(replace_parts) + "\n)"
        ph["pii_select_snowsql"] = ph["pii_select_sql"]
    else:
        ph["pii_select_sql"] = f"* REPLACE(REPEAT('*', LENGTH(\"ssn\")) AS \"ssn\")"
        ph["pii_select_snowsql"] = ph["pii_select_sql"]
    ph["pii_rules_py"] = ", ".join(f'("{col}", "{pii_strategy}")' for col in pii_target_cols)
    ph["pii_rules_json"] = ", ".join(f'{{"column": "{col}", "method": "{pii_strategy}"}}' for col in pii_target_cols)
    ph["pii_rules_yaml"] = "\n        ".join(f"- column: {col}\n          method: {pii_strategy}" for col in pii_target_cols)

    # Filter — frontend sends filterConditions (array) or filterColumn/filterOperator/filterValue (single)
    filter_conditions = tc.get("filterConditions") or []
    combine_condition = _str(tc.get("combineCondition"), "AND")
    if filter_conditions and isinstance(filter_conditions, list) and isinstance(filter_conditions[0], dict):
        # Array format: [{column, qualifier, comparator, value}, ...]
        comparator_map = {
            # Human-readable labels
            "equal": "=", "equals": "=", "equal to": "=", "is": "=",
            "not equal": "!=", "not equal to": "!=", "is not": "!=",
            "greater than": ">", "less than": "<",
            "greater than or equal": ">=", "greater than or equal to": ">=",
            "less than or equal": "<=", "less than or equal to": "<=",
            "contains": "LIKE", "in": "IN",
            "starts with": "LIKE", "ends with": "LIKE",
            # Internal codes
            "eq": "=", "neq": "!=", "gt": ">", "lt": "<", "gte": ">=", "lte": "<=",
        }
        where_parts = []
        for cond in filter_conditions:
            col = _str(cond.get("column"), "").strip('"')
            qualifier = _str(cond.get("qualifier"), "Is").lower()
            comparator = _str(cond.get("comparator"), "equal").lower()
            val = _str(cond.get("value"), "")
            sql_op = comparator_map.get(comparator, "=")
            # Negate if qualifier is "Not" or "Is Not"
            negate = qualifier in ("not", "is not")
            # Build value expression
            if comparator == "contains":
                sql_val = f"'%{val}%'"
            elif comparator == "starts with":
                sql_val = f"'{val}%'"
            elif comparator == "ends with":
                sql_val = f"'%{val}'"
            elif comparator == "in":
                sql_val = f"({val})"
            else:
                try:
                    float(val)
                    sql_val = val
                except ValueError:
                    sql_val = f"'{val}'"
            expr = f'"{col}" {sql_op} {sql_val}'
            if negate:
                expr = f"NOT ({expr})"
            where_parts.append(expr)
        filter_where = f" {combine_condition} ".join(where_parts) if where_parts else "1=1"
        # Set single-value fields for other placeholders
        filter_col = filter_conditions[0].get("column", "status") if filter_conditions else "status"
        filter_op = filter_conditions[0].get("comparator", "eq") if filter_conditions else "eq"
        filter_val = filter_conditions[0].get("value", "active") if filter_conditions else "active"
    else:
        # Single-value format: filterColumn, filterOperator, filterValue
        filter_col_raw = _str(tc.get("filterColumn") or tc.get("column"), "status")
        filter_col = filter_col_raw.strip('"')
        filter_op_raw = _str(tc.get("filterOperator") or tc.get("operator"), "eq")
        filter_val = _str(tc.get("filterValue") or tc.get("value"), "active")
        # Normalise human-readable operator labels to internal codes
        op_label_map = {
            "equal": "eq", "equals": "eq", "equal to": "eq",
            "not equal": "neq", "not equal to": "neq",
            "greater than": "gt",
            "less than": "lt",
            "greater than or equal": "gte", "greater than or equal to": "gte",
            "less than or equal": "lte", "less than or equal to": "lte",
            "contains": "contains",
            "in": "in",
        }
        filter_op = op_label_map.get(filter_op_raw.lower(), filter_op_raw)
        op_map = {"eq": "=", "neq": "!=", "gt": ">", "lt": "<", "gte": ">=", "lte": "<=", "contains": "LIKE", "in": "IN"}
        sql_op = op_map.get(filter_op, "=")
        if filter_op == "contains":
            sql_val = f"'%{filter_val}%'"
        elif filter_op == "in":
            sql_val = f"({filter_val})"
        else:
            try:
                float(filter_val)
                sql_val = filter_val
            except ValueError:
                sql_val = f"'{filter_val}'"
        filter_where = f'"{filter_col}" {sql_op} {sql_val}'
    ph["filter_column"] = filter_col if isinstance(filter_col, str) else str(filter_col)
    ph["filter_operator"] = filter_op if isinstance(filter_op, str) else str(filter_op)
    ph["filter_value"] = filter_val
    ph["filter_value_py"] = f'"{filter_val}"'
    ph["filter_value_json"] = f'"{filter_val}"'
    ph["filter_where_sql"] = filter_where

    # Join
    join_type = _str(tc.get("joinType"), "inner")
    left_key = _str(tc.get("leftKey"), "id")
    right_key = _str(tc.get("rightKey"), "id")
    ph["join_type"] = join_type
    ph["join_sql_type"] = join_type.upper()
    ph["join_left_key"] = left_key
    ph["join_right_key"] = right_key
    ph["join_left_key_py"] = left_key
    ph["join_right_key_py"] = right_key
    ph["join_how_py"] = join_type
    ph["left_table"] = "left_source"
    ph["left_table_sql"] = "{{ ref('left_source') }}"
    ph["right_table"] = "right_source"
    ph["right_table_sql"] = "{{ ref('right_source') }}"
    ph["join_select_sql"] = "l.*, r.*"
    ph["join_condition_sql"] = f"l.{left_key} = r.{right_key}"

    # Aggregate
    group_by_raw = tc.get("groupBy", [])
    group_by: list[str] = (
        [group_by_raw] if isinstance(group_by_raw, str) and group_by_raw
        else (group_by_raw if isinstance(group_by_raw, list) else [])
    )
    agg_func = _str(tc.get("aggregateFunction"), "")
    agg_col = _str(tc.get("aggregateColumn"), "")
    agg_alias = _str(tc.get("alias"), "")
    aggregations_raw = tc.get("aggregations")
    if aggregations_raw and isinstance(aggregations_raw, list):
        aggregations = aggregations_raw
    elif agg_func and agg_col:
        aggregations = [{"column": agg_col, "function": agg_func.upper()}]
    else:
        aggregations = [{"column": "amount", "function": "SUM"}]
    def _agg_alias(a: dict) -> str:
        return agg_alias or f'{a["function"].lower()}_{a["column"]}'

    agg_select_parts = list(group_by) + [
        f'{a["function"]}({a["column"]}) AS {_agg_alias(a)}'
        for a in aggregations
    ]
    ph["aggregate_select_sql"] = ",\n  ".join(agg_select_parts)
    ph["aggregate_group_by_sql"] = f'GROUP BY {", ".join(group_by)}' if group_by else ""
    ph["group_by_columns_py"] = ", ".join(f'"{c}"' for c in group_by)
    ph["group_by_json"] = ", ".join(f'"{c}"' for c in group_by)
    ph["group_by_yaml"] = "\n        ".join(f"- {c}" for c in group_by)
    ph["aggregate_metrics_py"] = ", ".join(
        f'("{a["function"].lower()}", "{a["column"]}", "{_agg_alias(a)}")'
        for a in aggregations
    )
    ph["aggregate_metrics_json"] = ", ".join(
        f'{{"function": "{a["function"]}", "column": "{a["column"]}"}}'
        for a in aggregations
    )
    ph["aggregate_metrics_yaml"] = "\n        ".join(
        f'- function: {a["function"]}\n          column: {a["column"]}'
        for a in aggregations
    )

    # DDL
    ddl_columns: list[dict] = config.get("columns") or []
    if ddl_columns:
        def _build_col_def(c: dict) -> str:
            name = c["name"]
            col_type = c["type"]
            precision = c.get("precision", "")
            scale = c.get("scale", "")
            # Add precision/scale for numeric types
            if precision:
                col_type = f'{c["type"]}({precision}{f",{scale}" if scale else ""})'
            parts = [f"{name} {col_type}"]
            # Default value
            default_val = c.get("defaultValue", "")
            if default_val:
                parts.append(f"DEFAULT {default_val}")
            # NOT NULL
            not_null = c.get("notNull", c.get("nullable"))
            if not_null == "Yes" or not_null is True or (not_null is not None and c.get("nullable") is False):
                parts.append("NOT NULL")
            elif c.get("nullable") is False:
                parts.append("NOT NULL")
            # UNIQUE
            unique = c.get("unique", "")
            if unique == "Yes" or unique is True:
                parts.append("UNIQUE")
            # Masking policy (Snowflake column-level)
            col_masking_policy = _str(c.get("maskingPolicy"), "")
            if col_masking_policy:
                parts.append(f"WITH MASKING POLICY {col_masking_policy}")
            return " ".join(parts)

        ph["column_definitions_sql"] = ",\n  ".join(
            _build_col_def(c) for c in ddl_columns
        )
        ph["column_definitions_json"] = ", ".join(
            f'{{"name": "{c["name"]}", "type": "{c["type"]}", "nullable": {str(c.get("nullable", True)).lower()}}}'
            for c in ddl_columns
        )
        ph["column_definitions_yaml"] = "\n        ".join(
            f'- name: {c["name"]}\n          type: {c["type"]}\n          nullable: {str(c.get("nullable", True)).lower()}'
            for c in ddl_columns
        )
    else:
        ph["column_definitions_sql"] = "id INTEGER NOT NULL,\n  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP"
        ph["column_definitions_json"] = '{"name": "id", "type": "INTEGER", "nullable": false}'
        ph["column_definitions_yaml"] = "- name: id\n          type: INTEGER\n          nullable: false"
    ph["column_definitions_py"] = ph["column_definitions_sql"]

    # Create Table DDL options
    create_method = _str(config.get("createMethod"), "create")
    table_type = _str(config.get("tableType"), "permanent")
    if_not_exists = config.get("ifNotExists", True)
    primary_keys = _str(config.get("primaryKeys"), "")
    clustering_keys = _str(config.get("clusteringKeys"), "")
    ddl_collation = _str(config.get("ddlCollation"), "")
    data_retention = _str(config.get("dataRetention"), "")
    table_comment = _str(config.get("comment"), "")

    # Build CREATE statement prefix
    create_prefix = "CREATE OR REPLACE" if create_method == "create_or_replace" else "CREATE"
    table_type_clause = f" {table_type.upper()}" if table_type != "permanent" else ""
    if_not_exists_clause = " IF NOT EXISTS" if if_not_exists and create_method != "create_or_replace" else ""

    ph["create_prefix"] = create_prefix
    ph["table_type_clause"] = table_type_clause
    ph["if_not_exists_clause"] = if_not_exists_clause

    # Constraints and options
    ph["primary_key_clause"] = f"\n  PRIMARY KEY ({primary_keys})" if primary_keys else ""
    ph["clustering_clause"] = f"\nCLUSTER BY ({clustering_keys})" if clustering_keys else ""
    ph["collation_clause"] = f"\nDEFAULT_DDL_COLLATION = '{ddl_collation}'" if ddl_collation else ""
    ph["retention_clause"] = f"\nDATA_RETENTION_TIME_IN_DAYS = {data_retention}" if data_retention else ""
    ph["table_comment_clause"] = f"\nCOMMENT = '{table_comment.replace(chr(39), chr(39)+chr(39))}'" if table_comment else ""
    masking_policy = _str(config.get("maskingPolicy"), "")
    ph["masking_policy_clause"] = f"\nWITH MASKING POLICY {masking_policy}" if masking_policy else ""

    ph["alter_operations_sql"] = "ADD COLUMN new_column VARCHAR(255)"
    ph["alter_operations_py"] = "ADD COLUMN new_column VARCHAR(255)"
    ph["alter_operations_json"] = '{"action": "add_column", "name": "new_column", "type": "VARCHAR(255)"}'
    ph["alter_operations_yaml"] = "- action: add_column\n          name: new_column\n          type: VARCHAR(255)"
    ph["cluster_keys_sql"] = ddl_columns[0]["name"] if ddl_columns else "id"
    ph["sql_body"] = _str(config.get("code"), "SELECT 1;")
    ph["sql_body_yaml"] = ph["sql_body"].replace("\n", "\n      ")
    ph["sql_body_escaped"] = ph["sql_body"].replace('"', '\\"').replace("\n", "\\n")

    # Transaction
    isolation_level = _str(
        config.get("transformConfig", {}).get("isolationLevel") if config.get("transformConfig") else config.get("isolationLevel"),
        "read-committed",
    )
    read_only = bool(config.get("readOnly", False))
    timeout_seconds = int(config.get("timeoutSeconds", 300))
    ph["isolation_level"] = isolation_level
    ph["isolation_level_sql"] = isolation_level.upper().replace("-", " ")
    ph["isolation_level_py"] = isolation_level.upper().replace("-", "_")
    ph["read_only"] = str(read_only).lower()
    ph["read_only_sql"] = "READ ONLY" if read_only else ""
    ph["read_only_bool"] = str(read_only).lower()
    ph["timeout_seconds"] = str(timeout_seconds)
    commit_comment = _str(config.get("comment"), "")
    ph["commit_comment"] = commit_comment
    ph["commit_comment_sql"] = f" -- {commit_comment}" if commit_comment else ""
    ph["commit_comment_py"] = f" — {commit_comment}" if commit_comment else ""
    savepoint = _str(config.get("savepoint"), "")
    rollback_reason = _str(config.get("reason"), "")
    ph["savepoint"] = savepoint
    ph["savepoint_sql"] = f" TO SAVEPOINT {savepoint}" if savepoint else ""
    ph["rollback_reason"] = rollback_reason
    ph["rollback_reason_sql"] = f" -- Reason: {rollback_reason}" if rollback_reason else ""
    ph["rollback_reason_py"] = f" — Reason: {rollback_reason}" if rollback_reason else ""

    # Merge
    merge_key = _str(tc.get("mergeKey"), "id")
    ph["target_table"] = _str(config.get("table"), "target_table")
    ph["target_table_sql"] = ph["target_table"]
    ph["source_table"] = "source_data"
    ph["source_table_sql"] = "source_data"
    ph["merge_key"] = merge_key
    ph["merge_key_py"] = merge_key
    ph["merge_condition_sql"] = f"target.{merge_key} = source.{merge_key}"
    ph["merge_update_sql"] = "target.updated_at = source.updated_at"
    ph["merge_insert_cols_sql"] = merge_key
    ph["merge_insert_vals_sql"] = f"source.{merge_key}"
    ph["merge_update_yaml"] = "- column: updated_at"
    ph["merge_insert_yaml"] = f"- {merge_key}"

    # Logic
    logic_condition = _str(tc.get("expression") or tc.get("condition"), "1=1")
    ph["logic_condition"] = logic_condition
    ph["logic_condition_sql"] = logic_condition
    ph["logic_condition_py"] = logic_condition
    ph["true_branch"] = "continue"
    ph["false_branch"] = "stop"

    # Rules / Business Rules
    rule_set = _str(tc.get("ruleSet"), "custom")
    fail_action = _str(tc.get("failAction"), "flag")
    custom_expr = _str(tc.get("customExpression"), "")

    # Support new businessRules config format from the Business Rules modal
    business_rules = tc.get("businessRules")
    if business_rules and isinstance(business_rules, dict) and business_rules.get("rules"):
        # failAction is stored inside the businessRules object from the modal
        on_failure = _str(
            business_rules.get("failAction") or tc.get("onFailure") or tc.get("failAction"),
            "flag",
        )
        output_col = _str(
            business_rules.get("outputColumn") or tc.get("outputColumn"),
            "rule_result",
        )
        combinator = (business_rules.get("combinator") or "and")

        # Use ConditionBuilder for language-aware condition generation
        conditions = cb.build_condition(business_rules["rules"], combinator)

        if "reject" in on_failure.lower():
            if cb._is_sql:
                ph["rules_select_sql"] = f"SELECT *\nFROM source_data\nWHERE {conditions};"
            else:
                ph["rules_select_sql"] = f"result = df.filter({conditions})"
            ph["rules_case_sql"] = conditions
        else:
            case_expr = cb.case_when(conditions, "pass", "fail", output_col)
            if cb._is_sql:
                ph["rules_select_sql"] = f'SELECT *,\n  {case_expr}\nFROM source_data;'
            else:
                ph["rules_select_sql"] = f'result = df.with_column("{output_col}", {case_expr})'
            ph["rules_case_sql"] = case_expr
    elif custom_expr:
        ph["rules_case_sql"] = f"CASE WHEN {custom_expr} THEN '{fail_action}' ELSE 'pass' END AS rule_result"
        ph["rules_select_sql"] = f"SELECT *,\n  CASE WHEN {custom_expr} THEN '{fail_action}' ELSE 'pass' END AS rule_result\nFROM source_data;"
    else:
        ph["rules_case_sql"] = "CASE WHEN 1=1 THEN 'pass' ELSE 'fail' END AS rule_result"
        ph["rules_select_sql"] = "SELECT *,\n  CASE WHEN 1=1 THEN 'pass' ELSE 'fail' END AS rule_result\nFROM source_data;"
    ph["rules_body_py"] = f'df["rule_result"] = df.apply(lambda row: "{fail_action}" if {custom_expr or "True"} else "pass", axis=1)'
    ph["rules_json"] = f'{{"name": "{rule_set}", "condition": "{custom_expr or "1=1"}", "fail_action": "{fail_action}"}}'
    ph["rules_yaml"] = f'- name: {rule_set}\n          condition: "{custom_expr or "1=1"}"\n          fail_action: {fail_action}'

    # Import
    import_source = _str(tc.get("path") or tc.get("sourcePath"), "s3://bucket/data/")
    file_format = _str(tc.get("source") or tc.get("fileFormat"), "csv")
    ph["import_source"] = import_source
    ph["import_source_sql"] = import_source
    ph["import_source_py"] = import_source
    ph["file_format"] = file_format
    ph["file_format_sql"] = file_format.upper()
    ph["file_format_py"] = file_format
    ph["stage_name_sql"] = "my_stage"

    # Virtual Object
    vo_fields: list[dict] = config.get("voFields") or []
    vo_joins: list[dict] = config.get("voJoins") or []
    ph["vo_select_sql"] = (
        ",\n  ".join(f'{f["sourceTable"]}.{f["sourceField"]} AS {f["alias"]}' for f in vo_fields)
        if vo_fields else "*"
    )
    ph["vo_from_sql"] = vo_fields[0]["sourceTable"] if vo_fields and vo_fields[0].get("sourceTable") else "source_table"
    ph["vo_joins_sql"] = (
        "\n".join(
            f'{j["joinType"]} {j["toTable"]} ON {j["fromTable"]}.{j["fromKey"]} = {j["toTable"]}.{j["toKey"]}'
            for j in vo_joins
        )
        if vo_joins else ""
    )
    ph["vo_fields_json"] = (
        ", ".join(f'{{"alias": "{f["alias"]}", "source_table": "{f["sourceTable"]}", "source_field": "{f["sourceField"]}"}}' for f in vo_fields)
        if vo_fields else '{"alias": "id", "source_table": "source_table", "source_field": "id"}'
    )
    ph["vo_joins_json"] = (
        ", ".join(f'{{"join_type": "{j["joinType"]}", "from": "{j["fromTable"]}.{j["fromKey"]}", "to": "{j["toTable"]}.{j["toKey"]}"}}' for j in vo_joins)
        if vo_joins else ""
    )
    ph["vo_fields_yaml"] = (
        "\n        ".join(f'- alias: {f["alias"]}\n          source_table: {f["sourceTable"]}\n          source_field: {f["sourceField"]}' for f in vo_fields)
        if vo_fields else "- alias: id\n          source_table: source_table\n          source_field: id"
    )
    ph["vo_joins_yaml"] = (
        "\n        ".join(f'- join_type: {j["joinType"]}\n          from: {j["fromTable"]}.{j["fromKey"]}\n          to: {j["toTable"]}.{j["toKey"]}' for j in vo_joins)
        if vo_joins else "[]"
    )
    ph["vo_params_py"] = "df: pd.DataFrame"
    ph["vo_body_py"] = "result = df"

    # Test
    ph["test_condition_sql"] = "id IS NULL"
    ph["test_condition_py"] = "df['id'].isna()"
    ph["test_condition"] = "id IS NOT NULL"
    ph["test_definitions_yaml"] = "- not_null:\n          column_name: id"

    # Snapshot
    snapshot_key = _str(config.get("uniqueKey"), "id")
    snapshot_strategy = _str(config.get("strategy"), "timestamp")
    snapshot_updated_at = _str(config.get("updatedAt"), "updated_at")
    ph["snapshot_key"] = snapshot_key
    ph["snapshot_key_sql"] = snapshot_key
    ph["snapshot_key_py"] = snapshot_key
    ph["snapshot_strategy"] = snapshot_strategy
    ph["snapshot_strategy_sql"] = snapshot_strategy
    ph["snapshot_updated_at"] = snapshot_updated_at
    ph["snapshot_updated_at_sql"] = snapshot_updated_at

    # Semantic Model
    semantic_entities: list[dict] = config.get("semanticModelEntities") or []
    ph["semantic_entities_sql"] = ", ".join(e["name"] for e in semantic_entities) or "entity1, entity2"
    ph["semantic_entities_py"] = ph["semantic_entities_sql"]
    ph["semantic_entities_json"] = (
        ", ".join(f'{{"name": "{e["name"]}", "description": "{e.get("description", "")}"}}' for e in semantic_entities)
        if semantic_entities else '{"name": "entity1", "description": "Primary entity"}'
    )
    ph["semantic_entities_yaml"] = (
        "\n        ".join(f'- name: {e["name"]}\n          description: "{e.get("description", "")}"' for e in semantic_entities)
        if semantic_entities else '- name: entity1\n          description: "Primary entity"'
    )
    first_se_tables = semantic_entities[0].get("sourceTables", []) if semantic_entities else []
    ph["semantic_select_sql"] = ", ".join(f'{t.get("name", "source")}.*' for t in first_se_tables) if first_se_tables else "*"
    ph["semantic_from_sql"] = first_se_tables[0]["name"] if first_se_tables else "source_table"
    ph["semantic_params_py"] = "dfs: dict"
    ph["semantic_body_py"] = "result = list(dfs.values())[0] if dfs else pd.DataFrame()"
    ph["semantic_measures_yaml"] = "[]"

    # Domain Model
    domain_entities: list[dict] = config.get("domainModelEntities") or []
    domain_events: list[dict] = config.get("domainModelEvents") or []
    domain_rules: list[dict] = config.get("domainModelRules") or []
    ph["domain_industry"] = _str(config.get("domainModelIndustry"), "general")
    ph["domain_industry_sql"] = ph["domain_industry"]
    ph["domain_industry_py"] = ph["domain_industry"]
    ph["domain_entities_sql"] = ", ".join(e["name"] for e in domain_entities) or "entity1"
    ph["domain_entities_py"] = ph["domain_entities_sql"]
    ph["domain_entities_json"] = (
        ", ".join(f'{{"name": "{e["name"]}", "description": "{e.get("description", "")}"}}' for e in domain_entities)
        if domain_entities else '{"name": "entity1", "description": "Primary entity"}'
    )
    ph["domain_entities_yaml"] = (
        "\n        ".join(f'- name: {e["name"]}\n          description: "{e.get("description", "")}"' for e in domain_entities)
        if domain_entities else '- name: entity1\n          description: "Primary entity"'
    )
    ph["domain_events_json"] = (
        ", ".join(f'{{"name": "{e["name"]}", "classification": "{e.get("classification", "")}"}}' for e in domain_events)
        if domain_events else "[]"
    )
    ph["domain_events_yaml"] = (
        "\n        ".join(f'- name: {e["name"]}\n          classification: {e.get("classification", "")}' for e in domain_events)
        if domain_events else "[]"
    )
    ph["domain_rules_json"] = (
        ", ".join(f'{{"name": "{r["name"]}", "priority": {r.get("priority", 0)}}}' for r in domain_rules)
        if domain_rules else "[]"
    )
    ph["domain_rules_yaml"] = (
        "\n        ".join(f'- name: {r["name"]}\n          priority: {r.get("priority", 0)}' for r in domain_rules)
        if domain_rules else "[]"
    )
    ph["domain_select_sql"] = "*"
    first_de_tables = domain_entities[0].get("sourceTables", []) if domain_entities else []
    ph["domain_from_sql"] = first_de_tables[0]["name"] if first_de_tables else "source_table"
    ph["domain_params_py"] = "dfs: dict"
    ph["domain_body_py"] = "result = list(dfs.values())[0] if dfs else pd.DataFrame()"

    # Transform Pipeline
    ph["pipeline_id"] = _str(config.get("transformationPipelineId"), "pipeline_001")
    ph["pipeline_id_sql"] = ph["pipeline_id"]
    ph["pipeline_id_py"] = ph["pipeline_id"]

    # Custom / misc
    ph["custom_sql"] = _str(config.get("code"), "-- Custom SQL\nSELECT * FROM source_data;")
    ph["custom_python"] = _str(config.get("code"), "import pandas as pd\n\ndef transform(df: pd.DataFrame) -> pd.DataFrame:\n    # Custom transformation\n    return df")
    ph["custom_expression"] = _str(config.get("code"), "custom expression")

    # Prepare category
    ph["row_count"] = "100"
    ph["limit_count"] = "1000"
    ph["multi_edit_select_sql"] = all_col_names
    ph["multi_rename_select_sql"] = (
        ",\n  ".join(f'{c["name"]} AS {c["name"].lower()}' for c in columns)
        if columns else "* -- rename columns here"
    )
    ph["order_by_columns_sql"] = key_col
    ph["order_by_columns_py"] = f'"{key_col}"'
    ph["reformat_select_sql"] = all_col_names

    # Regex / Text to Columns
    ph["regex_column"] = _str(tc.get("column"), "text_column")
    ph["regex_pattern"] = _str(tc.get("pattern"), "([A-Za-z]+)")
    ph["split_column"] = _str(tc.get("column"), "full_name")
    ph["split_delimiter"] = _str(tc.get("delimiter"), ",")

    # Logic / Iterator
    ph["iterator_pattern"] = _str(tc.get("pattern"), "*.csv")
    ph["iterator_values"] = "'value1', 'value2', 'value3'"
    ph["iterator_values_sql"] = "('value1'), ('value2'), ('value3')"
    ph["iterator_values_py"] = '"value1", "value2", "value3"'
    ph["iterator_start"] = str(tc.get("start", 1))
    ph["iterator_end"] = str(tc.get("end", 10))
    ph["iterator_step"] = str(tc.get("step", 1))
    ph["iterator_count"] = str(int(tc.get("end", 10)) - int(tc.get("start", 1)))
    ph["loop_count"] = str(tc.get("count", 5))
    ph["retry_max"] = str(tc.get("maxRetries", 3))
    ph["retry_delay"] = str(tc.get("delay", 5))

    # Pivot / Unpivot
    ph["pivot_column"] = _str(tc.get("pivotColumn"), "category")
    ph["pivot_value_column"] = _str(tc.get("valueColumn"), "amount")
    ph["pivot_agg_function"] = _str(tc.get("aggFunction"), "SUM")
    ph["pivot_values_sql"] = "'A', 'B', 'C'"
    ph["unpivot_value_column"] = _str(tc.get("valueColumn"), "value")
    ph["unpivot_name_column"] = _str(tc.get("nameColumn"), "metric")
    ph["unpivot_columns_sql"] = "col_a, col_b, col_c"
    ph["unpivot_columns_py"] = '"col_a", "col_b", "col_c"'

    # Action node
    ph["email_integration"] = "email_integration"
    ph["email_to"] = "team@company.com"
    ph["email_subject"] = "Pipeline Notification"
    ph["email_body"] = "Pipeline completed successfully."
    ph["webhook_url"] = "https://hooks.example.com/pipeline"
    ph["webhook_payload"] = "{}"
    ph["webhook_payload_py"] = "{}"
    ph["script_name"] = "transform_script"
    ph["sns_topic"] = "arn:aws:sns:region:account:topic"
    ph["sns_message"] = "Pipeline event"
    ph["sqs_queue"] = "https://sqs.region.amazonaws.com/account/queue"
    ph["sqs_message"] = "Pipeline event"
    ph["azure_conn_str"] = "DefaultEndpointsProtocol=https;..."
    ph["azure_queue"] = "pipeline-events"
    ph["azure_message"] = "Pipeline event"
    ph["pubsub_topic"] = "projects/project-id/topics/pipeline-events"
    ph["pubsub_message"] = "Pipeline event"
    ph["cw_namespace"] = "DataAgentX/Pipelines"
    ph["cw_metric"] = "PipelineExecution"
    ph["warehouse_name"] = "COMPUTE_WH"
    ph["warehouse_size"] = "MEDIUM"
    ph["scalar_name"] = "row_count"
    ph["scalar_value"] = "0"
    ph["scalar_value_py"] = "0"
    ph["powerbi_dataset"] = "pipeline_output"
    ph["tableau_project"] = "Analytics"

    # S3 Load placeholders
    if node_type == "s3-load":
        # Target table identifiers (where data is loaded INTO)
        s3_database = _str(config.get("targetDatabase") or config.get("database"), "MY_DB")
        s3_schema = _str(config.get("targetSchema") or config.get("schema"), "PUBLIC")
        s3_target_table = _str(config.get("targetTable"), "MY_TABLE")
        # Stage identifiers (where data is loaded FROM) — may differ from target
        s3_stage_database = _str(config.get("stageDatabase") or config.get("database") or s3_database, s3_database)
        s3_stage_schema = _str(config.get("stageSchema") or config.get("schema") or "STAGE", "STAGE")
        s3_stage_name = _str(config.get("stageName"), "my_stage")
        s3_prefix = _str(config.get("s3Prefix"), "")
        s3_pattern = _str(config.get("pattern"), "")
        s3_load_columns = _str(config.get("loadColumns"), "")
        s3_file_type = _str(config.get("fileType"), "")
        s3_compression = _str(config.get("compression"), "")
        s3_record_delimiter = _str(config.get("recordDelimiter"), "")
        s3_field_delimiter = _str(config.get("fieldDelimiter"), "")
        s3_skip_header = config.get("skipHeader")
        s3_skip_blank_lines = config.get("skipBlankLines")
        s3_date_format = _str(config.get("dateFormat"), "")
        s3_time_format = _str(config.get("timeFormat"), "")
        s3_timestamp_format = _str(config.get("timestampFormat"), "")
        s3_escape = _str(config.get("escape"), "")
        s3_escape_unenclosed = _str(config.get("escapeUnenclosedField"), "")
        s3_trim_space = config.get("trimSpace")
        s3_field_optionally_enclosed = _str(config.get("fieldOptionallyEnclosed"), "")
        s3_null_if = _str(config.get("nullIf"), "")
        s3_on_error = _str(config.get("onError"), "")
        s3_size_limit = config.get("sizeLimit")
        s3_purge = config.get("purge")
        s3_truncate_columns = config.get("truncateColumns")
        s3_force = config.get("force")
        s3_error_on_column_count = config.get("errorOnColumnCountMismatch")
        s3_empty_field_as_null = config.get("emptyFieldAsNull")
        s3_replace_invalid_chars = config.get("replaceInvalidCharacters")
        s3_encoding_type = _str(config.get("encodingType"), "")

        ph["s3_database"] = s3_database
        ph["s3_schema"] = s3_schema
        ph["s3_target_table"] = s3_target_table
        ph["s3_stage_database"] = s3_stage_database
        ph["s3_stage_schema"] = s3_stage_schema
        ph["s3_stage_name"] = s3_stage_name
        ph["s3_prefix_clause"] = f"/{s3_prefix}" if s3_prefix else ""
        ph["s3_load_columns_clause"] = f" ({s3_load_columns})" if s3_load_columns else ""

        # Determine format family for option filtering
        _ft = s3_file_type.upper()
        _is_csv = _ft in ("CSV", "")
        _is_csv_or_json = _is_csv or _ft == "JSON"

        # Build FILE_FORMAT clause
        format_parts: list[str] = []
        if s3_file_type:
            format_parts.append(f"TYPE = '{s3_file_type}'")
        if s3_compression:
            format_parts.append(f"COMPRESSION = '{s3_compression}'")
        # CSV-only FILE_FORMAT options
        if _is_csv and s3_record_delimiter:
            format_parts.append(f"RECORD_DELIMITER = '{s3_record_delimiter}'")
        if _is_csv and s3_field_delimiter:
            format_parts.append(f"FIELD_DELIMITER = '{s3_field_delimiter}'")
        if _is_csv and s3_skip_header is not None:
            format_parts.append(f"SKIP_HEADER = {s3_skip_header}")
        if _is_csv and s3_skip_blank_lines is not None:
            format_parts.append(f"SKIP_BLANK_LINES = {str(s3_skip_blank_lines).upper()}")
        if _is_csv and s3_escape:
            format_parts.append(f"ESCAPE = '{s3_escape}'")
        if _is_csv and s3_escape_unenclosed:
            format_parts.append(f"ESCAPE_UNENCLOSED_FIELD = '{s3_escape_unenclosed}'")
        if _is_csv and s3_trim_space is not None:
            format_parts.append(f"TRIM_SPACE = {str(s3_trim_space).upper()}")
        if _is_csv and s3_field_optionally_enclosed:
            format_parts.append(f"FIELD_OPTIONALLY_ENCLOSED_BY = '{s3_field_optionally_enclosed}'")
        if _is_csv and s3_null_if:
            format_parts.append(f"NULL_IF = '{s3_null_if}'")
        # CSV + JSON FILE_FORMAT options (not valid for PARQUET/AVRO/ORC)
        if _is_csv_or_json and s3_date_format:
            format_parts.append(f"DATE_FORMAT = '{s3_date_format}'")
        if _is_csv_or_json and s3_time_format:
            format_parts.append(f"TIME_FORMAT = '{s3_time_format}'")
        if _is_csv_or_json and s3_timestamp_format:
            format_parts.append(f"TIMESTAMP_FORMAT = '{s3_timestamp_format}'")
        # REPLACE_INVALID_CHARACTERS: FILE_FORMAT param for PARQUET/AVRO/ORC/JSON
        if not _is_csv and s3_replace_invalid_chars is not None:
            format_parts.append(f"REPLACE_INVALID_CHARACTERS = {str(s3_replace_invalid_chars).upper()}")
        ph["s3_file_format_clause"] = f"FILE_FORMAT = ({', '.join(format_parts)})\n" if format_parts else ""

        # Pattern clause
        ph["s3_pattern_clause"] = f"PATTERN = '{s3_pattern}'\n" if s3_pattern else ""

        # Options clause (top-level COPY options)
        option_parts: list[str] = []
        if s3_on_error:
            option_parts.append(f"ON_ERROR = '{s3_on_error}'")
        # SIZE_LIMIT must be a positive integer; skip 0 (Snowflake rejects it)
        if s3_size_limit is not None and s3_size_limit > 0:
            option_parts.append(f"SIZE_LIMIT = {s3_size_limit}")
        if s3_purge is not None:
            option_parts.append(f"PURGE = {str(s3_purge).upper()}")
        if s3_truncate_columns is not None:
            option_parts.append(f"TRUNCATECOLUMNS = {str(s3_truncate_columns).upper()}")
        if s3_force is not None:
            option_parts.append(f"FORCE = {str(s3_force).upper()}")
        # CSV-only copy options
        if _is_csv and s3_error_on_column_count is not None:
            option_parts.append(f"ERROR_ON_COLUMN_COUNT_MISMATCH = {str(s3_error_on_column_count).upper()}")
        if _is_csv and s3_empty_field_as_null is not None:
            option_parts.append(f"EMPTY_FIELD_AS_NULL = {str(s3_empty_field_as_null).upper()}")
        # REPLACE_INVALID_CHARACTERS goes in FILE_FORMAT for non-CSV; omit here
        if _is_csv and s3_replace_invalid_chars is not None:
            option_parts.append(f"REPLACE_INVALID_CHARACTERS = {str(s3_replace_invalid_chars).upper()}")
        # ENCODING is a FILE_FORMAT param for CSV only, not a COPY-level option
        if _is_csv and s3_encoding_type:
            option_parts.append(f"ENCODING = '{s3_encoding_type}'")
        # MATCH_BY_COLUMN_NAME for auto-mapping Parquet columns to table columns
        # Default to True for Parquet/AVRO/ORC since multi-column loads require it
        s3_match_by_column = config.get("matchByColumnName")
        if s3_match_by_column is None and _ft in ("PARQUET", "AVRO", "ORC"):
            s3_match_by_column = True
        if s3_match_by_column:
            option_parts.append("MATCH_BY_COLUMN_NAME = 'CASE_INSENSITIVE'")
        ph["s3_options_clause"] = "\n".join(option_parts) + "\n" if option_parts else ""

    return ph


# ── Interpolation ────────────────────────────────────────────────────────────

def _interpolate(template: str, placeholders: dict[str, str]) -> str:
    """Replace {{key}} tokens; unmatched → empty string."""
    return re.sub(r"\{\{(\w+)\}\}", lambda m: placeholders.get(m.group(1), ""), template)


def _interpolate_with_fallthrough(template: str, variables: dict[str, str]) -> str:
    """Replace {{key}} tokens; unmatched tokens stay as {{key}}."""
    return re.sub(r"\{\{(\w+)\}\}", lambda m: variables.get(m.group(1), m.group(0)), template)


# ── Public Entry Point ───────────────────────────────────────────────────────

def generate_code(request: CodeGenerationRequest, db: Session) -> dict[str, str]:
    """
    Generate code in all 5 languages for the given node config.

    1. Resolve template key from node_type + config
    2. Fetch templates from DB
    3. Build placeholder map from node config
    4. First pass: interpolate with node config placeholders
    5. Second pass: interpolate with pipeline variables (unmatched stay literal)
    """
    template_key = get_template_key(request.node_type, request.node_label, request.config)
    fallback_key = (
        "source_table" if request.node_type in ("source-table", "source") else "custom"
    )

    # Fetch all language templates for this key (+ fallback)
    keys_to_fetch = list({template_key, fallback_key})
    rows = db.scalars(
        select(CodeTemplate).where(CodeTemplate.template_key.in_(keys_to_fetch))
    ).all()

    # Build language → template string map (prefer exact key over fallback)
    templates: dict[str, str] = {}
    for row in rows:
        if row.language not in templates or row.template_key == template_key:
            templates[row.language] = row.template

    # Map template languages to ConditionBuilder languages for expression generation
    _LANG_TO_BUILDER: dict[str, str] = {
        "sql": "sql",
        "snowsql": "snowsql",
        "python": "python",
        "yaml": "sql",   # YAML uses SQL-style expressions in its templates
        "json": "sql",   # JSON uses SQL-style expressions in its templates
    }

    result: dict[str, str] = {}
    for lang in LANGUAGES:
        raw = templates.get(lang, "")
        if not raw:
            default_comment = {"sql": f"-- No template for: {request.node_type}", "python": f"# No template for: {request.node_type}", "snowsql": f"-- No template for: {request.node_type}"}.get(lang, f"# No template for: {request.node_type}")
            result[lang] = default_comment
            continue

        # Build language-specific placeholders
        builder_lang = _LANG_TO_BUILDER.get(lang, "sql")
        placeholders = build_placeholders(
            request.node_type, request.node_label, request.config, language=builder_lang
        )

        # For s3-load nodes, use fallthrough interpolation to preserve
        # credential placeholders ({{AWS_KEY_ID}}, {{AWS_SECRET_KEY}})
        # which are resolved later at execution time by pipeline_service.
        if request.node_type == "s3-load":
            code = _interpolate_with_fallthrough(raw, placeholders)
        else:
            code = _interpolate(raw, placeholders)
        if request.pipeline_variables:
            code = _interpolate_with_fallthrough(code, request.pipeline_variables)
        result[lang] = code

    return result


def generate_code_for_language(
    node_type: str,
    config: dict[str, Any],
    language: str,
    db: Any,
    node_label: str = "",
    pipeline_variables: dict[str, str] | None = None,
) -> str:
    """
    Generate code for a single target language (used at execution time).

    Unlike generate_code() which produces all 5 preview languages,
    this function produces code for ONE specific runtime language.
    Used when the runtime requires a different language than what was
    saved at design time.

    Args:
        node_type: Pipeline node type (e.g., "transform", "rules", "filter").
        config: The node's UI configuration dict.
        language: Target language (sql, python_snowpark, python_pyspark, python).
        db: SQLAlchemy session for template lookup.
        node_label: Human-readable node label (for template key resolution).
        pipeline_variables: Optional pipeline variables for second-pass interpolation.

    Returns:
        Generated code string for the target language.
        Returns empty string if no template found.
    """
    from sqlalchemy import select
    from app.models.data import CodeTemplate

    template_key = get_template_key(node_type, node_label, config)
    fallback_key = "custom"

    # Map execution languages to template languages
    _EXEC_TO_TEMPLATE_LANG: dict[str, str] = {
        "sql": "sql",
        "snowsql": "snowsql",
        "python_snowpark": "snowpark",
        "python_pyspark": "python",
        "python": "python",
        "java": "sql",
        "scala": "sql",
    }
    template_lang = _EXEC_TO_TEMPLATE_LANG.get(language, "sql")

    # Fetch template
    keys_to_fetch = list({template_key, fallback_key})
    rows = db.scalars(
        select(CodeTemplate).where(
            CodeTemplate.template_key.in_(keys_to_fetch),
            CodeTemplate.language == template_lang,
        )
    ).all()

    template = ""
    for row in rows:
        if row.template_key == template_key:
            template = row.template
            break
        elif not template:
            template = row.template

    if not template:
        return ""

    # Build language-specific placeholders
    placeholders = build_placeholders(node_type, node_label, config, language=language)

    code = _interpolate(template, placeholders)
    if pipeline_variables:
        code = _interpolate_with_fallthrough(code, pipeline_variables)

    return code
