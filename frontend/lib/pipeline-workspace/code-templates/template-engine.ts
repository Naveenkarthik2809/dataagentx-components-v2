/**
 * Template Engine — Resolves code templates with dynamic placeholders
 * based on node configuration.
 *
 * Each node type maps to a template key. The engine reads the template,
 * resolves all {{placeholder}} tokens using the node's config, and returns
 * the final code string for each of the 5 supported languages.
 */

import type { CanvasNode, NodeConfig } from "../types";
import type { LanguageMap } from "../file-sync-types";

import { useCodeTemplatesStore } from "@/stores/code-templates-store";

import sqlTemplates from "./sql-templates.json";
import pythonTemplates from "./python-templates.json";
import yamlTemplates from "./yaml-templates.json";
import jsonTemplates from "./json-templates.json";
import snowsqlTemplates from "./snowsql-templates.json";

// ── Static Fallback Map ─────────────────────────────────────────────────────

/**
 * Static JSON templates grouped by language — used as fallback when the
 * backend-backed store is not yet initialized or returns undefined.
 */
const STATIC_TEMPLATES: Record<string, Record<string, string>> = {
  sql: sqlTemplates as Record<string, string>,
  python: pythonTemplates as Record<string, string>,
  yaml: yamlTemplates as Record<string, string>,
  json: jsonTemplates as Record<string, string>,
  snowsql: snowsqlTemplates as Record<string, string>,
};

// ── Store-First Template Resolution ─────────────────────────────────────────

/**
 * Resolves a template by key and language using store-first strategy:
 *   1. Check the Code Templates Store (populated from backend API)
 *   2. Fall back to static JSON imports if store returns undefined
 *
 * Requirements: 4.3, 4.4
 */
export function resolveTemplate(key: string, language: string): string | undefined {
  // 1. Try the Zustand store (backend-backed, fetched on login)
  const storeTemplate = useCodeTemplatesStore.getState().getTemplate(key, language);
  if (storeTemplate !== undefined) return storeTemplate;

  // 2. Fallback to bundled static JSON
  return STATIC_TEMPLATES[language]?.[key];
}

// ── Template Key Resolution ─────────────────────────────────────────────────

/**
 * Maps a CanvasNode to its template key based on type and subtype/transformType.
 */
function getTemplateKey(node: CanvasNode): string {
  const { type, config, label } = node;

  switch (type) {
    case "transform": {
      const transformType = config.transformType || "";
      const transformMap: Record<string, string> = {
        deduplication: "dedup",
        "type-casting": "typecast",
        "null-handling": "null",
        "data-validation": "validate",
        standardization: "standardize",
        "pii-masking": "pii",
        filter: "filter",
        join: "join",
        aggregate: "aggregate",
        "custom-expression": "custom",
      };
      if (transformType && transformMap[transformType]) {
        return transformMap[transformType];
      }
      // Prepare category nodes (matched by label)
      const prepareMap: Record<string, string> = {
        datacleansing: "prepare_cleansing",
        datamasking: "prepare_masking",
        deduplicate: "prepare_deduplicate",
        filter: "prepare_filter",
        findduplicates: "prepare_find_duplicates",
        generaterows: "prepare_generate_rows",
        limit: "prepare_limit",
        multicolumnedit: "prepare_multi_column_edit",
        multicolumnrename: "prepare_multi_column_rename",
        orderby: "prepare_order_by",
        recordid: "prepare_record_id",
        reformat: "prepare_reformat",
      };
      // Join/Parse category nodes (matched by label)
      const joinParseMap: Record<string, string> = {
        except: "join_except",
        intersect: "join_intersect",
        union: "join_union",
        unionbyname: "join_union_by_name",
        regex: "join_regex",
        texttocolumns: "join_text_to_columns",
      };
      const labelKey = label.toLowerCase().replace(/\s+/g, "");
      if (prepareMap[labelKey]) return prepareMap[labelKey];
      if (joinParseMap[labelKey]) return joinParseMap[labelKey];
      return "custom";
    }
    case "transform-pipeline": {
      const transformType = config.transformType || "custom";
      const tpMap: Record<string, string> = {
        deduplication: "dedup",
        "null-handling": "null",
        "pii-masking": "pii",
        aggregate: "aggregate",
        filter: "filter",
        "type-casting": "typecast",
        "data-validation": "validate",
        pivot: "tp_pivot",
        unpivot: "tp_unpivot",
      };
      return tpMap[transformType] || "transform_pipeline";
    }
    case "ddl": {
      const subtype = config.subtype || "sql-script";
      const ddlMap: Record<string, string> = {
        "create-table": "ddl_create_table",
        "alter-table": "ddl_alter_table",
        "drop-table": "ddl_drop_table",
        "truncate-table": "ddl_truncate",
        "sql-script": "ddl_sql_script",
        "create-external-table": "ddl_create_external_table",
        "create-stream": "ddl_create_stream",
        "delete-tables": "ddl_delete_tables",
        "refresh-external-table": "ddl_refresh_external_table",
      };
      return ddlMap[subtype] || "ddl_sql_script";
    }
    case "transaction": {
      const subtype = config.subtype || "begin";
      const txnMap: Record<string, string> = {
        begin: "transaction_begin",
        commit: "transaction_commit",
        rollback: "transaction_rollback",
      };
      return txnMap[subtype] || "transaction_begin";
    }
    case "logic": {
      const logicLabelMap: Record<string, string> = {
        and: "logic_and",
        or: "logic_or",
        if: "logic_if",
        "end failure": "logic_end_failure",
        "end success": "logic_end_success",
        "file iterator": "logic_file_iterator",
        "fixed iterator": "logic_fixed_iterator",
        "grid iterator": "logic_grid_iterator",
        "loop iterator": "logic_loop_iterator",
        retry: "logic_retry",
        start: "logic_start",
        "table iterator": "logic_table_iterator",
      };
      return logicLabelMap[label.toLowerCase()] || "logic";
    }
    case "custom": {
      const action = (config as Record<string, unknown>).action as string || "";
      const actionMap: Record<string, string> = {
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
        "assert-external-table": "action_assert_external_table",
        "create-file-format": "action_create_file_format",
        "print-variables": "action_print_variables",
        "update-scalar": "action_update_scalar",
        "powerbi-write": "action_powerbi",
        "tableau-write": "action_tableau",
        visualize: "action_visualize",
        email: "action_send_email",
      };
      if (action && actionMap[action]) return actionMap[action];
      return "custom";
    }
    case "join":
      return "join";
    case "merge":
      return "merge";
    case "filter":
      return "filter";
    case "aggregate":
      return "aggregate";
    case "rules":
      return "rules";
    case "import":
      return "import";
    case "destination":
      return "destination";
    case "virtual-object":
      return "virtual_object";
    case "test":
      return "test";
    case "snapshot":
      return "snapshot";
    case "semantic-model":
      return "semantic_model";
    case "domain-model":
      return "domain_model";
    case "s3-load":
      return "s3_load";
    case "source":
    case "source-table": {
      const connector = (config.connector as string) || "generic";
      return `source_${connector.toLowerCase().replace(/\s+/g, "_")}`;
    }
    default:
      return "custom";
  }
}

// ── Placeholder Resolution ──────────────────────────────────────────────────

/**
 * Builds a map of placeholder values from node config.
 * All placeholders are resolved to strings.
 */
function buildPlaceholders(node: CanvasNode): Record<string, string> {
  const { config, label, type } = node;
  // For "transform" nodes, sub-config is nested under config.transformConfig.
  // For all other node types (transform-pipeline, join, filter, aggregate, logic, rules, etc.),
  // fields are stored flat on config directly.
  const tc: Record<string, unknown> = type === "transform" && config.transformConfig
    ? config.transformConfig
    : (config as unknown as Record<string, unknown>);
  const labelSnake = label.toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "");

  const placeholders: Record<string, string> = {
    label,
    label_snake: labelSnake,
    label_snake_sql: labelSnake,
    schema: config.schema || "public",
    schema_sql: config.schema || "public",
    schema_py: config.schema || "public",
    table_name: config.table || label.toLowerCase().replace(/\s+/g, "_"),
    table_name_sql: config.table || label.toLowerCase().replace(/\s+/g, "_"),
    table_name_py: config.table || label.toLowerCase().replace(/\s+/g, "_"),
    connector: config.connector || "generic",
    connector_label: label,
  };

  // Source connector-specific placeholders
  placeholders.bucket_name = (tc.bucket as string) || "my-bucket";
  placeholders.file_path = (tc.path as string) || (tc.filePath as string) || "data/input.csv";
  placeholders.container_name = (tc.container as string) || "my-container";
  placeholders.sftp_host = (tc.host as string) || "sftp.example.com";
  placeholders.kafka_topic = (tc.topic as string) || "pipeline-events";
  placeholders.kinesis_stream = (tc.stream as string) || "my-stream";
  placeholders.api_endpoint = (tc.endpoint as string) || (tc.url as string) || "https://api.example.com/data";

  // All columns
  const columns = Array.isArray(config.columns) ? config.columns : [];
  const allColNames = columns.length > 0
    ? columns.filter((c) => c && c.name).map((c) => c.name).join(", ")
    : "*";
  placeholders.all_columns_sql = allColNames;

  // Source node filter / limit / column selection from wizard step 3
  const _rawFilter = (config as Record<string, unknown>).dataSourceFilter as string || "";
  const _rawLimit = (config as Record<string, unknown>).rowLimit as string || "";
  const _rawSelection = (config as Record<string, unknown>).dataSelection as string || "";
  placeholders.source_where_sql = _rawFilter ? `\nWHERE ${_rawFilter}` : "";
  placeholders.source_limit_sql = _rawLimit ? `\nLIMIT ${_rawLimit}` : "";
  placeholders.source_columns_sql = _rawSelection || allColNames || "*";

  // Dedup placeholders
  const keyCol = (tc.column as string) || "id";
  const keepRule = (tc.keepStrategy as string) || "first";
  const orderBy = (tc.orderBy as string) || keyCol;
  placeholders.key_columns_sql = keyCol;
  placeholders.key_columns_py = `"${keyCol}"`;
  placeholders.key_columns_json = `"${keyCol}"`;
  placeholders.key_columns_yaml = `- ${keyCol}`;
  placeholders.keep_rule = keepRule;
  placeholders.dedup_order_sql = `${orderBy} ${keepRule === "last" ? "DESC" : "ASC"}`;
  placeholders.dedup_order_yaml = orderBy;
  placeholders.dedup_order = orderBy;

  // Typecast placeholders
  const castCol = (tc.column as string) || "value";
  const toType = (tc.toType as string) || "VARCHAR";
  placeholders.typecast_select_sql = `CAST(${castCol} AS ${toType}) AS ${castCol}_casted, *`;
  placeholders.typecast_select_snowsql = `TRY_CAST(${castCol} AS ${toType}) AS ${castCol}_casted, *`;
  placeholders.typecast_rules_py = `("${castCol}", "${toType.toLowerCase()}")`;
  placeholders.typecast_rules_json = `{"column": "${castCol}", "type": "${toType}"}`;
  placeholders.typecast_rules_yaml = `- column: ${castCol}\n          type: ${toType}`;

  // Null handling placeholders
  const nullCol = (tc.column as string) || "value";
  const nullStrategy = (tc.strategy as string) || "static";
  const staticValue = (tc.staticValue as string) || "0";
  if (nullStrategy === "drop") {
    placeholders.null_select_sql = "*";
    placeholders.null_select_snowsql = "*";
    placeholders.null_where_sql = `${nullCol} IS NOT NULL`;
  } else {
    placeholders.null_select_sql = `COALESCE(${nullCol}, ${staticValue}) AS ${nullCol}, *`;
    placeholders.null_select_snowsql = `IFF(${nullCol} IS NULL, ${staticValue}, ${nullCol}) AS ${nullCol}, *`;
    placeholders.null_where_sql = "1=1";
  }
  placeholders.null_rules_py = `("${nullCol}", "${nullStrategy}", "${staticValue}")`;
  placeholders.null_rules_json = `{"column": "${nullCol}", "strategy": "${nullStrategy}", "fill_value": "${staticValue}"}`;
  placeholders.null_rules_yaml = `- column: ${nullCol}\n          strategy: ${nullStrategy}\n          fill_value: "${staticValue}"`;

  // Validate placeholders
  const valCol = (tc.column as string) || "email";
  const valRule = (tc.rule as string) || "not_null";
  placeholders.validate_where_sql = valRule === "not_null" ? `${valCol} IS NOT NULL` : `${valCol} IS NOT NULL`;
  placeholders.validate_rules_py = `("${valCol}", "${valRule}", "")`;
  placeholders.validate_rules_json = `{"column": "${valCol}", "rule": "${valRule}"}`;
  placeholders.validate_rules_yaml = `- column: ${valCol}\n          rule: ${valRule}`;

  // Standardize placeholders
  const stdCol = (tc.column as string) || "name";
  const stdMethod = (tc.method as string) || "trim";
  placeholders.standardize_select_sql = `LOWER(TRIM(${stdCol})) AS ${stdCol}_standardized, *`;
  placeholders.standardize_select_snowsql = `LOWER(TRIM(${stdCol})) AS ${stdCol}_standardized, *`;
  placeholders.standardize_rules_py = `("${stdCol}", "${stdMethod}")`;
  placeholders.standardize_rules_json = `{"column": "${stdCol}", "method": "${stdMethod}"}`;
  placeholders.standardize_rules_yaml = `- column: ${stdCol}\n          method: ${stdMethod}`;

  // PII placeholders
  // Support both legacy singular field (tc.column/tc.strategy) and new multi-select fields (tc.columns/tc.maskingStrategy)
  const piiColumns = Array.isArray(tc.columns) ? tc.columns : [];
  const piiCol = piiColumns.length > 0 ? piiColumns[0] : (tc.column as string) || "ssn";
  const piiStrategy = (tc.maskingStrategy as string) || (tc.strategy as string) || "full_mask";

  // Build multi-column PII select expressions
  const piiSelectParts: string[] = [];
  const piiSelectSnowParts: string[] = [];
  const piiTargetCols = piiColumns.length > 0 ? piiColumns : [piiCol];
  for (const col of piiTargetCols) {
    if (piiStrategy === "hash") {
      piiSelectParts.push(`MD5(${col}) AS ${col}_masked`);
      piiSelectSnowParts.push(`SHA2(${col}, 256) AS ${col}_masked`);
    } else if (piiStrategy === "partial_mask") {
      piiSelectParts.push(`CONCAT(LEFT(${col}, 1), REPEAT('*', LENGTH(${col}) - 2), RIGHT(${col}, 1)) AS ${col}_masked`);
      piiSelectSnowParts.push(`CONCAT(LEFT(${col}, 1), REPEAT('*', LENGTH(${col}) - 2), RIGHT(${col}, 1)) AS ${col}_masked`);
    } else {
      piiSelectParts.push(`REPEAT('*', LENGTH(${col})) AS ${col}_masked`);
      piiSelectSnowParts.push(`REPEAT('*', LENGTH(${col})) AS ${col}_masked`);
    }
  }
  placeholders.pii_select_sql = piiSelectParts.length > 0
    ? `${piiSelectParts.join(",\n  ")}, *`
    : `REPEAT('*', LENGTH(${piiCol})) AS ${piiCol}_masked, *`;
  placeholders.pii_select_snowsql = piiSelectSnowParts.length > 0
    ? `${piiSelectSnowParts.join(",\n  ")}, *`
    : `REPEAT('*', LENGTH(${piiCol})) AS ${piiCol}_masked, *`;
  placeholders.pii_rules_py = piiTargetCols.map((c) => `("${c}", "${piiStrategy}")`).join(", ");
  placeholders.pii_rules_json = piiTargetCols.map((c) => `{"column": "${c}", "method": "${piiStrategy}"}`).join(", ");
  placeholders.pii_rules_yaml = piiTargetCols.map((c) => `- column: ${c}\n          method: ${piiStrategy}`).join("\n        ");

  // Filter placeholders
  const filterCol = (tc.column as string) || "status";
  const filterOp = (tc.operator as string) || "eq";
  const filterVal = (tc.value as string) || "active";
  const opMap: Record<string, string> = { eq: "=", neq: "!=", gt: ">", lt: "<", gte: ">=", lte: "<=", contains: "LIKE", in: "IN" };
  const sqlOp = opMap[filterOp] || "=";
  const sqlVal = filterOp === "contains" ? `'%${filterVal}%'` : filterOp === "in" ? `(${filterVal})` : `'${filterVal}'`;
  placeholders.filter_column = filterCol;
  placeholders.filter_operator = filterOp;
  placeholders.filter_value = filterVal;
  placeholders.filter_value_py = `"${filterVal}"`;
  placeholders.filter_value_json = `"${filterVal}"`;
  placeholders.filter_where_sql = `${filterCol} ${sqlOp} ${sqlVal}`;

  // Join placeholders
  const joinType = (tc.joinType as string) || "inner";
  const leftKey = (tc.leftKey as string) || "id";
  const rightKey = (tc.rightKey as string) || "id";
  placeholders.join_type = joinType;
  placeholders.join_sql_type = joinType.toUpperCase();
  placeholders.join_left_key = leftKey;
  placeholders.join_right_key = rightKey;
  placeholders.join_left_key_py = leftKey;
  placeholders.join_right_key_py = rightKey;
  placeholders.join_how_py = joinType;
  placeholders.left_table = "left_source";
  placeholders.left_table_sql = "{{ ref('left_source') }}";
  placeholders.right_table = "right_source";
  placeholders.right_table_sql = "{{ ref('right_source') }}";
  placeholders.join_select_sql = "l.*, r.*";
  placeholders.join_condition_sql = `l.${leftKey} = r.${rightKey}`;

  // Aggregate placeholders
  const groupBy = Array.isArray(tc.groupBy) ? tc.groupBy : (typeof tc.groupBy === "string" && tc.groupBy ? [tc.groupBy as string] : []);
  // Support both nested aggregations array and flat aggregateFunction/aggregateColumn fields
  const aggFunc = (tc.aggregateFunction as string) || "";
  const aggCol = (tc.aggregateColumn as string) || "";
  const aggAlias = (tc.alias as string) || "";
  const aggregations = Array.isArray(tc.aggregations) ? tc.aggregations :
    (aggFunc && aggCol ? [{ column: aggCol, function: aggFunc.toUpperCase() }] : [{ column: "amount", function: "SUM" }]);
  const aggSelectParts = [
    ...groupBy,
    ...aggregations.map((a) => {
      const alias = aggAlias || `${a.function.toLowerCase()}_${a.column}`;
      return `${a.function}(${a.column}) AS ${alias}`;
    }),
  ];
  placeholders.aggregate_select_sql = aggSelectParts.join(",\n  ");
  placeholders.aggregate_group_by_sql = groupBy.length > 0 ? `GROUP BY ${groupBy.join(", ")}` : "";
  placeholders.group_by_columns_py = groupBy.map((c) => `"${c}"`).join(", ");
  placeholders.group_by_json = groupBy.map((c) => `"${c}"`).join(", ");
  placeholders.group_by_yaml = groupBy.map((c) => `- ${c}`).join("\n        ");
  placeholders.aggregate_metrics_py = aggregations.map((a) => `("${a.function.toLowerCase()}", "${a.column}", "${aggAlias || `${a.function.toLowerCase()}_${a.column}`}")`).join(", ");
  placeholders.aggregate_metrics_json = aggregations.map((a) => `{"function": "${a.function}", "column": "${a.column}"}`).join(", ");
  placeholders.aggregate_metrics_yaml = aggregations.map((a) => `- function: ${a.function}\n          column: ${a.column}`).join("\n        ");

  // DDL placeholders
  const ddlColumns = Array.isArray(config.columns) ? config.columns : [];
  placeholders.column_definitions_sql = ddlColumns.length > 0
    ? ddlColumns.map((c) => {
        const col = c as unknown as Record<string, unknown>;
        let def = `${c.name} ${c.type}`;
        // Add precision/scale for numeric types (e.g., NUMBER(38,0), DECIMAL(10,2))
        const precision = col.precision;
        const scale = col.scale;
        if (precision) {
          def = `${c.name} ${c.type}(${precision}${scale ? `,${scale}` : ""})`;
        }
        // Add default value
        const defaultValue = col.defaultValue as string;
        if (defaultValue) {
          def += ` DEFAULT ${defaultValue}`;
        }
        // NOT NULL constraint
        if (c.nullable === false || col.notNull === true || col.notNull === "Yes") {
          def += " NOT NULL";
        }
        // UNIQUE constraint
        if (col.unique === true || col.unique === "Yes") {
          def += " UNIQUE";
        }
        // Masking policy (Snowflake column-level)
        const colMaskingPolicy = col.maskingPolicy as string;
        if (colMaskingPolicy) {
          def += ` WITH MASKING POLICY ${colMaskingPolicy}`;
        }
        return def;
      }).join(",\n  ")
    : "id INTEGER NOT NULL,\n  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP";
  placeholders.column_definitions_py = placeholders.column_definitions_sql;
  placeholders.column_definitions_json = ddlColumns.length > 0
    ? ddlColumns.map((c) => `{"name": "${c.name}", "type": "${c.type}", "nullable": ${c.nullable !== false}}`).join(", ")
    : `{"name": "id", "type": "INTEGER", "nullable": false}`;
  placeholders.column_definitions_yaml = ddlColumns.length > 0
    ? ddlColumns.map((c) => `- name: ${c.name}\n          type: ${c.type}\n          nullable: ${c.nullable !== false}`).join("\n        ")
    : "- name: id\n          type: INTEGER\n          nullable: false";

  // Create Table DDL options
  const createMethod = (config as Record<string, unknown>).createMethod as string || "create";
  const tableType = (config as Record<string, unknown>).tableType as string || "permanent";
  const ifNotExists = (config as Record<string, unknown>).ifNotExists !== false; // default true
  const primaryKeys = (config as Record<string, unknown>).primaryKeys as string || "";
  const clusteringKeys = (config as Record<string, unknown>).clusteringKeys as string || "";
  const ddlCollation = (config as Record<string, unknown>).ddlCollation as string || "";
  const dataRetention = (config as Record<string, unknown>).dataRetention as string || "";
  const tableComment = (config as Record<string, unknown>).comment as string || "";

  // Build CREATE statement prefix
  let createPrefix = "CREATE";
  if (createMethod === "create_or_replace") createPrefix = "CREATE OR REPLACE";
  const tableTypeClause = tableType !== "permanent" ? ` ${tableType.toUpperCase()}` : "";
  const ifNotExistsClause = ifNotExists && createMethod !== "create_or_replace" ? " IF NOT EXISTS" : "";

  placeholders.create_prefix = createPrefix;
  placeholders.table_type_clause = tableTypeClause;
  placeholders.if_not_exists_clause = ifNotExistsClause;

  // Constraints and options
  placeholders.primary_key_clause = primaryKeys ? `\n  PRIMARY KEY (${primaryKeys})` : "";
  placeholders.clustering_clause = clusteringKeys ? `\nCLUSTER BY (${clusteringKeys})` : "";
  placeholders.collation_clause = ddlCollation ? `\nDEFAULT_DDL_COLLATION = '${ddlCollation}'` : "";
  placeholders.retention_clause = dataRetention ? `\nDATA_RETENTION_TIME_IN_DAYS = ${dataRetention}` : "";
  placeholders.table_comment_clause = tableComment ? `\nCOMMENT = '${tableComment.replace(/'/g, "''")}'` : "";
  const maskingPolicy = (config as Record<string, unknown>).maskingPolicy as string || "";
  placeholders.masking_policy_clause = maskingPolicy ? `\nWITH MASKING POLICY ${maskingPolicy}` : "";

  placeholders.alter_operations_sql = "ADD COLUMN new_column VARCHAR(255)";
  placeholders.alter_operations_py = "ADD COLUMN new_column VARCHAR(255)";
  placeholders.alter_operations_json = `{"action": "add_column", "name": "new_column", "type": "VARCHAR(255)"}`;
  placeholders.alter_operations_yaml = "- action: add_column\n          name: new_column\n          type: VARCHAR(255)";
  placeholders.cluster_keys_sql = ddlColumns.length > 0 ? ddlColumns[0].name : "id";
  placeholders.sql_body = config.code || "SELECT 1;";
  placeholders.sql_body_yaml = (config.code || "SELECT 1;").replace(/\n/g, "\n      ");
  placeholders.sql_body_escaped = (config.code || "SELECT 1;").replace(/"/g, '\\"').replace(/\n/g, "\\n");

  // Transaction placeholders
  const isolationLevel = (config.transformConfig?.isolationLevel as string) || (config as Record<string, unknown>).isolationLevel as string || "read-committed";
  const readOnly = (config as Record<string, unknown>).readOnly as boolean || false;
  const timeoutSeconds = (config as Record<string, unknown>).timeoutSeconds as number || 300;
  placeholders.isolation_level = isolationLevel;
  placeholders.isolation_level_sql = isolationLevel.toUpperCase().replace(/-/g, " ");
  placeholders.isolation_level_py = isolationLevel.toUpperCase().replace(/-/g, "_");
  placeholders.read_only = String(readOnly);
  placeholders.read_only_sql = readOnly ? "READ ONLY" : "";
  placeholders.read_only_bool = String(readOnly);
  placeholders.timeout_seconds = String(timeoutSeconds);
  const commitComment = (config as Record<string, unknown>).comment as string || "";
  placeholders.commit_comment = commitComment;
  placeholders.commit_comment_sql = commitComment ? ` -- ${commitComment}` : "";
  placeholders.commit_comment_py = commitComment ? ` — ${commitComment}` : "";
  const savepoint = (config as Record<string, unknown>).savepoint as string || "";
  const rollbackReason = (config as Record<string, unknown>).reason as string || "";
  placeholders.savepoint = savepoint;
  placeholders.savepoint_sql = savepoint ? ` TO SAVEPOINT ${savepoint}` : "";
  placeholders.rollback_reason = rollbackReason;
  placeholders.rollback_reason_sql = rollbackReason ? ` -- Reason: ${rollbackReason}` : "";
  placeholders.rollback_reason_py = rollbackReason ? ` — Reason: ${rollbackReason}` : "";

  // Merge placeholders
  const mergeKey = (tc.mergeKey as string) || "id";
  placeholders.target_table = config.table || "target_table";
  placeholders.target_table_sql = config.table || "target_table";
  placeholders.source_table = "source_data";
  placeholders.source_table_sql = "source_data";
  placeholders.merge_key = mergeKey;
  placeholders.merge_key_py = mergeKey;
  placeholders.merge_condition_sql = `target.${mergeKey} = source.${mergeKey}`;
  placeholders.merge_update_sql = "target.updated_at = source.updated_at";
  placeholders.merge_insert_cols_sql = mergeKey;
  placeholders.merge_insert_vals_sql = `source.${mergeKey}`;
  placeholders.merge_update_yaml = `- column: updated_at`;
  placeholders.merge_insert_yaml = `- ${mergeKey}`;

  // Logic placeholders
  const logicCondition = (tc.expression as string) || (tc.condition as string) || "1=1";
  placeholders.logic_condition = logicCondition;
  placeholders.logic_condition_sql = logicCondition;
  placeholders.logic_condition_py = logicCondition;
  placeholders.true_branch = "continue";
  placeholders.false_branch = "stop";

  // Rules placeholders
  // Rules / Business Rules placeholders
  const ruleSet = (tc.ruleSet as string) || "custom";
  const failAction = (tc.failAction as string) || "flag";
  const customExpr = (tc.customExpression as string) || "";

  // Support new businessRules config format from the Business Rules modal
  const businessRules = tc.businessRules as { rules?: Array<Record<string, unknown>>; combinator?: string } | undefined;
  if (businessRules && Array.isArray(businessRules.rules) && businessRules.rules.length > 0) {
    const onFailure = (tc.onFailure as string) || "Flag Row";
    const outputCol = (tc.outputColumn as string) || "rule_result";
    const combinator = (businessRules.combinator || "and").toUpperCase();

    // Recursively convert rules to SQL
    function rulesToSQLExpr(rules: Array<Record<string, unknown>>, comb: string): string {
      const parts: string[] = [];
      for (const rule of rules) {
        if (rule.type === "group") {
          const children = (rule.children as Array<Record<string, unknown>>) || [];
          const innerComb = ((rule.combinator as string) || "and").toUpperCase();
          const inner = rulesToSQLExpr(children, innerComb);
          if (inner && inner !== "1=1") parts.push(`(${inner})`);
        } else {
          const col = (rule.column as string) || "";
          const op = (rule.operator as string) || "eq";
          const val = (rule.value as string) || "";
          if (!col) continue;
          const opMap: Record<string, string> = {
            eq: `"${col}" = '${val}'`,
            neq: `"${col}" != '${val}'`,
            gt: `"${col}" > ${isNaN(Number(val)) ? `'${val}'` : val}`,
            lt: `"${col}" < ${isNaN(Number(val)) ? `'${val}'` : val}`,
            gte: `"${col}" >= ${isNaN(Number(val)) ? `'${val}'` : val}`,
            lte: `"${col}" <= ${isNaN(Number(val)) ? `'${val}'` : val}`,
            contains: `"${col}" LIKE '%${val}%'`,
            not_contains: `"${col}" NOT LIKE '%${val}%'`,
            starts_with: `"${col}" LIKE '${val}%'`,
            ends_with: `"${col}" LIKE '%${val}'`,
            in: `"${col}" IN (${val})`,
            not_in: `"${col}" NOT IN (${val})`,
            is_null: `"${col}" IS NULL`,
            is_not_null: `"${col}" IS NOT NULL`,
            between: `"${col}" BETWEEN ${val}`,
            regex: `"${col}" RLIKE '${val}'`,
          };
          parts.push(opMap[op] || `"${col}" = '${val}'`);
        }
      }
      return parts.length > 0 ? parts.join(` ${comb} `) : "1=1";
    }

    const conditions = rulesToSQLExpr(businessRules.rules, combinator);

    if (onFailure.toLowerCase().includes("reject")) {
      // Reject mode: filter out failing rows
      placeholders.rules_select_sql = `SELECT *\nFROM source_data\nWHERE ${conditions};`;
      placeholders.rules_case_sql = conditions;
    } else {
      // Flag mode: add a result column
      placeholders.rules_select_sql = `SELECT *,\n  CASE WHEN (${conditions}) THEN 'pass' ELSE 'fail' END AS "${outputCol}"\nFROM source_data;`;
      placeholders.rules_case_sql = `CASE WHEN (${conditions}) THEN 'pass' ELSE 'fail' END AS "${outputCol}"`;
    }
  } else if (customExpr) {
    placeholders.rules_case_sql = `CASE WHEN ${customExpr} THEN '${failAction}' ELSE 'pass' END AS rule_result`;
    placeholders.rules_select_sql = `SELECT *,\n  CASE WHEN ${customExpr} THEN '${failAction}' ELSE 'pass' END AS rule_result\nFROM source_data;`;
  } else {
    placeholders.rules_case_sql = `CASE WHEN 1=1 THEN 'pass' ELSE 'fail' END AS rule_result`;
    placeholders.rules_select_sql = `SELECT *,\n  CASE WHEN 1=1 THEN 'pass' ELSE 'fail' END AS rule_result\nFROM source_data;`;
  }
  placeholders.rules_body_py = `df["rule_result"] = df.apply(lambda row: "${failAction}" if ${(customExpr || "True").replace(/(\w+)/g, 'row["$1"]').replace(/row\["(\d+)"\]/g, '$1')} else "pass", axis=1)`;
  placeholders.rules_json = `{"name": "${ruleSet}", "condition": "${customExpr || '1=1'}", "fail_action": "${failAction}"}`;
  placeholders.rules_yaml = `- name: ${ruleSet}\n          condition: "${customExpr || '1=1'}"\n          fail_action: ${failAction}`;

  // Import placeholders
  const importSource = (tc.path as string) || (tc.sourcePath as string) || "s3://bucket/data/";
  const fileFormat = (tc.source as string) || (tc.fileFormat as string) || "csv";
  placeholders.import_source = importSource;
  placeholders.import_source_sql = importSource;
  placeholders.import_source_py = importSource;
  placeholders.file_format = fileFormat;
  placeholders.file_format_sql = fileFormat.toUpperCase();
  placeholders.file_format_py = fileFormat;
  placeholders.stage_name_sql = "my_stage";

  // Virtual Object placeholders
  const voFields = config.voFields || [];
  const voJoins = config.voJoins || [];
  placeholders.vo_select_sql = voFields.length > 0
    ? voFields.map((f) => `${f.sourceTable}.${f.sourceField} AS ${f.alias}`).join(",\n  ")
    : "*";
  placeholders.vo_from_sql = voFields.length > 0 && voFields[0].sourceTable
    ? voFields[0].sourceTable
    : "source_table";
  placeholders.vo_joins_sql = voJoins.length > 0
    ? voJoins.map((j) => `${j.joinType} ${j.toTable} ON ${j.fromTable}.${j.fromKey} = ${j.toTable}.${j.toKey}`).join("\n")
    : "";
  placeholders.vo_fields_json = voFields.length > 0
    ? voFields.map((f) => `{"alias": "${f.alias}", "source_table": "${f.sourceTable}", "source_field": "${f.sourceField}"}`).join(", ")
    : `{"alias": "id", "source_table": "source_table", "source_field": "id"}`;
  placeholders.vo_joins_json = voJoins.length > 0
    ? voJoins.map((j) => `{"join_type": "${j.joinType}", "from": "${j.fromTable}.${j.fromKey}", "to": "${j.toTable}.${j.toKey}"}`).join(", ")
    : "";
  placeholders.vo_fields_yaml = voFields.length > 0
    ? voFields.map((f) => `- alias: ${f.alias}\n          source_table: ${f.sourceTable}\n          source_field: ${f.sourceField}`).join("\n        ")
    : "- alias: id\n          source_table: source_table\n          source_field: id";
  placeholders.vo_joins_yaml = voJoins.length > 0
    ? voJoins.map((j) => `- join_type: ${j.joinType}\n          from: ${j.fromTable}.${j.fromKey}\n          to: ${j.toTable}.${j.toKey}`).join("\n        ")
    : "[]";
  placeholders.vo_params_py = "df: pd.DataFrame";
  placeholders.vo_body_py = "result = df";

  // Test placeholders
  placeholders.test_condition_sql = "id IS NULL";
  placeholders.test_condition_py = "df['id'].isna()";
  placeholders.test_condition = "id IS NOT NULL";
  placeholders.test_definitions_yaml = "- not_null:\n          column_name: id";

  // Snapshot placeholders
  const snapshotKey = (config as Record<string, unknown>).uniqueKey as string || "id";
  const snapshotStrategy = (config as Record<string, unknown>).strategy as string || "timestamp";
  const snapshotUpdatedAt = (config as Record<string, unknown>).updatedAt as string || "updated_at";
  placeholders.snapshot_key = snapshotKey;
  placeholders.snapshot_key_sql = snapshotKey;
  placeholders.snapshot_key_py = snapshotKey;
  placeholders.snapshot_strategy = snapshotStrategy;
  placeholders.snapshot_strategy_sql = snapshotStrategy;
  placeholders.snapshot_updated_at = snapshotUpdatedAt;
  placeholders.snapshot_updated_at_sql = snapshotUpdatedAt;

  // Semantic Model placeholders
  const semanticEntities = config.semanticModelEntities || [];
  placeholders.semantic_entities_sql = semanticEntities.map((e) => e.name).join(", ") || "entity1, entity2";
  placeholders.semantic_entities_py = semanticEntities.map((e) => e.name).join(", ") || "entity1, entity2";
  placeholders.semantic_entities_json = semanticEntities.length > 0
    ? semanticEntities.map((e) => `{"name": "${e.name}", "description": "${e.description}"}`).join(", ")
    : `{"name": "entity1", "description": "Primary entity"}`;
  placeholders.semantic_entities_yaml = semanticEntities.length > 0
    ? semanticEntities.map((e) => `- name: ${e.name}\n          description: "${e.description}"`).join("\n        ")
    : "- name: entity1\n          description: \"Primary entity\"";
  placeholders.semantic_select_sql = semanticEntities.length > 0
    ? semanticEntities.map((e) => e.sourceTables?.[0]?.name || "source").map((t) => `${t}.*`).join(", ")
    : "*";
  placeholders.semantic_from_sql = semanticEntities.length > 0 && semanticEntities[0].sourceTables?.[0]
    ? semanticEntities[0].sourceTables[0].name
    : "source_table";
  placeholders.semantic_params_py = "dfs: dict";
  placeholders.semantic_body_py = "result = list(dfs.values())[0] if dfs else pd.DataFrame()";
  placeholders.semantic_measures_yaml = "[]";

  // Domain Model placeholders
  const domainEntities = config.domainModelEntities || [];
  const domainEvents = config.domainModelEvents || [];
  const domainRules = config.domainModelRules || [];
  placeholders.domain_industry = config.domainModelIndustry || "general";
  placeholders.domain_industry_sql = config.domainModelIndustry || "general";
  placeholders.domain_industry_py = config.domainModelIndustry || "general";
  placeholders.domain_entities_sql = domainEntities.map((e) => e.name).join(", ") || "entity1";
  placeholders.domain_entities_py = domainEntities.map((e) => e.name).join(", ") || "entity1";
  placeholders.domain_entities_json = domainEntities.length > 0
    ? domainEntities.map((e) => `{"name": "${e.name}", "description": "${e.description}"}`).join(", ")
    : `{"name": "entity1", "description": "Primary entity"}`;
  placeholders.domain_entities_yaml = domainEntities.length > 0
    ? domainEntities.map((e) => `- name: ${e.name}\n          description: "${e.description}"`).join("\n        ")
    : "- name: entity1\n          description: \"Primary entity\"";
  placeholders.domain_events_json = domainEvents.length > 0
    ? domainEvents.map((e) => `{"name": "${e.name}", "classification": "${e.classification}"}`).join(", ")
    : "[]";
  placeholders.domain_events_yaml = domainEvents.length > 0
    ? domainEvents.map((e) => `- name: ${e.name}\n          classification: ${e.classification}`).join("\n        ")
    : "[]";
  placeholders.domain_rules_json = domainRules.length > 0
    ? domainRules.map((r) => `{"name": "${r.name}", "priority": ${r.priority}}`).join(", ")
    : "[]";
  placeholders.domain_rules_yaml = domainRules.length > 0
    ? domainRules.map((r) => `- name: ${r.name}\n          priority: ${r.priority}`).join("\n        ")
    : "[]";
  placeholders.domain_select_sql = "*";
  placeholders.domain_from_sql = domainEntities.length > 0 && domainEntities[0].sourceTables?.[0]
    ? domainEntities[0].sourceTables[0].name
    : "source_table";
  placeholders.domain_params_py = "dfs: dict";
  placeholders.domain_body_py = "result = list(dfs.values())[0] if dfs else pd.DataFrame()";

  // Transform Pipeline placeholders
  placeholders.pipeline_id = config.transformationPipelineId || "pipeline_001";
  placeholders.pipeline_id_sql = config.transformationPipelineId || "pipeline_001";
  placeholders.pipeline_id_py = config.transformationPipelineId || "pipeline_001";

  // Custom placeholders
  placeholders.custom_sql = config.code || "-- Custom SQL\nSELECT * FROM source_data;";
  placeholders.custom_python = config.code || "import pandas as pd\n\ndef transform(df: pd.DataFrame) -> pd.DataFrame:\n    # Custom transformation\n    return df";
  placeholders.custom_expression = config.code || "custom expression";

  // Prepare category placeholders
  placeholders.row_count = "100";
  placeholders.limit_count = "1000";
  placeholders.multi_edit_select_sql = allColNames;
  placeholders.multi_rename_select_sql = columns.length > 0
    ? columns.filter((c) => c && c.name).map((c) => `${c.name} AS ${c.name.toLowerCase()}`).join(",\n  ")
    : "* -- rename columns here";
  placeholders.order_by_columns_sql = keyCol;
  placeholders.order_by_columns_py = `"${keyCol}"`;
  placeholders.reformat_select_sql = allColNames;

  // Regex / Text to Columns placeholders
  placeholders.regex_column = (tc.column as string) || "text_column";
  placeholders.regex_pattern = (tc.pattern as string) || "([A-Za-z]+)";
  placeholders.split_column = (tc.column as string) || "full_name";
  placeholders.split_delimiter = (tc.delimiter as string) || ",";

  // Logic node placeholders
  placeholders.iterator_pattern = (tc.pattern as string) || "*.csv";
  placeholders.iterator_values = "'value1', 'value2', 'value3'";
  placeholders.iterator_values_sql = "('value1'), ('value2'), ('value3')";
  placeholders.iterator_values_py = "\"value1\", \"value2\", \"value3\"";
  placeholders.iterator_start = String((tc.start as number) || 1);
  placeholders.iterator_end = String((tc.end as number) || 10);
  placeholders.iterator_step = String((tc.step as number) || 1);
  placeholders.iterator_count = String(((tc.end as number) || 10) - ((tc.start as number) || 1));
  placeholders.loop_count = String((tc.count as number) || 5);
  placeholders.retry_max = String((tc.maxRetries as number) || 3);
  placeholders.retry_delay = String((tc.delay as number) || 5);

  // Pivot / Unpivot placeholders
  placeholders.pivot_column = (tc.pivotColumn as string) || "category";
  placeholders.pivot_value_column = (tc.valueColumn as string) || "amount";
  placeholders.pivot_agg_function = (tc.aggFunction as string) || "SUM";
  placeholders.pivot_values_sql = "'A', 'B', 'C'";
  placeholders.unpivot_value_column = (tc.valueColumn as string) || "value";
  placeholders.unpivot_name_column = (tc.nameColumn as string) || "metric";
  placeholders.unpivot_columns_sql = "col_a, col_b, col_c";
  placeholders.unpivot_columns_py = "\"col_a\", \"col_b\", \"col_c\"";

  // Action node placeholders
  placeholders.email_integration = "email_integration";
  placeholders.email_to = "team@company.com";
  placeholders.email_subject = "Pipeline Notification";
  placeholders.email_body = "Pipeline completed successfully.";
  placeholders.webhook_url = "https://hooks.example.com/pipeline";
  placeholders.webhook_payload = "{}";
  placeholders.webhook_payload_py = "{}";
  placeholders.script_name = "transform_script";
  placeholders.sns_topic = "arn:aws:sns:region:account:topic";
  placeholders.sns_message = "Pipeline event";
  placeholders.sqs_queue = "https://sqs.region.amazonaws.com/account/queue";
  placeholders.sqs_message = "Pipeline event";
  placeholders.azure_conn_str = "DefaultEndpointsProtocol=https;...";
  placeholders.azure_queue = "pipeline-events";
  placeholders.azure_message = "Pipeline event";
  placeholders.pubsub_topic = "projects/project-id/topics/pipeline-events";
  placeholders.pubsub_message = "Pipeline event";
  placeholders.cw_namespace = "DataAgentX/Pipelines";
  placeholders.cw_metric = "PipelineExecution";
  // Alter Warehouse — operation-aware placeholders
  const whName = (tc.warehouseName as string) || "COMPUTE_WH";
  // Assert External Table placeholders
  const aetCfg = config as Record<string, unknown>;
  placeholders.database = (aetCfg.database as string) || "MY_DATABASE";
  placeholders.tableName = (aetCfg.tableName as string) || "MY_EXTERNAL_TABLE";
  placeholders.expectedColumnCount = String((aetCfg.expectedColumnCount as string | number) || "");

  const whOperation = (tc.operation as string) || "resize";
  const whSize = ((tc.warehouseSize as string) || "MEDIUM").toUpperCase();
  const whAutoSuspend = String((tc.autoSuspend as number) ?? 600);
  const whAutoResume = ((tc.autoResume as string) || "true").toUpperCase();
  placeholders.warehouse_name = whName;
  placeholders.warehouse_size = whSize;
  placeholders.warehouse_operation = whOperation;
  placeholders.warehouse_auto_suspend = whAutoSuspend;
  placeholders.warehouse_auto_resume = whAutoResume;
  // Build the operation-specific SET clause for SQL templates
  if (whOperation === "suspend") {
    placeholders.warehouse_operation_sql = `ALTER WAREHOUSE ${whName} SUSPEND;`;
  } else if (whOperation === "resume") {
    placeholders.warehouse_operation_sql = `ALTER WAREHOUSE ${whName} RESUME;`;
  } else if (whOperation === "set-properties") {
    placeholders.warehouse_operation_sql = `ALTER WAREHOUSE ${whName} SET AUTO_SUSPEND = ${whAutoSuspend} AUTO_RESUME = ${whAutoResume};`;
  } else {
    placeholders.warehouse_operation_sql = `ALTER WAREHOUSE ${whName} SET WAREHOUSE_SIZE = '${whSize}';`;
  }
  placeholders.scalar_name = "row_count";
  placeholders.scalar_value = "0";
  placeholders.scalar_value_py = "0";
  placeholders.powerbi_dataset = "pipeline_output";
  placeholders.tableau_project = "Analytics";

  // S3 Load placeholders
  if (type === "s3-load") {
    const cfg = config as Record<string, unknown>;
    const s3Database = (cfg.targetDatabase as string) || (cfg.database as string) || (cfg.stageDatabase as string) || "MY_DB";
    const s3Schema = (cfg.targetSchema as string) || (cfg.schema as string) || "PUBLIC";
    const s3TargetTable = (cfg.targetTable as string) || "MY_TABLE";
    const s3StageDatabase = (cfg.stageDatabase as string) || (cfg.database as string) || s3Database;
    const s3StageSchema = (cfg.stageSchema as string) || (cfg.schema as string) || "STAGE";
    const s3StageName = (cfg.stageName as string) || "my_stage";
    const s3Prefix = (cfg.s3Prefix as string) || "";
    const s3Pattern = (cfg.pattern as string) || "";
    const s3LoadColumns = (cfg.loadColumns as string) || "";
    const s3FileType = (cfg.fileType as string) || "";
    const s3Compression = (cfg.compression as string) || "";
    const s3MatchByColumnName = cfg.matchByColumnName as boolean | undefined;
    const s3RecordDelimiter = (cfg.recordDelimiter as string) || "";
    const s3FieldDelimiter = (cfg.fieldDelimiter as string) || "";
    const s3SkipHeader = cfg.skipHeader as number | undefined;
    const s3SkipBlankLines = cfg.skipBlankLines as boolean | undefined;
    const s3DateFormat = (cfg.dateFormat as string) || "";
    const s3TimeFormat = (cfg.timeFormat as string) || "";
    const s3TimestampFormat = (cfg.timestampFormat as string) || "";
    const s3Escape = (cfg.escape as string) || "";
    const s3EscapeUnenclosed = (cfg.escapeUnenclosedField as string) || "";
    const s3TrimSpace = cfg.trimSpace as boolean | undefined;
    const s3FieldOptionallyEnclosed = (cfg.fieldOptionallyEnclosed as string) || "";
    const s3NullIf = (cfg.nullIf as string) || "";
    const s3OnError = (cfg.onError as string) || "";
    const s3SizeLimit = cfg.sizeLimit as number | undefined;
    const s3Purge = cfg.purge as boolean | undefined;
    const s3TruncateColumns = cfg.truncateColumns as boolean | undefined;
    const s3Force = cfg.force as boolean | undefined;
    const s3ErrorOnColumnCount = cfg.errorOnColumnCountMismatch as boolean | undefined;
    const s3EmptyFieldAsNull = cfg.emptyFieldAsNull as boolean | undefined;
    const s3ReplaceInvalidChars = cfg.replaceInvalidCharacters as boolean | undefined;
    const s3EncodingType = (cfg.encodingType as string) || "";

    placeholders.s3_database = s3Database;
    placeholders.s3_schema = s3Schema;
    placeholders.s3_target_table = s3TargetTable;
    placeholders.s3_stage_database = s3StageDatabase;
    placeholders.s3_stage_schema = s3StageSchema;
    placeholders.s3_stage_name = s3StageName;
    placeholders.s3_prefix_clause = s3Prefix ? `/${s3Prefix}` : "";
    placeholders.s3_load_columns_clause = s3LoadColumns ? ` (${s3LoadColumns})` : "";

    // Build FILE_FORMAT clause
    const formatParts: string[] = [];
    if (s3FileType) formatParts.push(`TYPE = '${s3FileType}'`);
    if (s3Compression) formatParts.push(`COMPRESSION = '${s3Compression}'`);
    if (s3RecordDelimiter) formatParts.push(`RECORD_DELIMITER = '${s3RecordDelimiter}'`);
    if (s3FieldDelimiter) formatParts.push(`FIELD_DELIMITER = '${s3FieldDelimiter}'`);
    if (s3SkipHeader !== undefined && s3SkipHeader !== null) formatParts.push(`SKIP_HEADER = ${s3SkipHeader}`);
    if (s3SkipBlankLines !== undefined && s3SkipBlankLines !== null) formatParts.push(`SKIP_BLANK_LINES = ${String(s3SkipBlankLines).toUpperCase()}`);
    if (s3DateFormat) formatParts.push(`DATE_FORMAT = '${s3DateFormat}'`);
    if (s3TimeFormat) formatParts.push(`TIME_FORMAT = '${s3TimeFormat}'`);
    if (s3TimestampFormat) formatParts.push(`TIMESTAMP_FORMAT = '${s3TimestampFormat}'`);
    if (s3Escape) formatParts.push(`ESCAPE = '${s3Escape}'`);
    if (s3EscapeUnenclosed) formatParts.push(`ESCAPE_UNENCLOSED_FIELD = '${s3EscapeUnenclosed}'`);
    if (s3TrimSpace !== undefined && s3TrimSpace !== null) formatParts.push(`TRIM_SPACE = ${String(s3TrimSpace).toUpperCase()}`);
    if (s3FieldOptionallyEnclosed) formatParts.push(`FIELD_OPTIONALLY_ENCLOSED_BY = '${s3FieldOptionallyEnclosed}'`);
    if (s3NullIf) formatParts.push(`NULL_IF = '${s3NullIf}'`);
    placeholders.s3_file_format_clause = formatParts.length > 0 ? `FILE_FORMAT = (${formatParts.join(", ")})\n` : "";

    // Pattern clause
    placeholders.s3_pattern_clause = s3Pattern ? `PATTERN = '${s3Pattern}'\n` : "";

    // Options clause
    const optionParts: string[] = [];
    if (s3OnError) optionParts.push(`ON_ERROR = '${s3OnError}'`);
    if (s3SizeLimit !== undefined && s3SizeLimit !== null) optionParts.push(`SIZE_LIMIT = ${s3SizeLimit}`);
    if (s3Purge !== undefined && s3Purge !== null) optionParts.push(`PURGE = ${String(s3Purge).toUpperCase()}`);
    if (s3TruncateColumns !== undefined && s3TruncateColumns !== null) optionParts.push(`TRUNCATECOLUMNS = ${String(s3TruncateColumns).toUpperCase()}`);
    if (s3Force !== undefined && s3Force !== null) optionParts.push(`FORCE = ${String(s3Force).toUpperCase()}`);
    if (s3ErrorOnColumnCount !== undefined && s3ErrorOnColumnCount !== null) optionParts.push(`ERROR_ON_COLUMN_COUNT_MISMATCH = ${String(s3ErrorOnColumnCount).toUpperCase()}`);
    if (s3EmptyFieldAsNull !== undefined && s3EmptyFieldAsNull !== null) optionParts.push(`EMPTY_FIELD_AS_NULL = ${String(s3EmptyFieldAsNull).toUpperCase()}`);
    if (s3ReplaceInvalidChars !== undefined && s3ReplaceInvalidChars !== null) optionParts.push(`REPLACE_INVALID_CHARACTERS = ${String(s3ReplaceInvalidChars).toUpperCase()}`);
    if (s3EncodingType) optionParts.push(`ENCODING_TYPE = '${s3EncodingType}'`);
    // Default MATCH_BY_COLUMN_NAME to true for Parquet/AVRO/ORC (required for multi-column loads)
    const effectiveMatchByColumn = s3MatchByColumnName ?? ["PARQUET", "AVRO", "ORC"].includes(s3FileType.toUpperCase());
    if (effectiveMatchByColumn) optionParts.push(`MATCH_BY_COLUMN_NAME = 'CASE_INSENSITIVE'`);
    placeholders.s3_options_clause = optionParts.length > 0 ? optionParts.join("\n") + "\n" : "";
  }

  return placeholders;
}

// ── Template Interpolation ──────────────────────────────────────────────────

/**
 * Replaces all {{placeholder}} tokens in a template string with values from the map.
 * Unresolved placeholders are left as empty strings.
 */
function interpolate(template: string, placeholders: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    return placeholders[key] ?? "";
  });
}

/**
 * Replaces {{placeholder}} tokens with values from the map.
 * Unlike `interpolate`, unresolved placeholders are LEFT AS-IS (not replaced with "").
 */
export function interpolateWithFallthrough(
  template: string,
  variables: Record<string, string>
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
    return variables[key] !== undefined ? variables[key] : match;
  });
}

// ── Public API ──────────────────────────────────────────────────────────────

/**
 * Generate all 5 language code outputs for a node using the template system.
 * Uses store-first resolution with static JSON fallback.
 * Falls back gracefully if a template key is not found.
 *
 * Optionally accepts pipeline-level variables that are resolved AFTER node-config
 * placeholders, giving node-config precedence on name collisions.
 *
 * Requirements: 4.1, 4.3, 4.4
 */
export function generateFromTemplates(
  node: CanvasNode,
  pipelineVariables?: Record<string, string>
): LanguageMap {
  const templateKey = getTemplateKey(node);
  const placeholders = buildPlaceholders(node);

  // Try exact template key first, then fall back to generic "source_table" for source nodes
  const fallbackKey = (node.type === "source-table" || node.type === "source") ? "source_table" : "custom";

  const sqlTemplate = resolveTemplate(templateKey, "sql") || resolveTemplate(fallbackKey, "sql") || "";
  const pythonTemplate = resolveTemplate(templateKey, "python") || resolveTemplate(fallbackKey, "python") || "";
  const yamlTemplate = resolveTemplate(templateKey, "yaml") || resolveTemplate(fallbackKey, "yaml") || "";
  const jsonTemplate = resolveTemplate(templateKey, "json") || resolveTemplate(fallbackKey, "json") || "";
  const snowsqlTemplate = resolveTemplate(templateKey, "snowsql") || resolveTemplate(fallbackKey, "snowsql") || "";

  // First pass: resolve with node-config placeholders
  let sql = sqlTemplate ? interpolate(sqlTemplate, placeholders) : `-- No template for: ${node.type}`;
  let python = pythonTemplate ? interpolate(pythonTemplate, placeholders) : `# No template for: ${node.type}`;
  let yaml = yamlTemplate ? interpolate(yamlTemplate, placeholders) : `# No template for: ${node.type}`;
  let json = jsonTemplate ? interpolate(jsonTemplate, placeholders) : `{"error": "No template for: ${node.type}"}`;
  let snowsql = snowsqlTemplate ? interpolate(snowsqlTemplate, placeholders) : `-- No template for: ${node.type}`;

  // Second pass: resolve pipeline variables (unmatched tokens remain as literals)
  if (pipelineVariables && Object.keys(pipelineVariables).length > 0) {
    sql = interpolateWithFallthrough(sql, pipelineVariables);
    python = interpolateWithFallthrough(python, pipelineVariables);
    yaml = interpolateWithFallthrough(yaml, pipelineVariables);
    json = interpolateWithFallthrough(json, pipelineVariables);
    snowsql = interpolateWithFallthrough(snowsql, pipelineVariables);
  }

  return { sql, python, yaml, json, snowsql };
}

/**
 * Get the template key for a node (useful for debugging).
 */
export function getNodeTemplateKey(node: CanvasNode): string {
  return getTemplateKey(node);
}
