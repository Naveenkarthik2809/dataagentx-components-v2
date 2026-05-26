/**
 * Pipeline Workspace — Node Config Schemas and Category/Card metadata.
 *
 * This is the single source of truth for all node configuration schemas
 * and the Add Node Sidebar category/card data. Loaded by the Workspace Store
 * on initialization. No component should import from this file directly.
 */

import type {
  NodeConfigSchema,
  NodeCategory,
  NodeCardMeta,
  ConfigField,
  ConfigFieldType,
} from "../types";

import type { AuthField } from "@/lib/mock/generators/connection-wizard";

export { connectorAuthConfigs } from "@/lib/mock/generators/connection-wizard";

// ── Auth Field → Config Field Mapping Utility ───────────────────────────────

/**
 * Maps connection wizard AuthField definitions to the ConfigField format
 * used by the dynamic config sidebar.
 *
 * Mapping rules:
 * - AuthField "text" → ConfigField "text"
 * - AuthField "password" → ConfigField "text" (with description noting sensitivity)
 * - AuthField "select" → ConfigField "select"
 * - AuthField "toggle" → ConfigField "boolean"
 */
export function mapAuthFieldsToConfigFields(
  authFields: AuthField[],
  startingOrder: number = 1
): ConfigField[] {
  return authFields.map((field, index) => {
    const typeMap: Record<string, ConfigFieldType> = {
      text: "text",
      password: "text",
      select: "select",
      toggle: "boolean",
    };

    const mappedType: ConfigFieldType = typeMap[field.type] ?? "text";

    // Build description: use placeholder as fallback, add sensitivity note for password fields
    let description: string | undefined = field.placeholder;
    if (field.type === "password") {
      description = description
        ? `${description} (sensitive)`
        : "Sensitive field";
    }

    // Map AuthField validation to ConfigFieldValidation
    const validation = field.required || field.validation
      ? {
          ...(field.required ? { required: true } : {}),
          ...(field.validation?.minLength !== undefined ? { minLength: field.validation.minLength } : {}),
          ...(field.validation?.maxLength !== undefined ? { maxLength: field.validation.maxLength } : {}),
          ...(field.validation?.pattern ? { pattern: field.validation.pattern } : {}),
        }
      : undefined;

    const configField: ConfigField = {
      name: field.name,
      type: mappedType,
      label: field.label,
      ...(description ? { description } : {}),
      ...(field.defaultValue !== undefined ? { defaultValue: field.defaultValue } : {}),
      ...(field.options ? { options: field.options.map((o) => typeof o === "string" ? { label: o, value: o } : o) } : {}),
      ...(validation && Object.keys(validation).length > 0 ? { validation } : {}),
      order: startingOrder + index,
    };

    return configField;
  });
}

// ── Shared Options ──────────────────────────────────────────────────────────

const SHARED_DATABASE_OPTIONS = [
  { label: "SNOWFLAKE", value: "SNOWFLAKE" },
  { label: "ANALYTICS_DB", value: "ANALYTICS_DB" },
  { label: "RAW_DB", value: "RAW_DB" },
  { label: "STAGING_DB", value: "STAGING_DB" },
];

const SHARED_SCHEMA_OPTIONS = [
  { label: "[Environment Default]", value: "environment-default" },
  { label: "PUBLIC", value: "PUBLIC" },
  { label: "STAGING", value: "STAGING" },
  { label: "RAW", value: "RAW" },
  { label: "ANALYTICS", value: "ANALYTICS" },
  { label: "MARTS", value: "MARTS" },
];

const SHARED_STORAGE_OPTIONS = [
  { label: "Local", value: "local" },
  { label: "S3", value: "s3" },
  { label: "GCS", value: "gcs" },
  { label: "Azure Blob", value: "azure-blob" },
  { label: "SFTP", value: "sftp" },
];

const SHARED_HTTP_METHOD_OPTIONS = [
  { label: "GET", value: "GET" },
  { label: "POST", value: "POST" },
  { label: "PUT", value: "PUT" },
  { label: "PATCH", value: "PATCH" },
  { label: "DELETE", value: "DELETE" },
];

const SHARED_AGGREGATE_FUNCTION_OPTIONS = [
  { label: "SUM", value: "SUM" },
  { label: "COUNT", value: "COUNT" },
  { label: "AVG", value: "AVG" },
  { label: "MIN", value: "MIN" },
  { label: "MAX", value: "MAX" },
];

const SHARED_WRITE_MODE_OPTIONS = [
  { label: "Append", value: "append" },
  { label: "Overwrite", value: "overwrite" },
];

const SHARED_AUTH_METHOD_OPTIONS = [
  { label: "OAuth 2.0", value: "oauth2" },
  { label: "Service Account", value: "service-account" },
  { label: "API Key", value: "api-key" },
];

/**
 * Returns database options based on the selected runtime environment.
 * Used by DDL/Transaction node config forms to show runtime-specific databases.
 */
export function getRuntimeDatabases(runtime: string): Array<{ label: string; value: string }> {
  switch (runtime) {
    case "snowflake":
      return [
        { label: "SNOWFLAKE", value: "SNOWFLAKE" },
        { label: "ANALYTICS_DB", value: "ANALYTICS_DB" },
        { label: "RAW_DB", value: "RAW_DB" },
        { label: "STAGING_DB", value: "STAGING_DB" },
      ];
    case "databricks":
      return [
        { label: "hive_metastore", value: "hive_metastore" },
        { label: "unity_catalog", value: "unity_catalog" },
        { label: "analytics", value: "analytics" },
        { label: "raw", value: "raw" },
      ];
    case "dataagentx":
      return [
        { label: "default", value: "default" },
        { label: "analytics", value: "analytics" },
        { label: "staging", value: "staging" },
        { label: "raw", value: "raw" },
      ];
    default:
      return SHARED_DATABASE_OPTIONS;
  }
}

/**
 * Returns schema options based on the selected runtime environment.
 */
export function getRuntimeSchemas(runtime: string): Array<{ label: string; value: string }> {
  switch (runtime) {
    case "snowflake":
      return [
        { label: "[Environment Default]", value: "environment-default" },
        { label: "PUBLIC", value: "PUBLIC" },
        { label: "STAGING", value: "STAGING" },
        { label: "RAW", value: "RAW" },
        { label: "ANALYTICS", value: "ANALYTICS" },
        { label: "MARTS", value: "MARTS" },
        { label: "INFORMATION_SCHEMA", value: "INFORMATION_SCHEMA" },
      ];
    case "databricks":
      return [
        { label: "default", value: "default" },
        { label: "bronze", value: "bronze" },
        { label: "silver", value: "silver" },
        { label: "gold", value: "gold" },
      ];
    case "dataagentx":
      return [
        { label: "public", value: "public" },
        { label: "staging", value: "staging" },
        { label: "raw", value: "raw" },
        { label: "analytics", value: "analytics" },
      ];
    default:
      return SHARED_SCHEMA_OPTIONS;
  }
}

// ── Runtime Schema Tree Data ────────────────────────────────────────────────

/**
 * Full schema tree data for each runtime environment.
 * Used by the Schema Browser, DDL operations, and Target Table selection.
 * Structure: databases → schemas → tables → columns (with types and row count estimates)
 */

export interface RuntimeColumn {
  name: string;
  type: string;
  nullable?: boolean;
}

export interface RuntimeTable {
  name: string;
  columns: RuntimeColumn[];
  rowCountEstimate: number;
}

export interface RuntimeSchema {
  name: string;
  tables: RuntimeTable[];
}

export interface RuntimeDatabase {
  name: string;
  schemas: RuntimeSchema[];
}

export interface RuntimeSchemaTree {
  databases: RuntimeDatabase[];
}

const snowflakeSchemaTree: RuntimeSchemaTree = {
  databases: [
    {
      name: "ANALYTICS_DB",
      schemas: [
        {
          name: "PUBLIC",
          tables: [
            {
              name: "CUSTOMER_DIM",
              columns: [
                { name: "CUSTOMER_ID", type: "INTEGER", nullable: false },
                { name: "FIRST_NAME", type: "STRING", nullable: false },
                { name: "LAST_NAME", type: "STRING", nullable: false },
                { name: "EMAIL", type: "STRING", nullable: true },
                { name: "CREATED_AT", type: "TIMESTAMP", nullable: false },
                { name: "SEGMENT", type: "STRING", nullable: true },
              ],
              rowCountEstimate: 125000,
            },
            {
              name: "ORDER_FACT",
              columns: [
                { name: "ORDER_ID", type: "INTEGER", nullable: false },
                { name: "CUSTOMER_ID", type: "INTEGER", nullable: false },
                { name: "ORDER_DATE", type: "TIMESTAMP", nullable: false },
                { name: "TOTAL_AMOUNT", type: "DECIMAL", nullable: false },
                { name: "STATUS", type: "STRING", nullable: false },
                { name: "DISCOUNT", type: "DECIMAL", nullable: true },
              ],
              rowCountEstimate: 2400000,
            },
            {
              name: "PRODUCT_DIM",
              columns: [
                { name: "PRODUCT_ID", type: "INTEGER", nullable: false },
                { name: "NAME", type: "STRING", nullable: false },
                { name: "CATEGORY", type: "STRING", nullable: true },
                { name: "PRICE", type: "DECIMAL", nullable: false },
                { name: "SKU", type: "STRING", nullable: false },
              ],
              rowCountEstimate: 8500,
            },
          ],
        },
        {
          name: "STAGING",
          tables: [
            {
              name: "RAW_EVENTS",
              columns: [
                { name: "EVENT_ID", type: "STRING", nullable: false },
                { name: "EVENT_TYPE", type: "STRING", nullable: false },
                { name: "PAYLOAD", type: "STRING", nullable: true },
                { name: "RECEIVED_AT", type: "TIMESTAMP", nullable: false },
              ],
              rowCountEstimate: 15000000,
            },
            {
              name: "SESSION_LOG",
              columns: [
                { name: "SESSION_ID", type: "STRING", nullable: false },
                { name: "USER_ID", type: "INTEGER", nullable: false },
                { name: "STARTED_AT", type: "TIMESTAMP", nullable: false },
                { name: "ENDED_AT", type: "TIMESTAMP", nullable: true },
                { name: "DURATION_SEC", type: "INTEGER", nullable: true },
              ],
              rowCountEstimate: 3200000,
            },
          ],
        },
        {
          name: "ANALYTICS",
          tables: [
            {
              name: "DAILY_REVENUE",
              columns: [
                { name: "DATE", type: "TIMESTAMP", nullable: false },
                { name: "REVENUE", type: "DECIMAL", nullable: false },
                { name: "ORDER_COUNT", type: "INTEGER", nullable: false },
                { name: "AVG_ORDER_VALUE", type: "DECIMAL", nullable: true },
              ],
              rowCountEstimate: 1825,
            },
          ],
        },
      ],
    },
    {
      name: "RAW_DB",
      schemas: [
        {
          name: "RAW",
          tables: [
            {
              name: "HIVE_STAGING_TABLE",
              columns: [
                { name: "ID", type: "INTEGER", nullable: false },
                { name: "DATA", type: "STRING", nullable: true },
                { name: "SOURCE", type: "STRING", nullable: false },
                { name: "INGESTED_AT", type: "TIMESTAMP", nullable: false },
              ],
              rowCountEstimate: 50000000,
            },
          ],
        },
      ],
    },
  ],
};

const databricksSchemaTree: RuntimeSchemaTree = {
  databases: [
    {
      name: "unity_catalog",
      schemas: [
        {
          name: "bronze",
          tables: [
            {
              name: "bronze_events",
              columns: [
                { name: "event_id", type: "STRING", nullable: false },
                { name: "event_type", type: "STRING", nullable: false },
                { name: "user_id", type: "INTEGER", nullable: true },
                { name: "payload", type: "STRING", nullable: true },
                { name: "event_timestamp", type: "TIMESTAMP", nullable: false },
              ],
              rowCountEstimate: 45000000,
            },
            {
              name: "raw_ingestion",
              columns: [
                { name: "record_id", type: "STRING", nullable: false },
                { name: "source_system", type: "STRING", nullable: false },
                { name: "raw_data", type: "STRING", nullable: true },
                { name: "ingested_at", type: "TIMESTAMP", nullable: false },
              ],
              rowCountEstimate: 12000000,
            },
          ],
        },
        {
          name: "silver",
          tables: [
            {
              name: "silver_customers",
              columns: [
                { name: "customer_id", type: "INTEGER", nullable: false },
                { name: "full_name", type: "STRING", nullable: false },
                { name: "email", type: "STRING", nullable: true },
                { name: "phone", type: "STRING", nullable: true },
                { name: "region", type: "STRING", nullable: true },
                { name: "updated_at", type: "TIMESTAMP", nullable: false },
              ],
              rowCountEstimate: 250000,
            },
            {
              name: "silver_orders",
              columns: [
                { name: "order_id", type: "INTEGER", nullable: false },
                { name: "customer_id", type: "INTEGER", nullable: false },
                { name: "order_total", type: "DECIMAL", nullable: false },
                { name: "order_date", type: "TIMESTAMP", nullable: false },
                { name: "status", type: "STRING", nullable: false },
              ],
              rowCountEstimate: 5000000,
            },
          ],
        },
        {
          name: "gold",
          tables: [
            {
              name: "gold_analytics",
              columns: [
                { name: "metric_date", type: "TIMESTAMP", nullable: false },
                { name: "metric_name", type: "STRING", nullable: false },
                { name: "metric_value", type: "DECIMAL", nullable: false },
                { name: "dimension", type: "STRING", nullable: true },
              ],
              rowCountEstimate: 365000,
            },
          ],
        },
      ],
    },
    {
      name: "hive_metastore",
      schemas: [
        {
          name: "default",
          tables: [
            {
              name: "legacy_users",
              columns: [
                { name: "user_id", type: "INTEGER", nullable: false },
                { name: "username", type: "STRING", nullable: false },
                { name: "created_date", type: "TIMESTAMP", nullable: false },
              ],
              rowCountEstimate: 80000,
            },
          ],
        },
      ],
    },
  ],
};

const dataagentxSchemaTree: RuntimeSchemaTree = {
  databases: [
    {
      name: "analytics",
      schemas: [
        {
          name: "public",
          tables: [
            {
              name: "staging_load",
              columns: [
                { name: "load_id", type: "INTEGER", nullable: false },
                { name: "source_name", type: "STRING", nullable: false },
                { name: "record_count", type: "INTEGER", nullable: false },
                { name: "loaded_at", type: "TIMESTAMP", nullable: false },
                { name: "status", type: "STRING", nullable: false },
              ],
              rowCountEstimate: 45000,
            },
            {
              name: "analytics_output",
              columns: [
                { name: "output_id", type: "INTEGER", nullable: false },
                { name: "pipeline_id", type: "STRING", nullable: false },
                { name: "metric_name", type: "STRING", nullable: false },
                { name: "metric_value", type: "DECIMAL", nullable: false },
                { name: "computed_at", type: "TIMESTAMP", nullable: false },
              ],
              rowCountEstimate: 890000,
            },
          ],
        },
        {
          name: "staging",
          tables: [
            {
              name: "raw_import",
              columns: [
                { name: "import_id", type: "INTEGER", nullable: false },
                { name: "file_name", type: "STRING", nullable: false },
                { name: "content", type: "JSONB", nullable: true },
                { name: "imported_at", type: "TIMESTAMP", nullable: false },
              ],
              rowCountEstimate: 2300000,
            },
            {
              name: "transform_queue",
              columns: [
                { name: "queue_id", type: "INTEGER", nullable: false },
                { name: "payload", type: "JSONB", nullable: false },
                { name: "priority", type: "INTEGER", nullable: false },
                { name: "created_at", type: "TIMESTAMP", nullable: false },
                { name: "processed", type: "BOOLEAN", nullable: false },
              ],
              rowCountEstimate: 150000,
            },
          ],
        },
      ],
    },
    {
      name: "default",
      schemas: [
        {
          name: "public",
          tables: [
            {
              name: "system_config",
              columns: [
                { name: "key", type: "STRING", nullable: false },
                { name: "value", type: "STRING", nullable: true },
                { name: "updated_at", type: "TIMESTAMP", nullable: false },
              ],
              rowCountEstimate: 120,
            },
          ],
        },
      ],
    },
  ],
};

/**
 * Returns the full schema tree for a given runtime environment.
 * Used by the Schema Browser panel, DDL operations, and Target Table selection.
 */
export function getRuntimeSchemaTree(runtime: string): RuntimeSchemaTree {
  switch (runtime) {
    case "snowflake":
      return snowflakeSchemaTree;
    case "databricks":
      return databricksSchemaTree;
    case "dataagentx-runtime":
    case "dataagentx":
      return dataagentxSchemaTree;
    default:
      return dataagentxSchemaTree;
  }
}

/**
 * Returns tables for a specific database and schema in the given runtime.
 * Used by DDL node config forms for table selection.
 */
export function getRuntimeTables(
  runtime: string,
  database: string,
  schema: string,
): Array<{ label: string; value: string }> {
  const tree = getRuntimeSchemaTree(runtime);
  const db = tree.databases.find((d) => d.name === database);
  if (!db) return [];
  const sch = db.schemas.find((s) => s.name === schema);
  if (!sch) return [];
  return sch.tables.map((t) => ({ label: t.name, value: t.name }));
}

/**
 * Returns columns for a specific table in the given runtime/database/schema.
 * Used by the Schema Browser and column mapping.
 */
export function getRuntimeTableColumns(
  runtime: string,
  database: string,
  schema: string,
  tableName: string,
): RuntimeColumn[] {
  const tree = getRuntimeSchemaTree(runtime);
  const db = tree.databases.find((d) => d.name === database);
  if (!db) return [];
  const sch = db.schemas.find((s) => s.name === schema);
  if (!sch) return [];
  const table = sch.tables.find((t) => t.name === tableName);
  if (!table) return [];
  return table.columns;
}

/**
 * Returns available target tables based on the selected runtime environment.
 * Used by the Source Config Wizard's target table selection stage.
 */
export function getRuntimeTargetTables(runtime: string): Array<{ label: string; value: string }> {
  switch (runtime) {
    case "snowflake":
      return [
        { label: "HIVE_STAGING_TABLE", value: "HIVE_STAGING_TABLE" },
        { label: "CUSTOMER_DIM", value: "CUSTOMER_DIM" },
        { label: "ORDER_FACT", value: "ORDER_FACT" },
        { label: "PRODUCT_DIM", value: "PRODUCT_DIM" },
        { label: "RAW_EVENTS", value: "RAW_EVENTS" },
        { label: "SESSION_LOG", value: "SESSION_LOG" },
      ];
    case "databricks":
      return [
        { label: "bronze_events", value: "bronze_events" },
        { label: "silver_customers", value: "silver_customers" },
        { label: "gold_analytics", value: "gold_analytics" },
        { label: "raw_ingestion", value: "raw_ingestion" },
      ];
    case "dataagentx":
      return [
        { label: "staging_load", value: "staging_load" },
        { label: "analytics_output", value: "analytics_output" },
        { label: "raw_import", value: "raw_import" },
      ];
    default:
      return [
        { label: "target_table_1", value: "target_table_1" },
        { label: "target_table_2", value: "target_table_2" },
      ];
  }
}

// ── Node Config Schemas ─────────────────────────────────────────────────────

const sourceTableFields: ConfigField[] = [
    {
      name: "authMethod",
      type: "select",
      label: "Authentication Method",
      description: "How to authenticate with the source database",
      options: [
        { label: "Connection String", value: "connection-string" },
        { label: "Service Account", value: "service-account" },
        { label: "OAuth 2.0", value: "oauth2" },
      ],
      defaultValue: "connection-string",
      validation: { required: true },
      order: 1,
    },
    {
      name: "database",
      type: "select",
      label: "Database",
      description: "Select the source database",
      options: [
        { label: "Production DB", value: "production_db" },
        { label: "Warehouse DB", value: "warehouse_db" },
      ],
      validation: { required: true },
      order: 2,
    },
    {
      name: "schema",
      type: "select",
      label: "Schema",
      description: "Select the schema within the database",
      options: [
        { label: "public", value: "public" },
        { label: "analytics", value: "analytics" },
        { label: "raw", value: "raw" },
        { label: "staging", value: "staging" },
      ],
      validation: { required: true },
      order: 3,
    },
    {
      name: "table",
      type: "text",
      label: "Table Name",
      description: "Name of the source table",
      validation: { required: true, minLength: 1, maxLength: 128 },
      order: 4,
    },
    {
      name: "columns",
      type: "multi-select",
      label: "Columns",
      description: "Select columns to include",
      options: [],
      order: 5,
    },
    {
      name: "fetchSize",
      type: "number",
      label: "Fetch Size",
      description: "Number of rows to fetch per batch",
      defaultValue: 1000,
      validation: { required: false },
      order: 6,
    },
  ];

const sourceTableSchema: NodeConfigSchema = {
  nodeType: "source-table",
  label: "Source Table",
  fields: sourceTableFields,
};

const createTableSchema: NodeConfigSchema = {
  nodeType: "create-table",
  label: "Create Table",
  fields: [
    {
      name: "database",
      type: "select",
      label: "Database",
      options: SHARED_DATABASE_OPTIONS,
      validation: { required: true },
      order: 1,
    },
    {
      name: "schema",
      type: "select",
      label: "Schema",
      options: SHARED_SCHEMA_OPTIONS,
      validation: { required: true },
      order: 2,
    },
    {
      name: "tableName",
      type: "text",
      label: "Table",
      validation: { required: true, minLength: 1, maxLength: 128 },
      order: 3,
    },
    {
      name: "tableType",
      type: "select",
      label: "Table Type",
      options: [
        { label: "Permanent", value: "permanent" },
        { label: "Temporary", value: "temporary" },
        { label: "Transient", value: "transient" },
      ],
      defaultValue: "permanent",
      validation: { required: true },
      order: 4,
    },
    {
      name: "columns",
      type: "column-definition-list",
      label: "Columns",
      validation: { required: true },
      order: 5,
    },
    {
      name: "ddlCollation",
      type: "text",
      label: "Default DDL Collation",
      validation: { required: false },
      order: 6,
    },
    {
      name: "primaryKeys",
      type: "text",
      label: "Primary Keys",
      validation: { required: false },
      order: 7,
    },
    {
      name: "clusteringKeys",
      type: "text",
      label: "Clustering Keys",
      validation: { required: false },
      order: 8,
    },
    {
      name: "dataRetention",
      type: "number",
      label: "Data Retention Time in Days",
      description: "Number of days Snowflake retains historical data for Time Travel",
      validation: { required: false },
      order: 9,
    },
    {
      name: "comment",
      type: "text",
      label: "Comment",
      description: "Human-readable description stored as table metadata",
      validation: { required: false },
      order: 10,
    },
    {
      name: "ifNotExists",
      type: "boolean",
      label: "IF NOT EXISTS",
      defaultValue: true,
      order: 11,
    },
  ],
};

const alterTableSchema: NodeConfigSchema = {
  nodeType: "alter-table",
  label: "Alter Table",
  fields: [
    {
      name: "database",
      type: "select",
      label: "Database",
      options: SHARED_DATABASE_OPTIONS,
      validation: { required: true },
      order: 1,
    },
    {
      name: "schema",
      type: "select",
      label: "Schema",
      options: SHARED_SCHEMA_OPTIONS,
      validation: { required: true },
      order: 2,
    },
    {
      name: "tableName",
      type: "text",
      label: "Table",
      validation: { required: true },
      order: 3,
    },
    {
      name: "operation",
      type: "select",
      label: "Operation",
      options: [
        { label: "Add Column", value: "add-column" },
        { label: "Drop Column", value: "drop-column" },
        { label: "Rename Column", value: "rename-column" },
        { label: "Modify Type", value: "modify-type" },
        { label: "Add Constraint", value: "add-constraint" },
        { label: "Drop Constraint", value: "drop-constraint" },
      ],
      validation: { required: true },
      order: 4,
    },
    {
      name: "columnName",
      type: "text",
      label: "Column Name",
      validation: { required: true },
      order: 5,
    },
    {
      name: "columnType",
      type: "text",
      label: "Column Type",
      visibleWhen: { field: "operation", operator: "in", value: ["add-column", "modify-type"] },
      order: 6,
    },
    {
      name: "newName",
      type: "text",
      label: "New Name",
      visibleWhen: { field: "operation", operator: "eq", value: "rename-column" },
      order: 7,
    },
    {
      name: "constraint",
      type: "text",
      label: "Constraint",
      visibleWhen: { field: "operation", operator: "eq", value: "add-constraint" },
      order: 8,
    },
  ],
};

const dropTableSchema: NodeConfigSchema = {
  nodeType: "drop-table",
  label: "Drop Table",
  fields: [
    {
      name: "database",
      type: "select",
      label: "Database",
      options: SHARED_DATABASE_OPTIONS,
      validation: { required: true },
      order: 1,
    },
    {
      name: "schema",
      type: "select",
      label: "Schema",
      options: SHARED_SCHEMA_OPTIONS,
      validation: { required: true },
      order: 2,
    },
    {
      name: "tableName",
      type: "text",
      label: "Table",
      validation: { required: true },
      order: 3,
    },
    {
      name: "ifExists",
      type: "boolean",
      label: "IF EXISTS",
      defaultValue: true,
      order: 4,
    },
    {
      name: "cascade",
      type: "boolean",
      label: "CASCADE",
      defaultValue: false,
      order: 5,
    },
  ],
};

const beginTransactionSchema: NodeConfigSchema = {
  nodeType: "begin",
  label: "Begin Transaction",
  fields: [
    {
      name: "isolationLevel",
      type: "select",
      label: "Isolation Level",
      options: [
        { label: "Read Committed", value: "read-committed" },
        { label: "Repeatable Read", value: "repeatable-read" },
        { label: "Serializable", value: "serializable" },
      ],
      defaultValue: "read-committed",
      order: 1,
    },
    {
      name: "readOnly",
      type: "boolean",
      label: "Read Only",
      defaultValue: false,
      order: 2,
    },
    {
      name: "timeoutSeconds",
      type: "number",
      label: "Timeout (seconds)",
      defaultValue: 300,
      order: 3,
    },
  ],
};

const commitSchema: NodeConfigSchema = {
  nodeType: "commit",
  label: "Commit",
  fields: [
    {
      name: "comment",
      type: "text",
      label: "Comment",
      description: "Optional commit comment for audit logging",
      validation: { required: false },
      order: 1,
    },
  ],
};

const rollbackSchema: NodeConfigSchema = {
  nodeType: "rollback",
  label: "Rollback",
  fields: [
    {
      name: "savepoint",
      type: "text",
      label: "Savepoint",
      validation: { required: false },
      order: 1,
    },
    {
      name: "reason",
      type: "textarea",
      label: "Reason",
      description: "Reason for rollback (for audit logging)",
      validation: { required: false },
      order: 2,
    },
  ],
};

const createExternalTableSchema: NodeConfigSchema = {
  nodeType: "create-external-table",
  label: "Create External Table",
  fields: [
    {
      name: "database",
      type: "select",
      label: "Database",
      options: SHARED_DATABASE_OPTIONS,
      validation: { required: true },
      order: 1,
    },
    {
      name: "schema",
      type: "select",
      label: "Schema",
      options: SHARED_SCHEMA_OPTIONS,
      validation: { required: true },
      order: 2,
    },
    {
      name: "tableName",
      type: "text",
      label: "Table",
      validation: { required: true },
      order: 3,
    },
    {
      name: "location",
      type: "text",
      label: "Location",
      description: "S3/GCS/Azure path",
      validation: { required: true },
      order: 4,
    },
    {
      name: "fileFormat",
      type: "select",
      label: "File Format",
      options: [
        { label: "CSV", value: "csv" },
        { label: "JSON", value: "json" },
        { label: "Parquet", value: "parquet" },
        { label: "Avro", value: "avro" },
        { label: "ORC", value: "orc" },
      ],
      validation: { required: true },
      order: 5,
    },
    {
      name: "partitionColumns",
      type: "text",
      label: "Partition Columns",
      validation: { required: false },
      order: 6,
    },
    {
      name: "autoRefresh",
      type: "boolean",
      label: "Auto Refresh",
      defaultValue: false,
      order: 7,
    },
  ],
};

const createStreamSchema: NodeConfigSchema = {
  nodeType: "create-stream",
  label: "Create Stream",
  fields: [
    {
      name: "database",
      type: "select",
      label: "Database",
      options: SHARED_DATABASE_OPTIONS,
      validation: { required: true },
      order: 1,
    },
    {
      name: "schema",
      type: "select",
      label: "Schema",
      options: SHARED_SCHEMA_OPTIONS,
      validation: { required: true },
      order: 2,
    },
    {
      name: "streamName",
      type: "text",
      label: "Stream Name",
      validation: { required: true },
      order: 3,
    },
    {
      name: "sourceObject",
      type: "text",
      label: "Source Object",
      description: "Table or view name",
      validation: { required: true },
      order: 4,
    },
    {
      name: "appendOnly",
      type: "boolean",
      label: "Append Only",
      defaultValue: false,
      order: 5,
    },
    {
      name: "showInitialRows",
      type: "boolean",
      label: "Show Initial Rows",
      defaultValue: false,
      order: 6,
    },
  ],
};

const deleteTablesSchema: NodeConfigSchema = {
  nodeType: "delete-tables",
  label: "Delete Tables",
  fields: [
    {
      name: "database",
      type: "select",
      label: "Database",
      options: SHARED_DATABASE_OPTIONS,
      validation: { required: true },
      order: 1,
    },
    {
      name: "schema",
      type: "select",
      label: "Schema",
      options: SHARED_SCHEMA_OPTIONS,
      validation: { required: true },
      order: 2,
    },
    {
      name: "tables",
      type: "text",
      label: "Tables",
      description: "Comma-separated list of table names",
      validation: { required: true },
      order: 3,
    },
    {
      name: "ifExists",
      type: "boolean",
      label: "IF EXISTS",
      defaultValue: true,
      order: 4,
    },
  ],
};

const refreshExternalTableSchema: NodeConfigSchema = {
  nodeType: "refresh-external-table",
  label: "Refresh External Table",
  fields: [
    {
      name: "database",
      type: "select",
      label: "Database",
      options: SHARED_DATABASE_OPTIONS,
      validation: { required: true },
      order: 1,
    },
    {
      name: "schema",
      type: "select",
      label: "Schema",
      options: SHARED_SCHEMA_OPTIONS,
      validation: { required: true },
      order: 2,
    },
    {
      name: "tableName",
      type: "text",
      label: "Table",
      validation: { required: true },
      order: 3,
    },
    {
      name: "subpath",
      type: "text",
      label: "Subpath",
      validation: { required: false },
      order: 4,
    },
  ],
};

const sqlScriptSchema: NodeConfigSchema = {
  nodeType: "sql-script",
  label: "SQL Script",
  fields: [
    {
      name: "database",
      type: "select",
      label: "Database",
      options: SHARED_DATABASE_OPTIONS,
      validation: { required: false },
      order: 1,
    },
    {
      name: "schema",
      type: "select",
      label: "Schema",
      options: SHARED_SCHEMA_OPTIONS,
      validation: { required: false },
      order: 2,
    },
    {
      name: "code",
      type: "textarea",
      label: "SQL Code",
      validation: { required: true },
      order: 3,
    },
    {
      name: "executionMode",
      type: "select",
      label: "Execution Mode",
      options: [
        { label: "Sequential", value: "sequential" },
        { label: "Parallel", value: "parallel" },
      ],
      defaultValue: "sequential",
      order: 4,
    },
  ],
};

const truncateTableSchema: NodeConfigSchema = {
  nodeType: "truncate-table",
  label: "Truncate Table",
  fields: [
    {
      name: "database",
      type: "select",
      label: "Database",
      options: SHARED_DATABASE_OPTIONS,
      validation: { required: true },
      order: 1,
    },
    {
      name: "schema",
      type: "select",
      label: "Schema",
      options: SHARED_SCHEMA_OPTIONS,
      validation: { required: true },
      order: 2,
    },
    {
      name: "tableName",
      type: "text",
      label: "Table",
      validation: { required: true },
      order: 3,
    },
    {
      name: "ifExists",
      type: "boolean",
      label: "IF EXISTS",
      defaultValue: true,
      order: 4,
    },
  ],
};

const transformPipelineSchema: NodeConfigSchema = {
  nodeType: "transform-pipeline",
  label: "Transform Pipeline",
  fields: [
    {
      name: "transformType",
      type: "select",
      label: "Transform Type",
      description: "Type of transformation to apply",
      options: [
        { label: "PII Masking", value: "pii-masking" },
        { label: "Deduplication", value: "deduplication" },
        { label: "Null Handling", value: "null-handling" },
        { label: "Filter", value: "filter" },
        { label: "Type Casting", value: "type-casting" },
        { label: "Aggregation", value: "aggregation" },
      ],
      validation: { required: true },
      order: 1,
    },
    // ── PII Masking Fields ──
    {
      name: "columns",
      type: "multi-select",
      label: "Target Columns",
      description: "Columns to apply PII masking on",
      options: [], // Populated dynamically from upstream schema
      visibleWhen: { field: "transformType", operator: "eq", value: "pii-masking" },
      order: 2,
    },
    {
      name: "maskingStrategy",
      type: "select",
      label: "Masking Strategy",
      description: "Method used to mask sensitive data",
      options: [
        { label: "Full Mask", value: "full_mask" },
        { label: "Hash", value: "hash" },
        { label: "Partial Mask", value: "partial_mask" },
        { label: "Tokenize", value: "tokenize" },
      ],
      visibleWhen: { field: "transformType", operator: "eq", value: "pii-masking" },
      order: 3,
    },
    // ── Deduplication Fields ──
    {
      name: "keyColumns",
      type: "multi-select",
      label: "Key Columns",
      description: "Columns that define uniqueness for deduplication",
      options: [], // Populated dynamically from upstream schema
      visibleWhen: { field: "transformType", operator: "eq", value: "deduplication" },
      order: 2,
    },
    {
      name: "keepStrategy",
      type: "select",
      label: "Keep Strategy",
      description: "Which duplicate row to keep",
      options: [
        { label: "First", value: "first" },
        { label: "Last", value: "last" },
        { label: "Min", value: "min" },
        { label: "Max", value: "max" },
      ],
      visibleWhen: { field: "transformType", operator: "eq", value: "deduplication" },
      order: 3,
    },
    {
      name: "orderByColumn",
      type: "text",
      label: "Order By Column",
      description: "Column used to determine row ordering for keep strategy",
      visibleWhen: { field: "transformType", operator: "eq", value: "deduplication" },
      order: 4,
    },
    {
      name: "caseSensitive",
      type: "boolean",
      label: "Case Sensitive",
      description: "Whether deduplication comparison is case-sensitive",
      defaultValue: true,
      visibleWhen: { field: "transformType", operator: "eq", value: "deduplication" },
      order: 5,
    },
    // ── Null Handling Fields ──
    {
      name: "nullColumns",
      type: "multi-select",
      label: "Target Columns",
      description: "Columns to apply null handling on",
      options: [], // Populated dynamically from upstream schema
      visibleWhen: { field: "transformType", operator: "eq", value: "null-handling" },
      order: 2,
    },
    {
      name: "nullStrategy",
      type: "select",
      label: "Null Strategy",
      description: "How to handle null values",
      options: [
        { label: "Static Value", value: "static_value" },
        { label: "Forward Fill", value: "forward_fill" },
        { label: "Backward Fill", value: "backward_fill" },
        { label: "Drop Row", value: "drop_row" },
        { label: "Mean", value: "mean" },
        { label: "Median", value: "median" },
      ],
      visibleWhen: { field: "transformType", operator: "eq", value: "null-handling" },
      order: 3,
    },
    {
      name: "staticValue",
      type: "text",
      label: "Static Value",
      description: "Value to replace nulls with",
      visibleWhen: { field: "nullStrategy", operator: "eq", value: "static_value" },
      order: 4,
    },
    // ── Filter Fields ──
    {
      name: "filterColumn",
      type: "select",
      label: "Filter Column",
      description: "Column to filter on",
      options: [], // Populated dynamically from upstream schema
      visibleWhen: { field: "transformType", operator: "eq", value: "filter" },
      order: 2,
    },
    {
      name: "filterOperator",
      type: "select",
      label: "Operator",
      description: "Comparison operator for the filter",
      options: [
        { label: "Equals", value: "eq" },
        { label: "Not Equals", value: "neq" },
        { label: "Greater Than", value: "gt" },
        { label: "Less Than", value: "lt" },
        { label: "Greater or Equal", value: "gte" },
        { label: "Less or Equal", value: "lte" },
        { label: "Contains", value: "contains" },
        { label: "In", value: "in" },
        { label: "Not In", value: "not_in" },
        { label: "Is Null", value: "is_null" },
        { label: "Is Not Null", value: "is_not_null" },
      ],
      visibleWhen: { field: "transformType", operator: "eq", value: "filter" },
      order: 3,
    },
    {
      name: "filterValue",
      type: "text",
      label: "Filter Value",
      description: "Value to compare against",
      visibleWhen: { field: "filterOperator", operator: "notIn", value: ["is_null", "is_not_null"] },
      order: 4,
    },
    // ── Type Casting Fields ──
    {
      name: "castColumns",
      type: "multi-select",
      label: "Columns to Cast",
      description: "Columns to apply type casting on",
      options: [], // Populated dynamically from upstream schema
      visibleWhen: { field: "transformType", operator: "eq", value: "type-casting" },
      order: 2,
    },
    {
      name: "targetType",
      type: "select",
      label: "Target Type",
      description: "Data type to cast columns to",
      options: [
        { label: "VARCHAR", value: "VARCHAR" },
        { label: "INTEGER", value: "INTEGER" },
        { label: "DECIMAL", value: "DECIMAL" },
        { label: "BOOLEAN", value: "BOOLEAN" },
        { label: "DATE", value: "DATE" },
        { label: "TIMESTAMP", value: "TIMESTAMP" },
        { label: "FLOAT", value: "FLOAT" },
        { label: "BIGINT", value: "BIGINT" },
      ],
      visibleWhen: { field: "transformType", operator: "eq", value: "type-casting" },
      order: 3,
    },
    // ── Aggregation Fields ──
    {
      name: "groupByColumns",
      type: "multi-select",
      label: "Group By Columns",
      description: "Columns to group by",
      options: [], // Populated dynamically from upstream schema
      visibleWhen: { field: "transformType", operator: "eq", value: "aggregation" },
      order: 2,
    },
    {
      name: "aggregateFunction",
      type: "select",
      label: "Aggregate Function",
      description: "Aggregation function to apply",
      options: [
        { label: "SUM", value: "SUM" },
        { label: "COUNT", value: "COUNT" },
        { label: "AVG", value: "AVG" },
        { label: "MIN", value: "MIN" },
        { label: "MAX", value: "MAX" },
      ],
      visibleWhen: { field: "transformType", operator: "eq", value: "aggregation" },
      order: 3,
    },
    {
      name: "aggregateColumn",
      type: "select",
      label: "Aggregate Column",
      description: "Column to apply the aggregate function on",
      options: [], // Populated dynamically from upstream schema
      visibleWhen: { field: "transformType", operator: "eq", value: "aggregation" },
      order: 4,
    },
  ],
};

const joinSchema: NodeConfigSchema = {
  nodeType: "join",
  label: "Join",
  fields: [
    {
      name: "joinType",
      type: "select",
      label: "Join Type",
      description: "Type of join operation",
      options: [
        { label: "Inner Join", value: "inner" },
        { label: "Left Join", value: "left" },
        { label: "Right Join", value: "right" },
        { label: "Full Outer Join", value: "full" },
        { label: "Cross Join", value: "cross" },
      ],
      defaultValue: "inner",
      validation: { required: true },
      order: 1,
    },
    {
      name: "leftKey",
      type: "text",
      label: "Left Key",
      description: "Join key from the left input",
      validation: { required: true, minLength: 1 },
      order: 2,
    },
    {
      name: "rightKey",
      type: "text",
      label: "Right Key",
      description: "Join key from the right input",
      validation: { required: true, minLength: 1 },
      order: 3,
    },
  ],
};

const mergeSchema: NodeConfigSchema = {
  nodeType: "merge",
  label: "Merge",
  fields: [
    {
      name: "mergeStrategy",
      type: "select",
      label: "Merge Strategy",
      description: "How to combine the input streams",
      options: [
        { label: "Union All", value: "union-all" },
        { label: "Union Distinct", value: "union-distinct" },
        { label: "Intersect", value: "intersect" },
        { label: "Except", value: "except" },
      ],
      defaultValue: "union-all",
      validation: { required: true },
      order: 1,
    },
    {
      name: "deduplicateKey",
      type: "text",
      label: "Deduplicate Key",
      description: "Column to use for deduplication (for union distinct)",
      visibleWhen: { field: "mergeStrategy", operator: "eq", value: "union-distinct" },
      order: 2,
    },
  ],
};

const filterSchema: NodeConfigSchema = {
  nodeType: "filter",
  label: "Filter",
  fields: [
    {
      name: "column",
      type: "text",
      label: "Column",
      description: "Column to filter on",
      validation: { required: true, minLength: 1 },
      order: 1,
    },
    {
      name: "operator",
      type: "select",
      label: "Operator",
      description: "Comparison operator",
      options: [
        { label: "Equals", value: "eq" },
        { label: "Not Equals", value: "neq" },
        { label: "Greater Than", value: "gt" },
        { label: "Less Than", value: "lt" },
        { label: "Greater or Equal", value: "gte" },
        { label: "Less or Equal", value: "lte" },
        { label: "Contains", value: "contains" },
        { label: "In List", value: "in" },
      ],
      validation: { required: true },
      order: 2,
    },
    {
      name: "value",
      type: "text",
      label: "Value",
      description: "Value to compare against",
      validation: { required: true },
      order: 3,
    },
  ],
};

const aggregateSchema: NodeConfigSchema = {
  nodeType: "aggregate",
  label: "Aggregate",
  fields: [
    {
      name: "groupBy",
      type: "multi-select",
      label: "Group By",
      description: "Columns to group by",
      options: [],
      validation: { required: true },
      order: 1,
    },
    {
      name: "aggregateFunction",
      type: "select",
      label: "Aggregate Function",
      description: "Aggregation function to apply",
      options: [
        { label: "SUM", value: "sum" },
        { label: "COUNT", value: "count" },
        { label: "AVG", value: "avg" },
        { label: "MIN", value: "min" },
        { label: "MAX", value: "max" },
      ],
      validation: { required: true },
      order: 2,
    },
    {
      name: "aggregateColumn",
      type: "text",
      label: "Aggregate Column",
      description: "Column to aggregate",
      validation: { required: true, minLength: 1 },
      order: 3,
    },
    {
      name: "alias",
      type: "text",
      label: "Result Alias",
      description: "Name for the aggregated result column",
      validation: { minLength: 1, maxLength: 128 },
      order: 4,
    },
  ],
};

const logicSchema: NodeConfigSchema = {
  nodeType: "logic",
  label: "Logic",
  fields: [
    {
      name: "conditionType",
      type: "select",
      label: "Condition Type",
      description: "Type of logical condition",
      options: [
        { label: "If/Else", value: "if-else" },
        { label: "Switch/Case", value: "switch-case" },
        { label: "Coalesce", value: "coalesce" },
      ],
      validation: { required: true },
      order: 1,
    },
    {
      name: "expression",
      type: "textarea",
      label: "Expression",
      description: "Logical expression or condition",
      validation: { required: true, minLength: 1 },
      order: 2,
    },
    {
      name: "outputColumn",
      type: "text",
      label: "Output Column",
      description: "Name of the output column for the result",
      validation: { required: true, minLength: 1, maxLength: 128 },
      order: 3,
    },
  ],
};

const rulesSchema: NodeConfigSchema = {
  nodeType: "rules",
  label: "Rules",
  fields: [
    {
      name: "ruleSet",
      type: "select",
      label: "Rule Set",
      description: "Select a predefined rule set to apply",
      options: [
        { label: "Data Quality Rules", value: "data-quality" },
        { label: "Business Validation", value: "business-validation" },
        { label: "Compliance Rules", value: "compliance" },
        { label: "Custom Rules", value: "custom" },
      ],
      validation: { required: true },
      order: 1,
    },
    {
      name: "failAction",
      type: "select",
      label: "On Failure",
      description: "Action to take when a rule fails",
      options: [
        { label: "Reject Row", value: "reject" },
        { label: "Flag Row", value: "flag" },
        { label: "Halt Pipeline", value: "halt" },
      ],
      defaultValue: "flag",
      order: 2,
    },
    {
      name: "customExpression",
      type: "textarea",
      label: "Custom Rule Expression",
      description: "SQL expression for custom rule validation",
      visibleWhen: { field: "ruleSet", operator: "eq", value: "custom" },
      validation: { minLength: 1 },
      order: 3,
    },
  ],
};

const importSchema: NodeConfigSchema = {
  nodeType: "import",
  label: "Import",
  fields: [
    {
      name: "source",
      type: "select",
      label: "Import Source",
      description: "Where to import data from",
      options: [
        { label: "CSV File", value: "csv" },
        { label: "JSON File", value: "json" },
        { label: "Parquet File", value: "parquet" },
        { label: "API Endpoint", value: "api" },
      ],
      validation: { required: true },
      order: 1,
    },
    {
      name: "path",
      type: "text",
      label: "File Path / URL",
      description: "Path to the file or API endpoint URL",
      validation: { required: true, minLength: 1 },
      order: 2,
    },
    {
      name: "delimiter",
      type: "text",
      label: "Delimiter",
      description: "Column delimiter for CSV files",
      defaultValue: ",",
      visibleWhen: { field: "source", operator: "eq", value: "csv" },
      order: 3,
    },
    {
      name: "hasHeader",
      type: "boolean",
      label: "Has Header Row",
      description: "Whether the first row contains column headers",
      defaultValue: true,
      visibleWhen: { field: "source", operator: "eq", value: "csv" },
      order: 4,
    },
  ],
};

const semanticModelSchema: NodeConfigSchema = {
  nodeType: "semantic-model",
  label: "Semantic Model",
  fields: [
    {
      name: "modelId",
      type: "select",
      label: "Semantic Model",
      description: "Select a semantic model to reference",
      options: [
        { label: "Customer 360", value: "customer-360" },
        { label: "Product Catalog", value: "product-catalog" },
        { label: "Order Analytics", value: "order-analytics" },
      ],
      validation: { required: true },
      order: 1,
    },
    {
      name: "version",
      type: "text",
      label: "Version",
      description: "Semantic model version",
      defaultValue: "latest",
      order: 2,
    },
    {
      name: "entities",
      type: "multi-select",
      label: "Entities",
      description: "Select entities to include from the model",
      options: [],
      order: 3,
    },
  ],
};

const customSchema: NodeConfigSchema = {
  nodeType: "custom",
  label: "Custom",
  fields: [
    {
      name: "language",
      type: "select",
      label: "Language",
      description: "Code language for the custom node",
      options: [
        { label: "SQL", value: "sql" },
        { label: "Python", value: "python" },
      ],
      defaultValue: "sql",
      validation: { required: true },
      order: 1,
    },
    {
      name: "code",
      type: "textarea",
      label: "Code",
      description: "Custom code to execute",
      validation: { required: true, minLength: 1 },
      order: 2,
    },
    {
      name: "description",
      type: "text",
      label: "Description",
      description: "Brief description of what this custom node does",
      validation: { maxLength: 256 },
      order: 3,
    },
  ],
};

const runTransformationSchema: NodeConfigSchema = {
  nodeType: "run-transformation",
  label: "Run Transformation",
  fields: [
    {
      name: "transformationPipelineId",
      type: "select",
      label: "Transformation Pipeline",
      description: "Select a transformation pipeline to execute",
      options: [],
      defaultValue: undefined,
      validation: { required: true },
      order: 1,
      disabled: false,
    },
    {
      name: "stateVariables",
      type: "key-value-list",
      label: "State Variables",
      description: "Define state variables as key-value pairs (e.g. NAME=VALUE). Add multiple entries for each variable.",
      order: 2,
    },
    {
      name: "stateTables",
      type: "state-table",
      label: "State Tables",
      description: "Define state tables with columns and row data based on state variables",
      order: 3,
    },
  ],
};

// ── Prepare Category Schemas ────────────────────────────────────────────────

const dataCleansingSchema: NodeConfigSchema = {
  nodeType: "data-cleansing",
  label: "Data Cleansing",
  fields: [
    {
      name: "targetColumns",
      type: "multi-select",
      label: "Target Columns",
      description: "Columns to apply cleansing operations on",
      options: [],
      validation: { required: true },
      order: 1,
    },
    {
      name: "cleansingOperation",
      type: "select",
      label: "Cleansing Operation",
      description: "Type of cleansing to perform",
      options: [
        { label: "Trim", value: "trim" },
        { label: "Lowercase", value: "lowercase" },
        { label: "Uppercase", value: "uppercase" },
        { label: "Remove Special Characters", value: "remove-special-characters" },
        { label: "Normalize Whitespace", value: "normalize-whitespace" },
      ],
      validation: { required: true },
      order: 2,
    },
    {
      name: "nullHandling",
      type: "select",
      label: "Null Handling",
      description: "How to handle null values",
      options: [
        { label: "Skip", value: "skip" },
        { label: "Replace with Empty", value: "replace-empty" },
        { label: "Replace with Default", value: "replace-default" },
        { label: "Remove Row", value: "remove-row" },
      ],
      defaultValue: "skip",
      order: 3,
    },
    {
      name: "applyToAllStrings",
      type: "boolean",
      label: "Apply to All String Columns",
      description: "Apply the operation to all string-type columns",
      defaultValue: false,
      order: 4,
    },
  ],
};

const dataMaskingSchema: NodeConfigSchema = {
  nodeType: "data-masking",
  label: "Data Masking",
  fields: [
    {
      name: "targetColumns",
      type: "multi-select",
      label: "Target Columns",
      description: "Columns to mask",
      options: [],
      validation: { required: true },
      order: 1,
    },
    {
      name: "maskingStrategy",
      type: "select",
      label: "Masking Strategy",
      description: "How to mask the data",
      options: [
        { label: "Full Mask", value: "full-mask" },
        { label: "Partial Mask", value: "partial-mask" },
        { label: "Hash", value: "hash" },
        { label: "Tokenize", value: "tokenize" },
        { label: "Redact", value: "redact" },
      ],
      validation: { required: true },
      order: 2,
    },
    {
      name: "maskCharacter",
      type: "text",
      label: "Mask Character",
      description: "Character used for masking",
      defaultValue: "*",
      order: 3,
    },
    {
      name: "preserveFormat",
      type: "boolean",
      label: "Preserve Format",
      description: "Maintain the original format while masking",
      defaultValue: false,
      order: 4,
    },
  ],
};

const deduplicateSchema: NodeConfigSchema = {
  nodeType: "deduplicate",
  label: "Deduplicate",
  fields: [
    {
      name: "keyColumns",
      type: "multi-select",
      label: "Key Columns",
      description: "Columns to use as deduplication keys",
      options: [],
      validation: { required: true },
      order: 1,
    },
    {
      name: "keepStrategy",
      type: "select",
      label: "Keep Strategy",
      description: "Which duplicate to keep",
      options: [
        { label: "First", value: "first" },
        { label: "Last", value: "last" },
        { label: "Min", value: "min" },
        { label: "Max", value: "max" },
      ],
      defaultValue: "first",
      validation: { required: true },
      order: 2,
    },
    {
      name: "orderByColumn",
      type: "text",
      label: "Order By Column",
      description: "Column to determine ordering for first/last strategy",
      order: 3,
    },
    {
      name: "caseSensitive",
      type: "boolean",
      label: "Case Sensitive",
      description: "Use case-sensitive comparison",
      defaultValue: true,
      order: 4,
    },
  ],
};

const prepareFilterSchema: NodeConfigSchema = {
  nodeType: "prepare-filter",
  label: "Filter",
  fields: [
    {
      name: "filterColumn",
      type: "text",
      label: "Filter Column",
      description: "Column to filter on",
      validation: { required: true },
      order: 1,
    },
    {
      name: "operator",
      type: "select",
      label: "Operator",
      description: "Comparison operator",
      options: [
        { label: "Equals", value: "equals" },
        { label: "Not Equals", value: "not-equals" },
        { label: "Greater Than", value: "greater-than" },
        { label: "Less Than", value: "less-than" },
        { label: "Contains", value: "contains" },
        { label: "Starts With", value: "starts-with" },
        { label: "Ends With", value: "ends-with" },
        { label: "Is Null", value: "is-null" },
      ],
      validation: { required: true },
      order: 2,
    },
    {
      name: "filterValue",
      type: "text",
      label: "Filter Value",
      description: "Value to compare against",
      validation: { required: true },
      order: 3,
    },
    {
      name: "caseInsensitive",
      type: "boolean",
      label: "Case Insensitive",
      description: "Perform case-insensitive comparison",
      defaultValue: false,
      order: 4,
    },
  ],
};

const findDuplicatesSchema: NodeConfigSchema = {
  nodeType: "find-duplicates",
  label: "Find Duplicates",
  fields: [
    {
      name: "comparisonColumns",
      type: "multi-select",
      label: "Comparison Columns",
      description: "Columns to compare for duplicates",
      options: [],
      validation: { required: true },
      order: 1,
    },
    {
      name: "similarityThreshold",
      type: "number",
      label: "Similarity Threshold",
      description: "Threshold for fuzzy matching (0-100)",
      defaultValue: 100,
      order: 2,
    },
    {
      name: "matchMode",
      type: "select",
      label: "Match Mode",
      description: "How to match duplicates",
      options: [
        { label: "Exact", value: "exact" },
        { label: "Fuzzy", value: "fuzzy" },
      ],
      defaultValue: "exact",
      validation: { required: true },
      order: 3,
    },
    {
      name: "outputMode",
      type: "select",
      label: "Output Mode",
      description: "How to output duplicates",
      options: [
        { label: "Flag", value: "flag" },
        { label: "Separate", value: "separate" },
        { label: "Both", value: "both" },
      ],
      defaultValue: "flag",
      validation: { required: true },
      order: 4,
    },
  ],
};

const generateRowsSchema: NodeConfigSchema = {
  nodeType: "generate-rows",
  label: "Generate Rows",
  fields: [
    {
      name: "rowCount",
      type: "number",
      label: "Row Count",
      description: "Number of rows to generate",
      defaultValue: 100,
      validation: { required: true },
      order: 1,
    },
    {
      name: "generationMode",
      type: "select",
      label: "Generation Mode",
      description: "How to generate row values",
      options: [
        { label: "Sequence", value: "sequence" },
        { label: "Random", value: "random" },
        { label: "Template", value: "template" },
      ],
      defaultValue: "sequence",
      validation: { required: true },
      order: 2,
    },
    {
      name: "startValue",
      type: "number",
      label: "Start Value",
      description: "Starting value for sequence generation",
      defaultValue: 1,
      order: 3,
    },
    {
      name: "increment",
      type: "number",
      label: "Increment",
      description: "Increment between generated values",
      defaultValue: 1,
      order: 4,
    },
    {
      name: "seed",
      type: "number",
      label: "Seed",
      description: "Random seed for reproducibility",
      order: 5,
    },
  ],
};

const limitSchema: NodeConfigSchema = {
  nodeType: "limit",
  label: "Limit",
  fields: [
    {
      name: "maxRows",
      type: "number",
      label: "Max Rows",
      description: "Maximum number of rows to output",
      defaultValue: 1000,
      validation: { required: true },
      order: 1,
    },
    {
      name: "offset",
      type: "number",
      label: "Offset",
      description: "Number of rows to skip",
      defaultValue: 0,
      order: 2,
    },
    {
      name: "percentageBased",
      type: "boolean",
      label: "Percentage Based",
      description: "Use percentage instead of absolute count",
      defaultValue: false,
      order: 3,
    },
    {
      name: "percentage",
      type: "number",
      label: "Percentage",
      description: "Percentage of rows to return (1-100)",
      visibleWhen: { field: "percentageBased", operator: "eq", value: true },
      order: 4,
    },
  ],
};

const multiColumnEditSchema: NodeConfigSchema = {
  nodeType: "multi-column-edit",
  label: "Multi Column Edit",
  fields: [
    {
      name: "targetColumns",
      type: "multi-select",
      label: "Target Columns",
      description: "Columns to edit",
      options: [],
      validation: { required: true },
      order: 1,
    },
    {
      name: "editOperation",
      type: "select",
      label: "Edit Operation",
      description: "Operation to apply",
      options: [
        { label: "Set Value", value: "set-value" },
        { label: "Replace", value: "replace" },
        { label: "Trim", value: "trim" },
        { label: "Pad", value: "pad" },
        { label: "Format", value: "format" },
      ],
      validation: { required: true },
      order: 2,
    },
    {
      name: "operationValue",
      type: "text",
      label: "Operation Value",
      description: "Value or pattern for the operation",
      order: 3,
    },
  ],
};

const multiColumnRenameSchema: NodeConfigSchema = {
  nodeType: "multi-column-rename",
  label: "Multi Column Rename",
  fields: [
    {
      name: "renameMode",
      type: "select",
      label: "Rename Mode",
      description: "How to rename columns",
      options: [
        { label: "Prefix", value: "prefix" },
        { label: "Suffix", value: "suffix" },
        { label: "Find-Replace", value: "find-replace" },
        { label: "Regex", value: "regex" },
        { label: "Case Change", value: "case-change" },
      ],
      validation: { required: true },
      order: 1,
    },
    {
      name: "findPattern",
      type: "text",
      label: "Find Pattern",
      description: "Pattern to find in column names",
      order: 2,
    },
    {
      name: "replacePattern",
      type: "text",
      label: "Replace Pattern",
      description: "Replacement pattern",
      order: 3,
    },
    {
      name: "preview",
      type: "boolean",
      label: "Preview",
      description: "Preview changes before applying",
      defaultValue: true,
      order: 4,
    },
  ],
};

const orderBySchema: NodeConfigSchema = {
  nodeType: "order-by",
  label: "Order By",
  fields: [
    {
      name: "sortColumn",
      type: "text",
      label: "Sort Column",
      description: "Column to sort by",
      validation: { required: true },
      order: 1,
    },
    {
      name: "sortDirection",
      type: "select",
      label: "Sort Direction",
      description: "Sort order",
      options: [
        { label: "Ascending", value: "ascending" },
        { label: "Descending", value: "descending" },
      ],
      defaultValue: "ascending",
      validation: { required: true },
      order: 2,
    },
    {
      name: "nullPosition",
      type: "select",
      label: "Null Position",
      description: "Where to place null values",
      options: [
        { label: "First", value: "first" },
        { label: "Last", value: "last" },
      ],
      defaultValue: "last",
      order: 3,
    },
    {
      name: "secondarySortColumn",
      type: "text",
      label: "Secondary Sort Column",
      description: "Optional secondary sort column",
      order: 4,
    },
  ],
};

const recordIdSchema: NodeConfigSchema = {
  nodeType: "record-id",
  label: "Record ID",
  fields: [
    {
      name: "outputColumn",
      type: "text",
      label: "Output Column",
      description: "Name of the ID column to create",
      defaultValue: "record_id",
      validation: { required: true },
      order: 1,
    },
    {
      name: "idFormat",
      type: "select",
      label: "ID Format",
      description: "Format of the generated ID",
      options: [
        { label: "Sequential", value: "sequential" },
        { label: "UUID", value: "uuid" },
        { label: "Hash", value: "hash" },
      ],
      defaultValue: "sequential",
      validation: { required: true },
      order: 2,
    },
    {
      name: "startValue",
      type: "number",
      label: "Start Value",
      description: "Starting value for sequential IDs",
      defaultValue: 1,
      visibleWhen: { field: "idFormat", operator: "eq", value: "sequential" },
      order: 3,
    },
    {
      name: "resetOnGroup",
      type: "boolean",
      label: "Reset on Group",
      description: "Reset ID counter for each group",
      defaultValue: false,
      order: 4,
    },
    {
      name: "groupColumn",
      type: "text",
      label: "Group Column",
      description: "Column to group by for ID reset",
      visibleWhen: { field: "resetOnGroup", operator: "eq", value: true },
      order: 5,
    },
  ],
};

const reformatSchema: NodeConfigSchema = {
  nodeType: "reformat",
  label: "Reformat",
  fields: [
    {
      name: "targetColumn",
      type: "text",
      label: "Target Column",
      description: "Column to reformat",
      validation: { required: true },
      order: 1,
    },
    {
      name: "formatExpression",
      type: "textarea",
      label: "Format Expression",
      description: "Expression defining the new format",
      validation: { required: true },
      order: 2,
    },
    {
      name: "outputColumnName",
      type: "text",
      label: "Output Column Name",
      description: "Name for the reformatted output column",
      order: 3,
    },
    {
      name: "outputDataType",
      type: "select",
      label: "Output Data Type",
      description: "Data type of the output column",
      options: [
        { label: "String", value: "string" },
        { label: "Number", value: "number" },
        { label: "Date", value: "date" },
        { label: "Boolean", value: "boolean" },
        { label: "JSON", value: "json" },
      ],
      validation: { required: true },
      order: 4,
    },
  ],
};


// ── Join/Parse Category Schemas ─────────────────────────────────────────────

const exceptSchema: NodeConfigSchema = {
  nodeType: "except",
  label: "Except",
  fields: [
    { name: "matchMode", type: "select", label: "Match Mode", description: "How to compare rows between inputs", options: [{ label: "All Columns", value: "all-columns" }, { label: "Specific Columns", value: "specific-columns" }], defaultValue: "all-columns", validation: { required: true }, order: 1 },
    { name: "comparisonColumns", type: "multi-select", label: "Comparison Columns", description: "Columns to use for comparison", options: [], visibleWhen: { field: "matchMode", operator: "eq", value: "specific-columns" }, order: 2 },
    { name: "distinctOnly", type: "boolean", label: "Distinct Only", description: "Return only distinct rows", defaultValue: false, order: 3 },
  ],
};

const intersectSchema: NodeConfigSchema = {
  nodeType: "intersect",
  label: "Intersect",
  fields: [
    { name: "matchMode", type: "select", label: "Match Mode", description: "How to compare rows between inputs", options: [{ label: "All Columns", value: "all-columns" }, { label: "Specific Columns", value: "specific-columns" }], defaultValue: "all-columns", validation: { required: true }, order: 1 },
    { name: "comparisonColumns", type: "multi-select", label: "Comparison Columns", description: "Columns to use for comparison", options: [], visibleWhen: { field: "matchMode", operator: "eq", value: "specific-columns" }, order: 2 },
    { name: "distinctOnly", type: "boolean", label: "Distinct Only", description: "Return only distinct rows", defaultValue: false, order: 3 },
  ],
};

const unionSchema: NodeConfigSchema = {
  nodeType: "union",
  label: "Union",
  fields: [
    { name: "unionMode", type: "select", label: "Union Mode", description: "Whether to include all rows or only distinct", options: [{ label: "All", value: "all" }, { label: "Distinct", value: "distinct" }], defaultValue: "all", validation: { required: true }, order: 1 },
    { name: "columnAlignment", type: "select", label: "Column Alignment", description: "How to align columns between inputs", options: [{ label: "By Position", value: "by-position" }, { label: "By Name", value: "by-name" }], defaultValue: "by-position", validation: { required: true }, order: 2 },
    { name: "fillMissingWithNull", type: "boolean", label: "Fill Missing With Null", description: "Fill missing columns with null values", defaultValue: true, order: 3 },
  ],
};

const unionByNameSchema: NodeConfigSchema = {
  nodeType: "union-by-name",
  label: "Union By Name",
  fields: [
    { name: "caseSensitiveMatching", type: "boolean", label: "Case-Sensitive Matching", description: "Match column names with case sensitivity", defaultValue: false, order: 1 },
    { name: "missingColumnHandling", type: "select", label: "Missing Column Handling", description: "How to handle columns that exist in one input but not the other", options: [{ label: "Error", value: "error" }, { label: "Fill Null", value: "fill-null" }, { label: "Skip", value: "skip" }], defaultValue: "fill-null", validation: { required: true }, order: 2 },
    { name: "strictTypeMatching", type: "boolean", label: "Strict Type Matching", description: "Require matching column types", defaultValue: false, order: 3 },
  ],
};

const regexSchema: NodeConfigSchema = {
  nodeType: "regex",
  label: "Regex",
  fields: [
    { name: "sourceColumn", type: "text", label: "Source Column", description: "Column to apply regex on", validation: { required: true }, order: 1 },
    { name: "regexPattern", type: "textarea", label: "Regex Pattern", description: "Regular expression pattern", validation: { required: true }, order: 2 },
    { name: "captureGroupNames", type: "text", label: "Capture Group Names", description: "Comma-separated names for capture groups", order: 3 },
    { name: "outputMode", type: "select", label: "Output Mode", description: "How to output regex results", options: [{ label: "Replace", value: "replace" }, { label: "Extract", value: "extract" }, { label: "Split", value: "split" }], defaultValue: "extract", validation: { required: true }, order: 4 },
    { name: "globalMatch", type: "boolean", label: "Global Match", description: "Match all occurrences", defaultValue: false, order: 5 },
  ],
};

const textToColumnsSchema: NodeConfigSchema = {
  nodeType: "text-to-columns",
  label: "Text To Columns",
  fields: [
    { name: "sourceColumn", type: "text", label: "Source Column", description: "Column containing text to split", validation: { required: true }, order: 1 },
    { name: "delimiter", type: "text", label: "Delimiter", description: "Character or string to split on", defaultValue: ",", validation: { required: true }, order: 2 },
    { name: "outputColumnCount", type: "number", label: "Output Column Count", description: "Number of output columns to generate", defaultValue: 2, validation: { required: true }, order: 3 },
    { name: "outputColumnPrefix", type: "text", label: "Output Column Prefix", description: "Prefix for generated column names", defaultValue: "col_", order: 4 },
    { name: "trimResults", type: "boolean", label: "Trim Results", description: "Trim whitespace from split values", defaultValue: true, order: 5 },
  ],
};

// ── Logic Category Schemas ──────────────────────────────────────────────────

const andSchema: NodeConfigSchema = {
  nodeType: "and",
  label: "And",
  fields: [
    { name: "description", type: "text", label: "Description", description: "Description of this And gate", order: 1 },
    { name: "timeout", type: "number", label: "Timeout (seconds)", description: "Maximum time to wait for all inputs", defaultValue: 300, order: 2 },
  ],
};

const endFailureSchema: NodeConfigSchema = {
  nodeType: "end-failure",
  label: "End Failure",
  fields: [
    { name: "failureMessage", type: "textarea", label: "Failure Message", description: "Message to display on pipeline failure", validation: { required: true }, order: 1 },
    { name: "errorCode", type: "text", label: "Error Code", description: "Error code for programmatic handling", order: 2 },
  ],
};

const endSuccessSchema: NodeConfigSchema = {
  nodeType: "end-success",
  label: "End Success",
  fields: [
    { name: "successMessage", type: "text", label: "Success Message", description: "Message to display on pipeline success", order: 1 },
    { name: "sendNotification", type: "boolean", label: "Send Notification", description: "Send notification on completion", defaultValue: false, order: 2 },
  ],
};

const fileIteratorSchema: NodeConfigSchema = {
  nodeType: "file-iterator",
  label: "File Iterator",
  fields: [
    { name: "filePathPattern", type: "text", label: "File Path Pattern", description: "Glob pattern for matching files", validation: { required: true }, order: 1 },
    { name: "storageLocation", type: "select", label: "Storage Location", description: "Where to look for files", options: SHARED_STORAGE_OPTIONS, validation: { required: true }, order: 2 },
    { name: "fileTypeFilter", type: "text", label: "File Type Filter", description: "Filter by file extension (e.g., .csv, .json)", order: 3 },
    { name: "recursive", type: "boolean", label: "Recursive", description: "Search subdirectories recursively", defaultValue: false, order: 4 },
    { name: "variableName", type: "text", label: "Variable Name", description: "Variable name for the current file path", defaultValue: "current_file", validation: { required: true }, order: 5 },
  ],
};

const fixedIteratorSchema: NodeConfigSchema = {
  nodeType: "fixed-iterator",
  label: "Fixed Iterator",
  fields: [
    { name: "valuesList", type: "textarea", label: "Values List", description: "One value per line to iterate over", validation: { required: true }, order: 1 },
    { name: "variableName", type: "text", label: "Variable Name", description: "Variable name for the current value", defaultValue: "current_value", validation: { required: true }, order: 2 },
    { name: "trimValues", type: "boolean", label: "Trim Values", description: "Trim whitespace from each value", defaultValue: true, order: 3 },
  ],
};

const stateTableIteratorSchema: NodeConfigSchema = {
  nodeType: "state-table-iterator",
  label: "State Table Iterator",
  fields: [
    { name: "startValue", type: "number", label: "Start Value", description: "Starting value of the sequence", defaultValue: 0, validation: { required: true }, order: 1 },
    { name: "endValue", type: "number", label: "End Value", description: "Ending value of the sequence", defaultValue: 10, validation: { required: true }, order: 2 },
    { name: "step", type: "number", label: "Step", description: "Increment between values", defaultValue: 1, validation: { required: true }, order: 3 },
    { name: "variableName", type: "text", label: "Variable Name", description: "Variable name for the current value", defaultValue: "i", validation: { required: true }, order: 4 },
  ],
};

const ifSchema: NodeConfigSchema = {
  nodeType: "if",
  label: "If",
  fields: [
    { name: "conditionExpression", type: "textarea", label: "Condition Expression", description: "Expression to evaluate", validation: { required: true }, order: 1 },
    { name: "conditionType", type: "select", label: "Condition Type", description: "Type of condition to evaluate", options: [{ label: "SQL Expression", value: "sql-expression" }, { label: "Variable Comparison", value: "variable-comparison" }, { label: "Row Count Check", value: "row-count-check" }], defaultValue: "sql-expression", validation: { required: true }, order: 2 },
    { name: "description", type: "text", label: "Description", description: "Description of this condition", order: 3 },
  ],
};

const loopIteratorSchema: NodeConfigSchema = {
  nodeType: "loop-iterator",
  label: "Loop Iterator",
  fields: [
    { name: "variableName", type: "text", label: "Variable Name", description: "Loop variable name", defaultValue: "i", validation: { required: true }, order: 1 },
    { name: "startValue", type: "number", label: "Start Value", description: "Starting value", defaultValue: 0, validation: { required: true }, order: 2 },
    { name: "endValue", type: "number", label: "End Value", description: "Ending value", defaultValue: 10, validation: { required: true }, order: 3 },
    { name: "step", type: "number", label: "Step", description: "Increment per iteration", defaultValue: 1, validation: { required: true }, order: 4 },
    { name: "breakCondition", type: "textarea", label: "Break Condition", description: "Expression that stops the loop when true", order: 5 },
  ],
};

const orSchema: NodeConfigSchema = {
  nodeType: "or",
  label: "Or",
  fields: [
    { name: "description", type: "text", label: "Description", description: "Description of this Or gate", order: 1 },
    { name: "timeout", type: "number", label: "Timeout (seconds)", description: "Maximum time to wait for any input", defaultValue: 300, order: 2 },
  ],
};

const retrySchema: NodeConfigSchema = {
  nodeType: "retry",
  label: "Retry",
  fields: [
    { name: "maxAttempts", type: "number", label: "Max Attempts", description: "Maximum number of retry attempts", defaultValue: 3, validation: { required: true }, order: 1 },
    { name: "delaySeconds", type: "number", label: "Delay (seconds)", description: "Delay between retries", defaultValue: 5, validation: { required: true }, order: 2 },
    { name: "backoffStrategy", type: "select", label: "Backoff Strategy", description: "How to increase delay between retries", options: [{ label: "Fixed", value: "fixed" }, { label: "Exponential", value: "exponential" }, { label: "Linear", value: "linear" }], defaultValue: "fixed", validation: { required: true }, order: 3 },
    { name: "retryCondition", type: "textarea", label: "Retry Condition", description: "Expression that determines if retry is eligible", order: 4 },
  ],
};

const startSchema: NodeConfigSchema = {
  nodeType: "start",
  label: "Start",
  fields: [
    { name: "pipelineDescription", type: "textarea", label: "Pipeline Description", description: "Description of this orchestration pipeline", order: 1 },
    { name: "scheduleExpression", type: "text", label: "Schedule Expression", description: "Cron expression for scheduled execution", order: 2 },
  ],
};

const tableIteratorSchema: NodeConfigSchema = {
  nodeType: "table-iterator",
  label: "Table Iterator",
  fields: [
    { name: "sourceQuery", type: "textarea", label: "Source Query", description: "SQL query or table name to iterate over", validation: { required: true }, order: 1 },
    { name: "variableName", type: "text", label: "Variable Name", description: "Variable name for the current row", defaultValue: "current_row", validation: { required: true }, order: 2 },
    { name: "batchSize", type: "number", label: "Batch Size", description: "Number of rows to process per batch", defaultValue: 100, order: 3 },
    { name: "filterCondition", type: "textarea", label: "Filter Condition", description: "Optional filter to apply before iterating", order: 4 },
  ],
};


// ── Action Category Schemas ─────────────────────────────────────────────────

const alterWarehouseSchema: NodeConfigSchema = {
  nodeType: "alter-warehouse",
  label: "Alter Warehouse",
  fields: [
    { name: "warehouseName", type: "text", label: "Warehouse Name", description: "Name of the warehouse to alter", validation: { required: true }, order: 1 },
    { name: "operation", type: "select", label: "Operation", description: "Operation to perform on the warehouse", options: [{ label: "Resize", value: "resize" }, { label: "Suspend", value: "suspend" }, { label: "Resume", value: "resume" }, { label: "Set Properties", value: "set-properties" }], validation: { required: true }, order: 2 },
    { name: "warehouseSize", type: "select", label: "Warehouse Size", description: "New size for the warehouse", options: [{ label: "X-Small", value: "xsmall" }, { label: "Small", value: "small" }, { label: "Medium", value: "medium" }, { label: "Large", value: "large" }, { label: "X-Large", value: "xlarge" }], visibleWhen: { field: "operation", operator: "eq", value: "resize" }, order: 3 },
  ],
};

const assertExternalTableSchema: NodeConfigSchema = {
  nodeType: "assert-external-table",
  label: "Assert External Table",
  fields: [
    { name: "database", type: "select", label: "Database", options: SHARED_DATABASE_OPTIONS, validation: { required: true }, order: 1 },
    { name: "schema", type: "select", label: "Schema", options: SHARED_SCHEMA_OPTIONS, validation: { required: true }, order: 2 },
    { name: "tableName", type: "text", label: "Table Name", description: "Name of the external table to assert", validation: { required: true }, order: 3 },
    { name: "expectedColumnCount", type: "number", label: "Expected Column Count", description: "Expected number of columns in the table", validation: { required: true }, order: 4 },
  ],
};

const assertStateVariablesSchema: NodeConfigSchema = {
  nodeType: "assert-state-variables",
  label: "Assert State Variables",
  fields: [
    { name: "variableName", type: "text", label: "Variable Name", description: "Name of the variable to assert", validation: { required: true }, order: 1 },
    { name: "expectedValue", type: "text", label: "Expected Value", description: "Expected value of the variable", validation: { required: true }, order: 2 },
    { name: "comparisonOperator", type: "select", label: "Comparison Operator", description: "How to compare the variable value", options: [{ label: "Equals", value: "equals" }, { label: "Not Equals", value: "not-equals" }, { label: "Greater Than", value: "greater-than" }, { label: "Less Than", value: "less-than" }, { label: "Contains", value: "contains" }], defaultValue: "equals", validation: { required: true }, order: 3 },
    { name: "failMessage", type: "text", label: "Fail Message", description: "Message to display when assertion fails", order: 4 },
  ],
};

const assertTableSchema: NodeConfigSchema = {
  nodeType: "assert-table",
  label: "Assert Table",
  fields: [
    { name: "database", type: "select", label: "Database", options: SHARED_DATABASE_OPTIONS, validation: { required: true }, order: 1 },
    { name: "schema", type: "select", label: "Schema", options: SHARED_SCHEMA_OPTIONS, validation: { required: true }, order: 2 },
    { name: "tableName", type: "text", label: "Table Name", description: "Name of the table to assert", validation: { required: true }, order: 3 },
    { name: "assertionType", type: "select", label: "Assertion Type", description: "Type of assertion to perform", options: [{ label: "Exists", value: "exists" }, { label: "Row Count", value: "row-count" }, { label: "Column Exists", value: "column-exists" }], validation: { required: true }, order: 4 },
    { name: "expectedValue", type: "text", label: "Expected Value", description: "Expected value for the assertion", order: 5 },
  ],
};

const azureQueueStorageMessageSchema: NodeConfigSchema = {
  nodeType: "azure-queue-storage-message",
  label: "Azure Queue Storage Message",
  fields: [
    { name: "queueName", type: "text", label: "Queue Name", description: "Name of the Azure queue", validation: { required: true }, order: 1 },
    { name: "messageBody", type: "textarea", label: "Message Body", description: "Content of the message", validation: { required: true }, order: 2 },
    { name: "timeToLive", type: "number", label: "Time To Live (seconds)", description: "Message time-to-live in seconds", defaultValue: 604800, order: 3 },
    { name: "visibilityTimeout", type: "number", label: "Visibility Timeout (seconds)", description: "Initial visibility timeout in seconds", defaultValue: 0, order: 4 },
  ],
};

const cloudPubSubSchema: NodeConfigSchema = {
  nodeType: "cloud-pub-sub",
  label: "Cloud Pub/Sub",
  fields: [
    { name: "projectId", type: "text", label: "Project ID", description: "Google Cloud project ID", validation: { required: true }, order: 1 },
    { name: "topicName", type: "text", label: "Topic Name", description: "Pub/Sub topic name", validation: { required: true }, order: 2 },
    { name: "messageBody", type: "textarea", label: "Message Body", description: "Content of the message", validation: { required: true }, order: 3 },
    { name: "attributes", type: "textarea", label: "Attributes", description: "Message attributes in JSON format", order: 4 },
  ],
};

const cloudwatchPublishSchema: NodeConfigSchema = {
  nodeType: "cloudwatch-publish",
  label: "CloudWatch Publish",
  fields: [
    { name: "namespace", type: "text", label: "Namespace", description: "CloudWatch metric namespace", validation: { required: true }, order: 1 },
    { name: "metricName", type: "text", label: "Metric Name", description: "Name of the metric", validation: { required: true }, order: 2 },
    { name: "metricValue", type: "number", label: "Metric Value", description: "Value of the metric", validation: { required: true }, order: 3 },
    { name: "dimensions", type: "textarea", label: "Dimensions", description: "Metric dimensions in JSON format", order: 4 },
    { name: "unit", type: "select", label: "Unit", description: "Unit of the metric value", options: [{ label: "Count", value: "Count" }, { label: "Seconds", value: "Seconds" }, { label: "Bytes", value: "Bytes" }, { label: "Percent", value: "Percent" }, { label: "None", value: "None" }], defaultValue: "Count", order: 5 },
  ],
};

const createFileFormatSchema: NodeConfigSchema = {
  nodeType: "create-file-format",
  label: "Create File Format",
  fields: [
    { name: "formatName", type: "text", label: "Format Name", description: "Name for the file format", validation: { required: true }, order: 1 },
    { name: "formatType", type: "select", label: "Format Type", description: "Type of file format", options: [{ label: "CSV", value: "csv" }, { label: "JSON", value: "json" }, { label: "Parquet", value: "parquet" }, { label: "Avro", value: "avro" }, { label: "ORC", value: "orc" }, { label: "XML", value: "xml" }], validation: { required: true }, order: 2 },
    { name: "compression", type: "select", label: "Compression", description: "Compression algorithm", options: [{ label: "None", value: "none" }, { label: "GZIP", value: "gzip" }, { label: "Snappy", value: "snappy" }, { label: "ZSTD", value: "zstd" }, { label: "LZO", value: "lzo" }], defaultValue: "none", order: 3 },
    { name: "fieldDelimiter", type: "text", label: "Field Delimiter", description: "Delimiter between fields", defaultValue: ",", visibleWhen: { field: "formatType", operator: "eq", value: "csv" }, order: 4 },
    { name: "recordDelimiter", type: "text", label: "Record Delimiter", description: "Delimiter between records", defaultValue: "\\n", visibleWhen: { field: "formatType", operator: "eq", value: "csv" }, order: 5 },
  ],
};

const printVariablesSchema: NodeConfigSchema = {
  nodeType: "print-variables",
  label: "Print Variables",
  fields: [
    { name: "variableNames", type: "textarea", label: "Variable Names", description: "One variable name per line", validation: { required: true }, order: 1 },
    { name: "outputFormat", type: "select", label: "Output Format", description: "Format for the output", options: [{ label: "Plain", value: "plain" }, { label: "JSON", value: "json" }, { label: "Table", value: "table" }], defaultValue: "plain", order: 2 },
  ],
};

const pythonPushdownSchema: NodeConfigSchema = {
  nodeType: "python-pushdown",
  label: "Python Pushdown",
  fields: [
    { name: "scriptCode", type: "textarea", label: "Script Code", description: "Python script to execute", validation: { required: true }, order: 1 },
    { name: "pythonVersion", type: "select", label: "Python Version", description: "Python runtime version", options: [{ label: "3.8", value: "3.8" }, { label: "3.9", value: "3.9" }, { label: "3.10", value: "3.10" }, { label: "3.11", value: "3.11" }], defaultValue: "3.10", validation: { required: true }, order: 2 },
    { name: "packages", type: "textarea", label: "Packages", description: "Required packages, one per line", order: 3 },
    { name: "timeout", type: "number", label: "Timeout (seconds)", description: "Maximum execution time", defaultValue: 300, order: 4 },
  ],
};

const runOrchestrationSchema: NodeConfigSchema = {
  nodeType: "run-orchestration",
  label: "Run Orchestration",
  fields: [
    { name: "pipelineName", type: "select", label: "Pipeline Name", description: "Orchestration pipeline to run", options: [], validation: { required: true }, order: 1 },
    { name: "waitForCompletion", type: "boolean", label: "Wait For Completion", description: "Wait for the pipeline to finish before continuing", defaultValue: true, order: 2 },
    { name: "timeout", type: "number", label: "Timeout (seconds)", description: "Maximum time to wait for completion", defaultValue: 3600, order: 3 },
  ],
};

const runSharedPipelineSchema: NodeConfigSchema = {
  nodeType: "run-shared-pipeline",
  label: "Run Shared Pipeline",
  fields: [
    { name: "sharedPipelineName", type: "select", label: "Shared Pipeline Name", description: "Shared pipeline to execute", options: [], validation: { required: true }, order: 1 },
    { name: "parameters", type: "textarea", label: "Parameters", description: "Pipeline parameters in JSON format", order: 2 },
    { name: "waitForCompletion", type: "boolean", label: "Wait For Completion", description: "Wait for the pipeline to finish", defaultValue: true, order: 3 },
  ],
};

const actionRunTransformationSchema: NodeConfigSchema = {
  nodeType: "action-run-transformation",
  label: "Run Transformation",
  fields: [
    { name: "transformationPipeline", type: "select", label: "Transformation Pipeline", description: "Transformation pipeline to execute", options: [], validation: { required: true }, order: 1 },
    { name: "waitForCompletion", type: "boolean", label: "Wait For Completion", description: "Wait for the transformation to finish", defaultValue: true, order: 2 },
  ],
};

const sendEmailSchema: NodeConfigSchema = {
  nodeType: "send-email",
  label: "Send Email",
  fields: [
    { name: "recipients", type: "textarea", label: "Recipients", description: "Email addresses, one per line", validation: { required: true }, order: 1 },
    { name: "subject", type: "text", label: "Subject", description: "Email subject line", validation: { required: true }, order: 2 },
    { name: "body", type: "textarea", label: "Body", description: "Email body content", validation: { required: true }, order: 3 },
    { name: "attachment", type: "boolean", label: "Include Attachment", description: "Attach pipeline output data", defaultValue: false, order: 4 },
    { name: "triggerCondition", type: "select", label: "Trigger Condition", description: "When to send the email", options: [{ label: "Always", value: "always" }, { label: "On Success", value: "on-success" }, { label: "On Failure", value: "on-failure" }], defaultValue: "always", order: 5 },
  ],
};

const snsMessageSchema: NodeConfigSchema = {
  nodeType: "sns-message",
  label: "SNS Message",
  fields: [
    { name: "topicArn", type: "text", label: "Topic ARN", description: "ARN of the SNS topic", validation: { required: true }, order: 1 },
    { name: "subject", type: "text", label: "Subject", description: "Message subject", order: 2 },
    { name: "messageBody", type: "textarea", label: "Message Body", description: "Content of the message", validation: { required: true }, order: 3 },
    { name: "messageAttributes", type: "textarea", label: "Message Attributes", description: "Message attributes in JSON format", order: 4 },
  ],
};

const sqsMessageSchema: NodeConfigSchema = {
  nodeType: "sqs-message",
  label: "SQS Message",
  fields: [
    { name: "queueUrl", type: "text", label: "Queue URL", description: "URL of the SQS queue", validation: { required: true }, order: 1 },
    { name: "messageBody", type: "textarea", label: "Message Body", description: "Content of the message", validation: { required: true }, order: 2 },
    { name: "delaySeconds", type: "number", label: "Delay (seconds)", description: "Delay before message becomes visible", defaultValue: 0, order: 3 },
    { name: "messageGroupId", type: "text", label: "Message Group ID", description: "Group ID for FIFO queues", order: 4 },
  ],
};

const updateStateSchema: NodeConfigSchema = {
  nodeType: "update-state",
  label: "Update State",
  fields: [
    { name: "variableName", type: "text", label: "Variable Name", description: "Name of the state variable to update", validation: { required: true }, order: 1 },
    { name: "newValueExpression", type: "textarea", label: "New Value Expression", description: "Expression for the new value", validation: { required: true }, order: 2 },
    { name: "valueType", type: "select", label: "Value Type", description: "Data type of the value", options: [{ label: "String", value: "string" }, { label: "Number", value: "number" }, { label: "Boolean", value: "boolean" }, { label: "Expression", value: "expression" }], defaultValue: "string", validation: { required: true }, order: 3 },
  ],
};

const webhookPostSchema: NodeConfigSchema = {
  nodeType: "webhook-post",
  label: "Webhook Post",
  fields: [
    { name: "url", type: "text", label: "URL", description: "Webhook endpoint URL", validation: { required: true }, order: 1 },
    { name: "httpMethod", type: "select", label: "HTTP Method", description: "HTTP method to use", options: [{ label: "POST", value: "POST" }, { label: "PUT", value: "PUT" }, { label: "PATCH", value: "PATCH" }], defaultValue: "POST", validation: { required: true }, order: 2 },
    { name: "headers", type: "textarea", label: "Headers", description: "Request headers in JSON format", order: 3 },
    { name: "body", type: "textarea", label: "Body", description: "Request body content", order: 4 },
    { name: "timeout", type: "number", label: "Timeout (seconds)", description: "Request timeout", defaultValue: 30, order: 5 },
  ],
};


// ── Report Category Schemas ─────────────────────────────────────────────────

const emailReportSchema: NodeConfigSchema = {
  nodeType: "email-report",
  label: "Email Report",
  fields: [
    { name: "recipients", type: "textarea", label: "Recipients", description: "Email addresses, one per line", validation: { required: true }, order: 1 },
    { name: "subject", type: "text", label: "Subject", description: "Email subject line", validation: { required: true }, order: 2 },
    { name: "bodyTemplate", type: "textarea", label: "Body Template", description: "Email body template with variable placeholders", validation: { required: true }, order: 3 },
    { name: "format", type: "select", label: "Format", description: "Email format", options: [{ label: "HTML", value: "html" }, { label: "Plain Text", value: "plain-text" }], defaultValue: "html", validation: { required: true }, order: 4 },
    { name: "includeDataAttachment", type: "boolean", label: "Include Data Attachment", description: "Attach data output to the email", defaultValue: false, order: 5 },
  ],
};

const powerbiWriteSchema: NodeConfigSchema = {
  nodeType: "powerbi-write",
  label: "PowerBI Write",
  fields: [
    { name: "workspaceName", type: "text", label: "Workspace Name", description: "PowerBI workspace name", validation: { required: true }, order: 1 },
    { name: "datasetName", type: "text", label: "Dataset Name", description: "Target dataset name", validation: { required: true }, order: 2 },
    { name: "tableName", type: "text", label: "Table Name", description: "Target table within the dataset", validation: { required: true }, order: 3 },
    { name: "writeMode", type: "select", label: "Write Mode", description: "How to write data to the dataset", options: SHARED_WRITE_MODE_OPTIONS, defaultValue: "append", validation: { required: true }, order: 4 },
    { name: "authMethod", type: "select", label: "Authentication Method", description: "How to authenticate with PowerBI", options: SHARED_AUTH_METHOD_OPTIONS, validation: { required: true }, order: 5 },
  ],
};

const tableauWriteSchema: NodeConfigSchema = {
  nodeType: "tableau-write",
  label: "Tableau Write",
  fields: [
    { name: "serverUrl", type: "text", label: "Server URL", description: "Tableau Server or Online URL", validation: { required: true }, order: 1 },
    { name: "projectName", type: "text", label: "Project Name", description: "Target project name", validation: { required: true }, order: 2 },
    { name: "datasourceName", type: "text", label: "Datasource Name", description: "Target datasource name", validation: { required: true }, order: 3 },
    { name: "writeMode", type: "select", label: "Write Mode", description: "How to write data", options: [{ label: "Append", value: "append" }, { label: "Overwrite", value: "overwrite" }, { label: "Replace", value: "replace" }], defaultValue: "append", validation: { required: true }, order: 4 },
    { name: "authMethod", type: "select", label: "Authentication Method", description: "How to authenticate with Tableau", options: SHARED_AUTH_METHOD_OPTIONS, validation: { required: true }, order: 5 },
  ],
};

const visualizeSchema: NodeConfigSchema = {
  nodeType: "visualize",
  label: "Visualize",
  fields: [
    { name: "chartType", type: "select", label: "Chart Type", description: "Type of visualization", options: [{ label: "Bar", value: "bar" }, { label: "Line", value: "line" }, { label: "Pie", value: "pie" }, { label: "Scatter", value: "scatter" }, { label: "Table", value: "table" }, { label: "Heatmap", value: "heatmap" }], validation: { required: true }, order: 1 },
    { name: "title", type: "text", label: "Title", description: "Chart title", validation: { required: true }, order: 2 },
    { name: "xAxisColumn", type: "text", label: "X-Axis Column", description: "Column for the X axis", validation: { required: true }, order: 3 },
    { name: "yAxisColumn", type: "text", label: "Y-Axis Column", description: "Column for the Y axis", validation: { required: true }, order: 4 },
    { name: "groupByColumn", type: "text", label: "Group By Column", description: "Column to group data by", order: 5 },
  ],
};

// ── Custom Category Schemas ─────────────────────────────────────────────────

const conditionSchema: NodeConfigSchema = {
  nodeType: "condition",
  label: "Condition",
  fields: [
    { name: "conditionExpression", type: "textarea", label: "Condition Expression", description: "Expression to evaluate", validation: { required: true }, order: 1 },
    { name: "conditionType", type: "select", label: "Condition Type", description: "Type of condition", options: [{ label: "SQL", value: "sql" }, { label: "Variable", value: "variable" }, { label: "Row Count", value: "row-count" }], defaultValue: "sql", validation: { required: true }, order: 2 },
    { name: "trueBranchLabel", type: "text", label: "True Branch Label", description: "Label for the true branch", defaultValue: "True", order: 3 },
    { name: "falseBranchLabel", type: "text", label: "False Branch Label", description: "Label for the false branch", defaultValue: "False", order: 4 },
  ],
};

const directorySchema: NodeConfigSchema = {
  nodeType: "directory",
  label: "Directory",
  fields: [
    { name: "directoryPath", type: "text", label: "Directory Path", description: "Path to the directory", validation: { required: true }, order: 1 },
    { name: "storageType", type: "select", label: "Storage Type", description: "Storage system type", options: SHARED_STORAGE_OPTIONS, validation: { required: true }, order: 2 },
    { name: "filePattern", type: "text", label: "File Pattern", description: "Glob pattern to match files", defaultValue: "*", order: 3 },
    { name: "recursive", type: "boolean", label: "Recursive", description: "Include subdirectories", defaultValue: false, order: 4 },
    { name: "action", type: "select", label: "Action", description: "Action to perform on the directory", options: [{ label: "List", value: "list" }, { label: "Read", value: "read" }, { label: "Watch", value: "watch" }], defaultValue: "list", validation: { required: true }, order: 5 },
  ],
};

const dynamicInputSchema: NodeConfigSchema = {
  nodeType: "dynamic-input",
  label: "Dynamic Input",
  fields: [
    { name: "inputSourceType", type: "select", label: "Input Source Type", description: "Type of dynamic input source", options: [{ label: "Table", value: "table" }, { label: "Query", value: "query" }, { label: "Variable", value: "variable" }], validation: { required: true }, order: 1 },
    { name: "sourceExpression", type: "textarea", label: "Source Expression", description: "Expression defining the input source", validation: { required: true }, order: 2 },
    { name: "refreshInterval", type: "number", label: "Refresh Interval (seconds)", description: "How often to refresh the input", defaultValue: 0, order: 3 },
  ],
};

const macroSchema: NodeConfigSchema = {
  nodeType: "macro",
  label: "Macro",
  fields: [
    { name: "macroName", type: "text", label: "Macro Name", description: "Name of the macro", validation: { required: true }, order: 1 },
    { name: "parameters", type: "textarea", label: "Parameters", description: "Macro parameters in JSON format", order: 2 },
    { name: "description", type: "text", label: "Description", description: "Description of what this macro does", order: 3 },
  ],
};

const pipelineSchema: NodeConfigSchema = {
  nodeType: "pipeline",
  label: "Pipeline",
  fields: [
    { name: "subPipelineName", type: "select", label: "Sub-Pipeline Name", description: "Pipeline to execute", options: [], validation: { required: true }, order: 1 },
    { name: "executionMode", type: "select", label: "Execution Mode", description: "How to execute the sub-pipeline", options: [{ label: "Synchronous", value: "synchronous" }, { label: "Asynchronous", value: "asynchronous" }], defaultValue: "synchronous", validation: { required: true }, order: 2 },
    { name: "parameters", type: "textarea", label: "Parameters", description: "Pipeline parameters in JSON format", order: 3 },
    { name: "waitForCompletion", type: "boolean", label: "Wait For Completion", description: "Wait for the sub-pipeline to finish", defaultValue: true, order: 4 },
  ],
};

const restApiSchema: NodeConfigSchema = {
  nodeType: "rest-api",
  label: "REST API",
  fields: [
    { name: "url", type: "text", label: "URL", description: "API endpoint URL", validation: { required: true }, order: 1 },
    { name: "httpMethod", type: "select", label: "HTTP Method", description: "HTTP method to use", options: SHARED_HTTP_METHOD_OPTIONS, defaultValue: "GET", validation: { required: true }, order: 2 },
    { name: "headers", type: "textarea", label: "Headers", description: "Request headers in JSON format", order: 3 },
    { name: "body", type: "textarea", label: "Body", description: "Request body content", order: 4 },
    { name: "authType", type: "select", label: "Authentication Type", description: "Authentication method", options: [{ label: "None", value: "none" }, { label: "Basic", value: "basic" }, { label: "Bearer", value: "bearer" }, { label: "OAuth2", value: "oauth2" }], defaultValue: "none", order: 5 },
    { name: "timeout", type: "number", label: "Timeout (seconds)", description: "Request timeout", defaultValue: 30, order: 6 },
  ],
};

const runStoredProcedureSchema: NodeConfigSchema = {
  nodeType: "run-stored-procedure",
  label: "Run Stored Procedure",
  fields: [
    { name: "database", type: "select", label: "Database", options: SHARED_DATABASE_OPTIONS, validation: { required: true }, order: 1 },
    { name: "schema", type: "select", label: "Schema", options: SHARED_SCHEMA_OPTIONS, validation: { required: true }, order: 2 },
    { name: "procedureName", type: "text", label: "Procedure Name", description: "Name of the stored procedure", validation: { required: true }, order: 3 },
    { name: "parameters", type: "textarea", label: "Parameters", description: "Procedure parameters", order: 4 },
    { name: "timeout", type: "number", label: "Timeout (seconds)", description: "Maximum execution time", defaultValue: 300, order: 5 },
  ],
};

const scriptSchema: NodeConfigSchema = {
  nodeType: "script",
  label: "Script",
  fields: [
    { name: "language", type: "select", label: "Language", description: "Scripting language", options: [{ label: "Python", value: "python" }, { label: "Bash", value: "bash" }, { label: "PowerShell", value: "powershell" }], defaultValue: "python", validation: { required: true }, order: 1 },
    { name: "scriptCode", type: "textarea", label: "Script Code", description: "Script to execute", validation: { required: true }, order: 2 },
    { name: "timeout", type: "number", label: "Timeout (seconds)", description: "Maximum execution time", defaultValue: 300, order: 3 },
    { name: "environmentVariables", type: "textarea", label: "Environment Variables", description: "Environment variables (KEY=VALUE, one per line)", order: 4 },
  ],
};

const sqlStatementSchema: NodeConfigSchema = {
  nodeType: "sql-statement",
  label: "SQL Statement",
  fields: [
    { name: "database", type: "select", label: "Database", options: SHARED_DATABASE_OPTIONS, validation: { required: true }, order: 1 },
    { name: "schema", type: "select", label: "Schema", options: SHARED_SCHEMA_OPTIONS, validation: { required: true }, order: 2 },
    { name: "sqlCode", type: "textarea", label: "SQL Code", description: "SQL statement to execute", validation: { required: true }, order: 3 },
    { name: "executionMode", type: "select", label: "Execution Mode", description: "How to execute the statement", options: [{ label: "Sequential", value: "sequential" }, { label: "Parallel", value: "parallel" }], defaultValue: "sequential", order: 4 },
  ],
};

const todoSchema: NodeConfigSchema = {
  nodeType: "todo",
  label: "ToDo",
  fields: [
    { name: "taskDescription", type: "textarea", label: "Task Description", description: "Description of the task", validation: { required: true }, order: 1 },
    { name: "assignee", type: "text", label: "Assignee", description: "Person assigned to this task", order: 2 },
    { name: "priority", type: "select", label: "Priority", description: "Task priority level", options: [{ label: "Low", value: "low" }, { label: "Medium", value: "medium" }, { label: "High", value: "high" }, { label: "Critical", value: "critical" }], defaultValue: "medium", validation: { required: true }, order: 3 },
    { name: "status", type: "select", label: "Status", description: "Current task status", options: [{ label: "Pending", value: "pending" }, { label: "In Progress", value: "in-progress" }, { label: "Done", value: "done" }], defaultValue: "pending", validation: { required: true }, order: 4 },
  ],
};

// ── Transform Category Schemas ──────────────────────────────────────────────

const pivotSchema: NodeConfigSchema = {
  nodeType: "pivot",
  label: "Pivot",
  fields: [
    { name: "groupByColumns", type: "multi-select", label: "Group By Columns", description: "Columns to group by", options: [], validation: { required: true }, order: 1 },
    { name: "pivotColumn", type: "text", label: "Pivot Column", description: "Column whose values become new columns", validation: { required: true }, order: 2 },
    { name: "valueColumn", type: "text", label: "Value Column", description: "Column containing values to aggregate", validation: { required: true }, order: 3 },
    { name: "aggregateFunction", type: "select", label: "Aggregate Function", description: "Function to aggregate values", options: SHARED_AGGREGATE_FUNCTION_OPTIONS, defaultValue: "SUM", validation: { required: true }, order: 4 },
    { name: "fillNullValue", type: "text", label: "Fill Null Value", description: "Value to use for null cells", order: 5 },
  ],
};

const unpivotSchema: NodeConfigSchema = {
  nodeType: "unpivot",
  label: "Unpivot",
  fields: [
    { name: "columnsToUnpivot", type: "multi-select", label: "Columns To Unpivot", description: "Columns to convert to rows", options: [], validation: { required: true }, order: 1 },
    { name: "nameColumnLabel", type: "text", label: "Name Column Label", description: "Label for the column containing original column names", defaultValue: "attribute", validation: { required: true }, order: 2 },
    { name: "valueColumnLabel", type: "text", label: "Value Column Label", description: "Label for the column containing values", defaultValue: "value", validation: { required: true }, order: 3 },
    { name: "excludeNulls", type: "boolean", label: "Exclude Nulls", description: "Exclude rows where the value is null", defaultValue: false, order: 4 },
  ],
};


// ── All Schemas Map ─────────────────────────────────────────────────────────────

export const nodeConfigSchemas: NodeConfigSchema[] = [
  sourceTableSchema,
  createTableSchema,
  alterTableSchema,
  dropTableSchema,
  createExternalTableSchema,
  createStreamSchema,
  deleteTablesSchema,
  refreshExternalTableSchema,
  sqlScriptSchema,
  truncateTableSchema,
  beginTransactionSchema,
  commitSchema,
  rollbackSchema,
  transformPipelineSchema,
  joinSchema,
  mergeSchema,
  filterSchema,
  aggregateSchema,
  logicSchema,
  rulesSchema,
  importSchema,
  semanticModelSchema,
  customSchema,
  runTransformationSchema,
  // Prepare Category
  dataCleansingSchema,
  dataMaskingSchema,
  deduplicateSchema,
  prepareFilterSchema,
  findDuplicatesSchema,
  generateRowsSchema,
  limitSchema,
  multiColumnEditSchema,
  multiColumnRenameSchema,
  orderBySchema,
  recordIdSchema,
  reformatSchema,
  // Join/Parse Category
  exceptSchema,
  intersectSchema,
  unionSchema,
  unionByNameSchema,
  regexSchema,
  textToColumnsSchema,
  // Logic Category
  andSchema,
  endFailureSchema,
  endSuccessSchema,
  fileIteratorSchema,
  fixedIteratorSchema,
  stateTableIteratorSchema,
  ifSchema,
  loopIteratorSchema,
  orSchema,
  retrySchema,
  startSchema,
  tableIteratorSchema,
  // Action Category
  alterWarehouseSchema,
  assertExternalTableSchema,
  assertStateVariablesSchema,
  assertTableSchema,
  azureQueueStorageMessageSchema,
  cloudPubSubSchema,
  cloudwatchPublishSchema,
  createFileFormatSchema,
  printVariablesSchema,
  pythonPushdownSchema,
  runOrchestrationSchema,
  runSharedPipelineSchema,
  actionRunTransformationSchema,
  sendEmailSchema,
  snsMessageSchema,
  sqsMessageSchema,
  updateStateSchema,
  webhookPostSchema,
  // Report Category
  emailReportSchema,
  powerbiWriteSchema,
  tableauWriteSchema,
  visualizeSchema,
  // Custom Category
  conditionSchema,
  directorySchema,
  dynamicInputSchema,
  macroSchema,
  pipelineSchema,
  restApiSchema,
  runStoredProcedureSchema,
  scriptSchema,
  sqlStatementSchema,
  todoSchema,
  // Transform Category
  pivotSchema,
  unpivotSchema,
];

// ── Node Categories & Card Metadata ─────────────────────────────────────────

export const nodeCategories: NodeCategory[] = [
  {
    id: "source-target",
    label: "Source/Target",
    cards: [
      { nodeType: "source-table", label: "MySQL", description: "Connect to a MySQL database", icon: "storage", defaultConfig: { connector: "mysql" } },
      { nodeType: "source-table", label: "PostgreSQL", description: "Connect to a PostgreSQL database", icon: "database", defaultConfig: { connector: "postgresql" } },
      { nodeType: "source-table", label: "MSSQL", description: "Connect to Microsoft SQL Server", icon: "storage", defaultConfig: { connector: "mssql" } },
      { nodeType: "source-table", label: "Oracle", description: "Connect to Oracle Database", icon: "dns", defaultConfig: { connector: "oracle" } },
      { nodeType: "source-table", label: "MongoDB", description: "Connect to MongoDB", icon: "leaf", defaultConfig: { connector: "mongodb" } },
      { nodeType: "source-table", label: "Snowflake", description: "Connect to Snowflake data warehouse", icon: "ac_unit", defaultConfig: { connector: "snowflake" } },
      { nodeType: "source-table", label: "BigQuery", description: "Connect to Google BigQuery", icon: "cloud_circle", defaultConfig: { connector: "bigquery" } },
      { nodeType: "source-table", label: "Redshift", description: "Connect to Amazon Redshift", icon: "rocket_launch", defaultConfig: { connector: "redshift" } },
      { nodeType: "source-table", label: "Synapse", description: "Connect to Azure Synapse Analytics", icon: "neurology", defaultConfig: { connector: "synapse" } },
      { nodeType: "source-table", label: "Hana", description: "Connect to SAP HANA", icon: "storage", defaultConfig: { connector: "hana" } },
      { nodeType: "source-table", label: "Databricks", description: "Connect to Databricks lakehouse", icon: "settings_suggest", defaultConfig: { connector: "databricks" } },
      { nodeType: "source-table", label: "S3", description: "Read from Amazon S3 bucket", icon: "inventory_2", defaultConfig: { connector: "amazon s3" } },
      { nodeType: "source-table", label: "GCS", description: "Read from Google Cloud Storage", icon: "cloud_circle", defaultConfig: { connector: "gcs" } },
      { nodeType: "source-table", label: "Azure Blob", description: "Read from Azure Blob Storage", icon: "cloud_upload", defaultConfig: { connector: "azure blob" } },
      { nodeType: "source-table", label: "SFTP", description: "Read from SFTP server", icon: "swap_vert", defaultConfig: { connector: "sftp" } },
      { nodeType: "source-table", label: "ADLS", description: "Read from Azure Data Lake Storage", icon: "cloud_upload", defaultConfig: { connector: "azure blob" } },
      { nodeType: "source-table", label: "OneDrive", description: "Read from Microsoft OneDrive", icon: "cloud", defaultConfig: { connector: "onedrive" } },
      { nodeType: "source-table", label: "Sharepoint", description: "Read from Microsoft SharePoint", icon: "share", defaultConfig: { connector: "sharepoint" } },
      { nodeType: "source-table", label: "Smartsheet", description: "Read from Smartsheet", icon: "grid_on", defaultConfig: { connector: "smartsheet" } },
      { nodeType: "source-table", label: "Google Sheets", description: "Read from Google Sheets", icon: "grid_on", defaultConfig: { connector: "google-sheets" } },
      { nodeType: "source-table", label: "Excel", description: "Read from Microsoft Excel files", icon: "table_chart", defaultConfig: { connector: "excel" } },
      { nodeType: "source-table", label: "Kafka", description: "Stream from Apache Kafka", icon: "stream", defaultConfig: { connector: "apache kafka" } },
      { nodeType: "source-table", label: "Kinesis", description: "Stream from Amazon Kinesis", icon: "dynamic_feed", defaultConfig: { connector: "kinesis" } },
      { nodeType: "source-table", label: "Salesforce", description: "Connect to Salesforce CRM", icon: "cloud", defaultConfig: { connector: "salesforce" } },
      { nodeType: "source-table", label: "Google Analytics", description: "Read from Google Analytics", icon: "analytics", defaultConfig: { connector: "google-analytics" } },
      { nodeType: "source-table", label: "HubSpot", description: "Connect to HubSpot", icon: "hub", defaultConfig: { connector: "hubspot" } },
      { nodeType: "source-table", label: "Stripe", description: "Connect to Stripe payments", icon: "payments", defaultConfig: { connector: "stripe" } },
      { nodeType: "source-table", label: "QuickBooks", description: "Connect to QuickBooks", icon: "receipt_long", defaultConfig: { connector: "quickbooks" } },
      { nodeType: "source-table", label: "REST API", description: "Connect to any REST API", icon: "api", defaultConfig: { connector: "rest api" } },
    ],
  },
  {
    id: "transform",
    label: "Transform",
    cards: [
      { nodeType: "transform-pipeline", label: "Deduplication", description: "Remove duplicate rows based on a key column", icon: "filter_list", defaultConfig: { transformType: "deduplication" } },
      { nodeType: "transform-pipeline", label: "Null Handling", description: "Replace or drop null values", icon: "block", defaultConfig: { transformType: "null-handling" } },
      { nodeType: "transform-pipeline", label: "PII Masking", description: "Mask or hash sensitive data", icon: "shield", defaultConfig: { transformType: "pii-masking" } },
      { nodeType: "transform-pipeline", label: "Aggregation", description: "Group and aggregate data", icon: "functions", defaultConfig: { transformType: "aggregate" } },
      { nodeType: "transform-pipeline", label: "Filter", description: "Filter rows by condition", icon: "filter_alt", defaultConfig: { transformType: "filter" } },
      { nodeType: "transform-pipeline", label: "Rename Columns", description: "Rename or alias columns", icon: "swap_horiz", defaultConfig: { transformType: "type-casting" } },
      { nodeType: "transform-pipeline", label: "Type Cast", description: "Convert column data types", icon: "verified", defaultConfig: { transformType: "data-validation" } },
      { nodeType: "transform-pipeline", label: "Pivot", description: "Pivot rows to columns", icon: "pivot_table_chart", defaultConfig: { transformType: "pivot" } },
      { nodeType: "transform-pipeline", label: "Unpivot", description: "Unpivot columns to rows", icon: "view_list", defaultConfig: { transformType: "unpivot" } },
    ],
  },
  {
    id: "prepare",
    label: "Prepare",
    cards: [
      { nodeType: "transform", label: "DataCleansing", description: "Clean and standardize data values", icon: "cleaning_services", defaultConfig: {} },
      { nodeType: "transform", label: "DataMasking", description: "Mask sensitive data fields", icon: "shield", defaultConfig: {} },
      { nodeType: "transform", label: "Deduplicate", description: "Remove duplicate rows", icon: "filter_list", defaultConfig: {} },
      { nodeType: "transform", label: "Filter", description: "Filter rows by condition", icon: "filter_alt", defaultConfig: {} },
      { nodeType: "transform", label: "FindDuplicates", description: "Identify duplicate records", icon: "find_replace", defaultConfig: {} },
      { nodeType: "transform", label: "GenerateRows", description: "Generate synthetic rows", icon: "add_box", defaultConfig: {} },
      { nodeType: "transform", label: "Limit", description: "Limit output row count", icon: "vertical_align_bottom", defaultConfig: {} },
      { nodeType: "transform", label: "MultiColumnEdit", description: "Edit multiple columns at once", icon: "edit_note", defaultConfig: {} },
      { nodeType: "transform", label: "MultiColumnRename", description: "Rename multiple columns", icon: "drive_file_rename_outline", defaultConfig: {} },
      { nodeType: "transform", label: "OrderBy", description: "Sort rows by column", icon: "sort", defaultConfig: {} },
      { nodeType: "transform", label: "RecordID", description: "Add a unique record identifier", icon: "tag", defaultConfig: {} },
      { nodeType: "transform", label: "Reformat", description: "Reformat column values", icon: "code", defaultConfig: {} },
    ],
  },
  {
    id: "join-parse",
    label: "Join / Parse",
    cards: [
      { nodeType: "transform", label: "Except", description: "Rows in first but not second", icon: "remove", defaultConfig: {} },
      { nodeType: "transform", label: "Intersect", description: "Rows common to both sets", icon: "filter_none", defaultConfig: {} },
      { nodeType: "join", label: "Join", description: "Join two datasets on a key", icon: "merge_type", defaultConfig: { joinType: "inner", leftKey: "", rightKey: "" } },
      { nodeType: "transform", label: "Mapping", description: "1-to-1 column mapping between source and target schemas", icon: "swap_horiz", defaultConfig: { transformType: "mapping", nodeMode: "input-output", mappingConfig: { sourceSchema: null, targetSchema: null, mappings: [] } } },
      { nodeType: "transform", label: "Union", description: "Combine rows from two sets", icon: "add", defaultConfig: {} },
      { nodeType: "transform", label: "UnionByName", description: "Union matching column names", icon: "playlist_add", defaultConfig: {} },
      { nodeType: "transform", label: "Regex", description: "Extract values with regex", icon: "content_cut", defaultConfig: {} },
      { nodeType: "transform", label: "TextToColumns", description: "Split text into columns", icon: "view_column", defaultConfig: {} },
    ],
  },
  {
    id: "logic",
    label: "Logic",
    cards: [
      { nodeType: "logic", label: "And", description: "Waits for all inputs to complete before continuing", icon: "radio_button_checked", defaultConfig: {} },
      { nodeType: "logic", label: "End Failure", description: "Mark the pipeline as failed", icon: "error", defaultConfig: {} },
      { nodeType: "logic", label: "End Success", description: "Mark the pipeline as succeeded", icon: "check_circle", defaultConfig: {} },
      { nodeType: "logic", label: "File Iterator", description: "Loop over matching files in a remote file system", icon: "folder_open", defaultConfig: {} },
      { nodeType: "logic", label: "Fixed Iterator", description: "Loop over rows of fixed data values", icon: "repeat", defaultConfig: {} },
      { nodeType: "logic", label: "State Table Iterator", description: "Loop over values of a state table sequence", icon: "grid_view", defaultConfig: {} },
      { nodeType: "logic", label: "If", description: "Evaluate a true/false expression and direct flow", icon: "share", defaultConfig: {} },
      { nodeType: "logic", label: "Loop Iterator", description: "Run a component multiple times, iterating a variable", icon: "loop", defaultConfig: {} },
      { nodeType: "logic", label: "Or", description: "Wait for any one input to complete before continuing", icon: "play_circle", defaultConfig: {} },
      { nodeType: "logic", label: "Retry", description: "Repeatedly run a connected component until it succeeds", icon: "replay", defaultConfig: {} },
      { nodeType: "logic", label: "Start", description: "The starting point for an orchestration pipeline", icon: "play_arrow", defaultConfig: {} },
      { nodeType: "logic", label: "Table Iterator", description: "Run a component on each row of data", icon: "table_rows", defaultConfig: {} },
    ],
  },
  {
    id: "rules",
    label: "Rules",
    cards: [
      { nodeType: "rules", label: "ValidationRule", description: "Validate data against rules", icon: "rule", defaultConfig: { ruleSet: "data-quality", failAction: "flag" } },
      { nodeType: "rules", label: "BusinessRule", description: "Apply business logic rules", icon: "checklist_rtl", defaultConfig: { ruleSet: "business-validation", failAction: "flag" } },
      { nodeType: "rules", label: "QualityCheck", description: "Run data quality checks", icon: "filter_alt", defaultConfig: { ruleSet: "data-quality", failAction: "flag" } },
      { nodeType: "rules", label: "ComplianceRule", description: "Enforce compliance policies", icon: "gavel", defaultConfig: { ruleSet: "compliance", failAction: "halt" } },
      { nodeType: "rules", label: "SchemaValidation", description: "Validate against a schema", icon: "schema", defaultConfig: { ruleSet: "custom", failAction: "reject" } },
      { nodeType: "rules", label: "ErrorHandler", description: "Handle rule violations", icon: "error_outline", defaultConfig: { ruleSet: "custom", failAction: "flag" } },
    ],
  },
  {
    id: "ddl-transaction",
    label: "DDL/Transaction",
    cards: [
      { nodeType: "ddl", label: "Alter Table", description: "Modify an existing table structure", icon: "table_chart", defaultConfig: { subtype: "alter-table" } },
      { nodeType: "ddl", label: "Create External Table", description: "Create a table that references external data", icon: "table_chart", defaultConfig: { subtype: "create-external-table" } },
      { nodeType: "ddl", label: "Create Stream", description: "Create a new Snowflake Stream", icon: "table_chart", defaultConfig: { subtype: "create-stream" } },
      { nodeType: "ddl", label: "Create Table", description: "Create or replace a table", icon: "table_chart", defaultConfig: { subtype: "create-table" } },
      { nodeType: "ddl", label: "Delete Tables", description: "Delete a list of tables", icon: "table_chart", defaultConfig: { subtype: "delete-tables" } },
      { nodeType: "ddl", label: "Refresh External Table", description: "Refresh an external table, re-sync metadata", icon: "table_chart", defaultConfig: { subtype: "refresh-external-table" } },
      { nodeType: "ddl", label: "SQL Script", description: "Execute one or more SQL statements", icon: "code", defaultConfig: { subtype: "sql-script" } },
      { nodeType: "ddl", label: "Truncate Table", description: "Remove all rows from a table, keep structure", icon: "table_chart", defaultConfig: { subtype: "truncate-table" } },
      { nodeType: "transaction", label: "Begin Transaction", description: "Start a new database transaction", icon: "play_circle", defaultConfig: { subtype: "begin" } },
      { nodeType: "transaction", label: "Commit", description: "Commit the current transaction", icon: "check_circle", defaultConfig: { subtype: "commit" } },
      { nodeType: "transaction", label: "Rollback", description: "Rollback the current transaction", icon: "undo", defaultConfig: { subtype: "rollback" } },
    ],
  },
  {
    id: "action",
    label: "Action",
    cards: [
      { nodeType: "custom", label: "Alter Warehouse", description: "Edit the warehouse using Snowflake's Alter Warehouse function", icon: "settings_suggest", defaultConfig: { action: "alter-warehouse" } },
      { nodeType: "custom", label: "Assert External Table", description: "Confirm that an external table has been correctly created", icon: "verified", defaultConfig: { action: "assert-external-table" } },
      { nodeType: "custom", label: "Assert State Variables", description: "Verify that a state variable value is as expected", icon: "attach_money", defaultConfig: { action: "assert-state-variables" } },
      { nodeType: "custom", label: "Assert Table", description: "Confirm that a target table has been correctly created", icon: "checklist", defaultConfig: { action: "assert-table" } },
      { nodeType: "custom", label: "Azure Queue Storage Message", description: "Post a message to an Azure Queue Storage queue", icon: "inbox", defaultConfig: { action: "azure-queue-message" } },
      { nodeType: "custom", label: "Cloud Pub/Sub", description: "Post a message to a Google Cloud Pub/Sub topic", icon: "cloud_queue", defaultConfig: { action: "cloud-pubsub" } },
      { nodeType: "custom", label: "CloudWatch Publish", description: "Publish metrics to CloudWatch", icon: "monitoring", defaultConfig: { action: "cloudwatch-publish" } },
      { nodeType: "custom", label: "Create File Format", description: "Create a file format for bulk loading/unloading of Snowflake data", icon: "print", defaultConfig: { action: "create-file-format" } },
      { nodeType: "custom", label: "Print Variables", description: "Write the values of variables into the task message", icon: "data_object", defaultConfig: { action: "print-variables" } },
      { nodeType: "custom", label: "Python Pushdown", description: "Execute a script and write output into the task message", icon: "code", defaultConfig: { action: "python-pushdown" } },
      { nodeType: "custom", label: "Run Orchestration", description: "Run an orchestration pipeline to completion", icon: "settings", defaultConfig: { action: "run-orchestration" } },
      { nodeType: "custom", label: "Run Shared Pipeline", description: "Run a shared pipeline to completion", icon: "device_hub", defaultConfig: { action: "run-shared-pipeline" } },
      { nodeType: "custom", label: "Run Transformation", description: "Run a transformation pipeline to completion", icon: "settings", defaultConfig: { action: "run-transformation" } },
      { nodeType: "custom", label: "Send Email", description: "Send emails upon any pipeline failure or success", icon: "email", defaultConfig: { action: "send-email" } },
      { nodeType: "custom", label: "SNS Message", description: "Send a simple message to an SNS topic", icon: "campaign", defaultConfig: { action: "sns-message" } },
      { nodeType: "custom", label: "SQS Message", description: "Post a message to an Amazon Simple Queue Service queue", icon: "inbox", defaultConfig: { action: "sqs-message" } },
      { nodeType: "custom", label: "Update State", description: "Update the values of state variables", icon: "sync", defaultConfig: { action: "update-state" } },
      { nodeType: "custom", label: "Webhook Post", description: "Send a payload or message to a unique URL", icon: "webhook", defaultConfig: { action: "webhook-post" } },
    ],
  },
  {
    id: "report",
    label: "Report",
    cards: [
      { nodeType: "custom", label: "Email", description: "Send data via email", icon: "email", defaultConfig: { action: "email" } },
      { nodeType: "custom", label: "PowerBI Write", description: "Write to Power BI dataset", icon: "bar_chart", defaultConfig: { action: "powerbi-write" } },
      { nodeType: "custom", label: "Tableau Write", description: "Write to Tableau server", icon: "auto_graph", defaultConfig: { action: "tableau-write" } },
      { nodeType: "custom", label: "Visualize", description: "Create inline visualizations", icon: "monitoring", defaultConfig: { action: "visualize" } },
    ],
  },
  {
    id: "semantic-models",
    label: "Semantic Models",
    cards: [
      { nodeType: "semantic-model", label: "Core Patient Schema", description: "Healthcare patient data model", icon: "schema", defaultConfig: { modelId: "core-patient-schema", version: "latest" } },
      { nodeType: "semantic-model", label: "Global Invoice", description: "Invoice and billing data model", icon: "schema", defaultConfig: { modelId: "global-invoice", version: "latest" } },
      { nodeType: "semantic-model", label: "Inventory Ledger", description: "Inventory tracking data model", icon: "schema", defaultConfig: { modelId: "inventory-ledger", version: "latest" } },
      { nodeType: "semantic-model", label: "Customer Dimension", description: "Customer dimension data model", icon: "schema", defaultConfig: { modelId: "customer-dimension", version: "latest" } },
      { nodeType: "semantic-model", label: "Sales Fact", description: "Sales fact table data model", icon: "schema", defaultConfig: { modelId: "sales-fact", version: "latest" } },
    ],
  },
  {
    id: "domain-models",
    label: "Domain Models",
    cards: [
      { nodeType: "domain-model", label: "Healthcare", description: "Healthcare industry domain models", icon: "local_hospital", defaultConfig: { industry: "healthcare" } },
      { nodeType: "domain-model", label: "Insurance", description: "Insurance industry domain models", icon: "shield", defaultConfig: { industry: "insurance" } },
      { nodeType: "domain-model", label: "Manufacturing", description: "Manufacturing industry domain models", icon: "precision_manufacturing", defaultConfig: { industry: "manufacturing" } },
      { nodeType: "domain-model", label: "Retail", description: "Retail industry domain models", icon: "storefront", defaultConfig: { industry: "retail" } },
      { nodeType: "domain-model", label: "Finance", description: "Finance industry domain models", icon: "account_balance", defaultConfig: { industry: "finance" } },
      { nodeType: "domain-model", label: "Logistics", description: "Logistics industry domain models", icon: "local_shipping", defaultConfig: { industry: "logistics" } },
      { nodeType: "domain-model", label: "Energy", description: "Energy industry domain models", icon: "bolt", defaultConfig: { industry: "energy" } },
      { nodeType: "domain-model", label: "Telecommunications", description: "Telecom industry domain models", icon: "cell_tower", defaultConfig: { industry: "telecommunications" } },
    ],
  },
  {
    id: "custom",
    label: "Custom",
    cards: [
      { nodeType: "custom", label: "Condition", description: "Branch flow by condition", icon: "call_split", defaultConfig: {} },
      { nodeType: "custom", label: "Directory", description: "Read from a directory", icon: "folder_open", defaultConfig: {} },
      { nodeType: "custom", label: "DynamicInput", description: "Dynamic input source", icon: "dynamic_feed", defaultConfig: {} },
      { nodeType: "custom", label: "Macro", description: "Reusable macro logic", icon: "memory", defaultConfig: {} },
      { nodeType: "custom", label: "Pipeline", description: "Embed a sub-pipeline", icon: "device_hub", defaultConfig: {} },
      { nodeType: "custom", label: "RestAPI", description: "Call an external REST API", icon: "api", defaultConfig: {} },
      { nodeType: "custom", label: "RunStoredProcedure", description: "Execute a stored procedure", icon: "storage", defaultConfig: {} },
      { nodeType: "custom", label: "Script", description: "Run a custom script", icon: "terminal", defaultConfig: {} },
      { nodeType: "custom", label: "SQLStatement", description: "Execute raw SQL", icon: "data_object", defaultConfig: {} },
      { nodeType: "custom", label: "ToDo", description: "Add a task placeholder", icon: "checklist", defaultConfig: {} },
    ],
  },
  {
    id: "load",
    label: "Load",
    cards: [
      {
        nodeType: "s3-load",
        label: "S3 Load",
        description: "Load data from an S3 bucket into Snowflake using COPY INTO",
        icon: "cloud_download",
        defaultConfig: {
          stageName: "",
          s3Prefix: "",
          pattern: "",
          credentialId: "",
          encryptionType: "",
          encryptionKey: "",
          warehouse: "",
          database: "",
          schema: "",
          targetTable: "",
          loadColumns: "",
          fileType: "CSV",
          compression: "",
          recordDelimiter: "",
          fieldDelimiter: "",
          skipHeader: 0,
          skipBlankLines: false,
          dateFormat: "",
          timeFormat: "",
          timestampFormat: "",
          escape: "",
          escapeUnenclosedField: "",
          trimSpace: false,
          fieldOptionallyEnclosed: "",
          nullIf: "",
          errorOnColumnCountMismatch: false,
          emptyFieldAsNull: true,
          replaceInvalidCharacters: false,
          encodingType: "",
          onError: "",
          sizeLimit: 0,
          purge: false,
          truncateColumns: false,
          force: false,
        },
      },
    ],
  },
];
