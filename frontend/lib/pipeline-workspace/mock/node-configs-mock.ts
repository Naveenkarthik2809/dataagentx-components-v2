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
      ...(field.options ? { options: field.options } : {}),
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
      name: "ifNotExists",
      type: "boolean",
      label: "IF NOT EXISTS",
      defaultValue: true,
      order: 9,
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
  nodeType: "begin-transaction",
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
        { label: "Deduplication", value: "deduplication" },
        { label: "Type Casting", value: "type-casting" },
        { label: "Null Handling", value: "null-handling" },
        { label: "Data Validation", value: "data-validation" },
        { label: "Standardization", value: "standardization" },
        { label: "PII Masking", value: "pii-masking" },
        { label: "Custom Expression", value: "custom-expression" },
      ],
      validation: { required: true },
      order: 1,
    },
    {
      name: "column",
      type: "text",
      label: "Target Column",
      description: "Column to apply the transformation on",
      validation: { required: true, minLength: 1 },
      order: 2,
    },
    {
      name: "strategy",
      type: "select",
      label: "Strategy",
      description: "Strategy for the transformation",
      options: [
        { label: "Static Value", value: "static" },
        { label: "Mean", value: "mean" },
        { label: "Median", value: "median" },
        { label: "Drop Row", value: "drop" },
      ],
      visibleWhen: { field: "transformType", operator: "eq", value: "null-handling" },
      order: 3,
    },
    {
      name: "staticValue",
      type: "text",
      label: "Static Value",
      description: "Value to use when strategy is static",
      visibleWhen: { field: "strategy", operator: "eq", value: "static" },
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
  ],
};

// ── All Schemas Map ─────────────────────────────────────────────────────────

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
      { nodeType: "logic", label: "Grid Iterator", description: "Loop over values of a simple sequence", icon: "grid_view", defaultConfig: {} },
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
      { nodeType: "custom", label: "Assert Scalar Variables", description: "Verify that a variable value is as expected", icon: "attach_money", defaultConfig: { action: "assert-scalar-variables" } },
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
      { nodeType: "custom", label: "Update Scalar", description: "Update the values of scalar variables", icon: "sync", defaultConfig: { action: "update-scalar" } },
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
];
