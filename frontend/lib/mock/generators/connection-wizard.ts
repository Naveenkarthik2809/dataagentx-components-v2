import { mockId } from "./helpers";

// ── Connector Auth Configuration ────────────────────────────────────────

export type AuthFieldType = "text" | "password" | "select" | "toggle";

export interface AuthField {
  name: string;
  label: string;
  type: AuthFieldType;
  required: boolean;
  placeholder?: string;
  options?: { label: string; value: string }[];
  defaultValue?: string | boolean;
  validation?: {
    minLength?: number;
    maxLength?: number;
    pattern?: string;
  };
}

export interface AuthMethod {
  id: string;
  name: string;
  description: string;
  fields: AuthField[];
}

export interface ConnectorAuthConfig {
  connectorId: string;
  connectorName: string;
  authMethods: AuthMethod[];
}

// ── Source Schema Discovery ─────────────────────────────────────────────

export interface SourceColumn {
  id: string;
  name: string;
  dataType: string;
  nullable: boolean;
  isPrimaryKey: boolean;
}

export interface SourceTable {
  id: string;
  name: string;
  schema: string;
  recordCount: number;
  columns: SourceColumn[];
}

export interface SourceSchema {
  id: string;
  name: string;
  tables: SourceTable[];
}

// ── Target Environment ──────────────────────────────────────────────────

export interface TargetColumn {
  id: string;
  name: string;
  dataType: string;
  nullable: boolean;
}

export interface TargetTable {
  id: string;
  name: string;
  schema: string;
  columns: TargetColumn[];
}

export interface EnvironmentStorage {
  id: string;
  name: string;
  schemas: { id: string; name: string; tables: TargetTable[] }[];
}

export interface EnvironmentConfig {
  id: string;
  name: string;
  type: "databricks" | "snowflake" | "dataagentx";
  icon: string;
  storageAreas: EnvironmentStorage[];
}

// ── Column Mapping ──────────────────────────────────────────────────────

export interface ColumnMapping {
  id: string;
  sourceColumnId: string;
  sourceTableId: string;
  targetColumnId: string;
  targetTableId: string;
}

// ── Load Types ──────────────────────────────────────────────────────────

export interface LoadTypeOption {
  id: string;
  name: string;
  description: string;
  icon: string;
}

export interface ConnectorLoadTypes {
  connectorId: string;
  loadTypes: LoadTypeOption[];
}

// ── Connection Record ───────────────────────────────────────────────────

export interface ConnectionRecord {
  id: string;
  name: string;
  connectorType: string;
  connectorIcon: string;
  environment: string;
  mappingSummary: {
    sourceTableCount: number;
    targetTableCount: number;
    columnMappingCount: number;
  };
  loadType: string;
  status: "healthy";
  createdAt: string;
  owner: string;
}

// ── Mock Data: Connector Auth Configs ───────────────────────────────────

export const connectorAuthConfigs: ConnectorAuthConfig[] = [
  {
    connectorId: "postgresql",
    connectorName: "PostgreSQL",
    authMethods: [
      {
        id: "pg-user-pass",
        name: "Username & Password",
        description: "Authenticate using a database username and password",
        fields: [
          {
            name: "host",
            label: "Host",
            type: "text",
            required: true,
            placeholder: "localhost",
            validation: { minLength: 1, maxLength: 255 },
          },
          {
            name: "port",
            label: "Port",
            type: "text",
            required: true,
            placeholder: "5432",
            defaultValue: "5432",
            validation: { pattern: "^[0-9]{1,5}$" },
          },
          {
            name: "database",
            label: "Database",
            type: "text",
            required: true,
            placeholder: "my_database",
            validation: { minLength: 1, maxLength: 63 },
          },
          {
            name: "username",
            label: "Username",
            type: "text",
            required: true,
            placeholder: "postgres",
            validation: { minLength: 1 },
          },
          {
            name: "password",
            label: "Password",
            type: "password",
            required: true,
            placeholder: "Enter password",
          },
          {
            name: "ssl",
            label: "Use SSL",
            type: "toggle",
            required: false,
            defaultValue: true,
          },
        ],
      },
      {
        id: "pg-connection-string",
        name: "Connection String",
        description: "Authenticate using a full PostgreSQL connection URI",
        fields: [
          {
            name: "connectionString",
            label: "Connection String",
            type: "password",
            required: true,
            placeholder: "postgresql://user:pass@host:5432/db",
            validation: { minLength: 10, pattern: "^postgresql://" },
          },
          {
            name: "ssl",
            label: "Use SSL",
            type: "toggle",
            required: false,
            defaultValue: true,
          },
        ],
      },
    ],
  },
  {
    connectorId: "snowflake",
    connectorName: "Snowflake",
    authMethods: [
      {
        id: "sf-user-pass",
        name: "Username & Password",
        description: "Authenticate with Snowflake account credentials",
        fields: [
          {
            name: "account",
            label: "Account Identifier",
            type: "text",
            required: true,
            placeholder: "org-account",
            validation: { minLength: 3, maxLength: 100 },
          },
          {
            name: "warehouse",
            label: "Warehouse",
            type: "select",
            required: true,
            options: [
              { label: "COMPUTE_WH", value: "COMPUTE_WH" },
              { label: "ANALYTICS_WH", value: "ANALYTICS_WH" },
              { label: "ETL_WH", value: "ETL_WH" },
            ],
          },
          {
            name: "username",
            label: "Username",
            type: "text",
            required: true,
            placeholder: "snowflake_user",
            validation: { minLength: 1 },
          },
          {
            name: "password",
            label: "Password",
            type: "password",
            required: true,
            placeholder: "Enter password",
          },
          {
            name: "role",
            label: "Role",
            type: "select",
            required: false,
            options: [
              { label: "ACCOUNTADMIN", value: "ACCOUNTADMIN" },
              { label: "SYSADMIN", value: "SYSADMIN" },
              { label: "PUBLIC", value: "PUBLIC" },
            ],
            defaultValue: "PUBLIC",
          },
        ],
      },
      {
        id: "sf-key-pair",
        name: "Key Pair Authentication",
        description: "Authenticate using RSA key pair for enhanced security",
        fields: [
          {
            name: "account",
            label: "Account Identifier",
            type: "text",
            required: true,
            placeholder: "org-account",
            validation: { minLength: 3, maxLength: 100 },
          },
          {
            name: "username",
            label: "Username",
            type: "text",
            required: true,
            placeholder: "snowflake_user",
            validation: { minLength: 1 },
          },
          {
            name: "privateKey",
            label: "Private Key",
            type: "password",
            required: true,
            placeholder: "Paste RSA private key",
          },
          {
            name: "passphrase",
            label: "Key Passphrase",
            type: "password",
            required: false,
            placeholder: "Optional passphrase",
          },
          {
            name: "warehouse",
            label: "Warehouse",
            type: "select",
            required: true,
            options: [
              { label: "COMPUTE_WH", value: "COMPUTE_WH" },
              { label: "ANALYTICS_WH", value: "ANALYTICS_WH" },
              { label: "ETL_WH", value: "ETL_WH" },
            ],
          },
        ],
      },
    ],
  },
  {
    connectorId: "databricks",
    connectorName: "Databricks",
    authMethods: [
      {
        id: "db-token",
        name: "Personal Access Token",
        description: "Authenticate using a Databricks personal access token",
        fields: [
          {
            name: "workspaceUrl",
            label: "Workspace URL",
            type: "text",
            required: true,
            placeholder: "https://dbc-xxxxx.cloud.databricks.com",
            validation: { minLength: 10, pattern: "^https://" },
          },
          {
            name: "token",
            label: "Access Token",
            type: "password",
            required: true,
            placeholder: "dapi...",
            validation: { minLength: 5 },
          },
          {
            name: "cluster",
            label: "Cluster",
            type: "select",
            required: true,
            options: [
              { label: "Production Cluster", value: "prod-cluster-01" },
              { label: "Development Cluster", value: "dev-cluster-01" },
              { label: "Analytics Cluster", value: "analytics-cluster-01" },
            ],
          },
          {
            name: "httpPath",
            label: "HTTP Path",
            type: "text",
            required: true,
            placeholder: "/sql/1.0/warehouses/abc123",
            validation: { minLength: 1 },
          },
        ],
      },
      {
        id: "db-oauth",
        name: "OAuth 2.0",
        description: "Authenticate using OAuth 2.0 service principal",
        fields: [
          {
            name: "workspaceUrl",
            label: "Workspace URL",
            type: "text",
            required: true,
            placeholder: "https://dbc-xxxxx.cloud.databricks.com",
            validation: { minLength: 10, pattern: "^https://" },
          },
          {
            name: "clientId",
            label: "Client ID",
            type: "text",
            required: true,
            placeholder: "Enter client ID",
            validation: { minLength: 1 },
          },
          {
            name: "clientSecret",
            label: "Client Secret",
            type: "password",
            required: true,
            placeholder: "Enter client secret",
          },
          {
            name: "autoReconnect",
            label: "Auto Reconnect",
            type: "toggle",
            required: false,
            defaultValue: true,
          },
        ],
      },
    ],
  },
];


// ── Mock Data: Source Schemas ───────────────────────────────────────────

export const sourceSchemas: SourceSchema[] = [
  {
    id: mockId("schema"),
    name: "public",
    tables: [
      {
        id: mockId("tbl"),
        name: "users",
        schema: "public",
        recordCount: 125430,
        columns: [
          { id: mockId("col"), name: "id", dataType: "uuid", nullable: false, isPrimaryKey: true },
          { id: mockId("col"), name: "email", dataType: "varchar(255)", nullable: false, isPrimaryKey: false },
          { id: mockId("col"), name: "full_name", dataType: "varchar(200)", nullable: false, isPrimaryKey: false },
          { id: mockId("col"), name: "created_at", dataType: "timestamp", nullable: false, isPrimaryKey: false },
          { id: mockId("col"), name: "last_login", dataType: "timestamp", nullable: true, isPrimaryKey: false },
          { id: mockId("col"), name: "is_active", dataType: "boolean", nullable: false, isPrimaryKey: false },
        ],
      },
      {
        id: mockId("tbl"),
        name: "orders",
        schema: "public",
        recordCount: 892104,
        columns: [
          { id: mockId("col"), name: "id", dataType: "bigint", nullable: false, isPrimaryKey: true },
          { id: mockId("col"), name: "user_id", dataType: "uuid", nullable: false, isPrimaryKey: false },
          { id: mockId("col"), name: "total_amount", dataType: "decimal(10,2)", nullable: false, isPrimaryKey: false },
          { id: mockId("col"), name: "currency", dataType: "varchar(3)", nullable: false, isPrimaryKey: false },
          { id: mockId("col"), name: "status", dataType: "varchar(20)", nullable: false, isPrimaryKey: false },
          { id: mockId("col"), name: "created_at", dataType: "timestamp", nullable: false, isPrimaryKey: false },
          { id: mockId("col"), name: "shipped_at", dataType: "timestamp", nullable: true, isPrimaryKey: false },
        ],
      },
      {
        id: mockId("tbl"),
        name: "products",
        schema: "public",
        recordCount: 4521,
        columns: [
          { id: mockId("col"), name: "id", dataType: "bigint", nullable: false, isPrimaryKey: true },
          { id: mockId("col"), name: "name", dataType: "varchar(300)", nullable: false, isPrimaryKey: false },
          { id: mockId("col"), name: "sku", dataType: "varchar(50)", nullable: false, isPrimaryKey: false },
          { id: mockId("col"), name: "price", dataType: "decimal(10,2)", nullable: false, isPrimaryKey: false },
          { id: mockId("col"), name: "category", dataType: "varchar(100)", nullable: true, isPrimaryKey: false },
          { id: mockId("col"), name: "stock_quantity", dataType: "integer", nullable: false, isPrimaryKey: false },
        ],
      },
    ],
  },
  {
    id: mockId("schema"),
    name: "analytics",
    tables: [
      {
        id: mockId("tbl"),
        name: "page_views",
        schema: "analytics",
        recordCount: 5420891,
        columns: [
          { id: mockId("col"), name: "id", dataType: "bigint", nullable: false, isPrimaryKey: true },
          { id: mockId("col"), name: "session_id", dataType: "uuid", nullable: false, isPrimaryKey: false },
          { id: mockId("col"), name: "user_id", dataType: "uuid", nullable: true, isPrimaryKey: false },
          { id: mockId("col"), name: "page_url", dataType: "text", nullable: false, isPrimaryKey: false },
          { id: mockId("col"), name: "referrer", dataType: "text", nullable: true, isPrimaryKey: false },
          { id: mockId("col"), name: "duration_ms", dataType: "integer", nullable: true, isPrimaryKey: false },
          { id: mockId("col"), name: "viewed_at", dataType: "timestamp", nullable: false, isPrimaryKey: false },
        ],
      },
      {
        id: mockId("tbl"),
        name: "events",
        schema: "analytics",
        recordCount: 12893402,
        columns: [
          { id: mockId("col"), name: "id", dataType: "bigint", nullable: false, isPrimaryKey: true },
          { id: mockId("col"), name: "event_type", dataType: "varchar(50)", nullable: false, isPrimaryKey: false },
          { id: mockId("col"), name: "user_id", dataType: "uuid", nullable: true, isPrimaryKey: false },
          { id: mockId("col"), name: "properties", dataType: "jsonb", nullable: true, isPrimaryKey: false },
          { id: mockId("col"), name: "timestamp", dataType: "timestamp", nullable: false, isPrimaryKey: false },
        ],
      },
      {
        id: mockId("tbl"),
        name: "sessions",
        schema: "analytics",
        recordCount: 2104532,
        columns: [
          { id: mockId("col"), name: "id", dataType: "uuid", nullable: false, isPrimaryKey: true },
          { id: mockId("col"), name: "user_id", dataType: "uuid", nullable: true, isPrimaryKey: false },
          { id: mockId("col"), name: "started_at", dataType: "timestamp", nullable: false, isPrimaryKey: false },
          { id: mockId("col"), name: "ended_at", dataType: "timestamp", nullable: true, isPrimaryKey: false },
          { id: mockId("col"), name: "device_type", dataType: "varchar(20)", nullable: true, isPrimaryKey: false },
          { id: mockId("col"), name: "ip_address", dataType: "inet", nullable: true, isPrimaryKey: false },
        ],
      },
    ],
  },
  {
    id: mockId("schema"),
    name: "billing",
    tables: [
      {
        id: mockId("tbl"),
        name: "invoices",
        schema: "billing",
        recordCount: 67234,
        columns: [
          { id: mockId("col"), name: "id", dataType: "bigint", nullable: false, isPrimaryKey: true },
          { id: mockId("col"), name: "customer_id", dataType: "uuid", nullable: false, isPrimaryKey: false },
          { id: mockId("col"), name: "amount", dataType: "decimal(12,2)", nullable: false, isPrimaryKey: false },
          { id: mockId("col"), name: "due_date", dataType: "date", nullable: false, isPrimaryKey: false },
          { id: mockId("col"), name: "paid_at", dataType: "timestamp", nullable: true, isPrimaryKey: false },
          { id: mockId("col"), name: "status", dataType: "varchar(20)", nullable: false, isPrimaryKey: false },
        ],
      },
      {
        id: mockId("tbl"),
        name: "subscriptions",
        schema: "billing",
        recordCount: 18920,
        columns: [
          { id: mockId("col"), name: "id", dataType: "bigint", nullable: false, isPrimaryKey: true },
          { id: mockId("col"), name: "customer_id", dataType: "uuid", nullable: false, isPrimaryKey: false },
          { id: mockId("col"), name: "plan_name", dataType: "varchar(50)", nullable: false, isPrimaryKey: false },
          { id: mockId("col"), name: "monthly_amount", dataType: "decimal(10,2)", nullable: false, isPrimaryKey: false },
          { id: mockId("col"), name: "started_at", dataType: "timestamp", nullable: false, isPrimaryKey: false },
          { id: mockId("col"), name: "cancelled_at", dataType: "timestamp", nullable: true, isPrimaryKey: false },
        ],
      },
    ],
  },
];

// ── Mock Data: Environment Configs ──────────────────────────────────────

export const environmentConfigs: EnvironmentConfig[] = [
  {
    id: mockId("env"),
    name: "Databricks Lakehouse",
    type: "databricks",
    icon: "hub",
    storageAreas: [
      {
        id: mockId("storage"),
        name: "Unity Catalog",
        schemas: [
          {
            id: mockId("tschema"),
            name: "bronze",
            tables: [
              {
                id: mockId("ttbl"),
                name: "raw_users",
                schema: "bronze",
                columns: [
                  { id: mockId("tcol"), name: "id", dataType: "STRING", nullable: false },
                  { id: mockId("tcol"), name: "email", dataType: "STRING", nullable: false },
                  { id: mockId("tcol"), name: "full_name", dataType: "STRING", nullable: true },
                  { id: mockId("tcol"), name: "ingested_at", dataType: "TIMESTAMP", nullable: false },
                ],
              },
              {
                id: mockId("ttbl"),
                name: "raw_orders",
                schema: "bronze",
                columns: [
                  { id: mockId("tcol"), name: "id", dataType: "BIGINT", nullable: false },
                  { id: mockId("tcol"), name: "user_id", dataType: "STRING", nullable: false },
                  { id: mockId("tcol"), name: "total_amount", dataType: "DECIMAL(10,2)", nullable: false },
                  { id: mockId("tcol"), name: "status", dataType: "STRING", nullable: true },
                  { id: mockId("tcol"), name: "ingested_at", dataType: "TIMESTAMP", nullable: false },
                ],
              },
            ],
          },
          {
            id: mockId("tschema"),
            name: "silver",
            tables: [
              {
                id: mockId("ttbl"),
                name: "cleaned_users",
                schema: "silver",
                columns: [
                  { id: mockId("tcol"), name: "user_id", dataType: "STRING", nullable: false },
                  { id: mockId("tcol"), name: "email", dataType: "STRING", nullable: false },
                  { id: mockId("tcol"), name: "name", dataType: "STRING", nullable: false },
                  { id: mockId("tcol"), name: "processed_at", dataType: "TIMESTAMP", nullable: false },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: mockId("env"),
    name: "Snowflake Data Warehouse",
    type: "snowflake",
    icon: "ac_unit",
    storageAreas: [
      {
        id: mockId("storage"),
        name: "ANALYTICS_DB",
        schemas: [
          {
            id: mockId("tschema"),
            name: "RAW",
            tables: [
              {
                id: mockId("ttbl"),
                name: "STG_USERS",
                schema: "RAW",
                columns: [
                  { id: mockId("tcol"), name: "USER_ID", dataType: "VARCHAR", nullable: false },
                  { id: mockId("tcol"), name: "EMAIL", dataType: "VARCHAR", nullable: false },
                  { id: mockId("tcol"), name: "FULL_NAME", dataType: "VARCHAR", nullable: true },
                  { id: mockId("tcol"), name: "LOADED_AT", dataType: "TIMESTAMP_NTZ", nullable: false },
                ],
              },
              {
                id: mockId("ttbl"),
                name: "STG_ORDERS",
                schema: "RAW",
                columns: [
                  { id: mockId("tcol"), name: "ORDER_ID", dataType: "NUMBER", nullable: false },
                  { id: mockId("tcol"), name: "USER_ID", dataType: "VARCHAR", nullable: false },
                  { id: mockId("tcol"), name: "AMOUNT", dataType: "NUMBER(10,2)", nullable: false },
                  { id: mockId("tcol"), name: "ORDER_STATUS", dataType: "VARCHAR", nullable: true },
                  { id: mockId("tcol"), name: "LOADED_AT", dataType: "TIMESTAMP_NTZ", nullable: false },
                ],
              },
            ],
          },
          {
            id: mockId("tschema"),
            name: "CURATED",
            tables: [
              {
                id: mockId("ttbl"),
                name: "DIM_CUSTOMERS",
                schema: "CURATED",
                columns: [
                  { id: mockId("tcol"), name: "CUSTOMER_KEY", dataType: "NUMBER", nullable: false },
                  { id: mockId("tcol"), name: "EMAIL", dataType: "VARCHAR", nullable: false },
                  { id: mockId("tcol"), name: "NAME", dataType: "VARCHAR", nullable: false },
                  { id: mockId("tcol"), name: "VALID_FROM", dataType: "TIMESTAMP_NTZ", nullable: false },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: mockId("env"),
    name: "DataAgentX Platform",
    type: "dataagentx",
    icon: "smart_toy",
    storageAreas: [
      {
        id: mockId("storage"),
        name: "Default Workspace",
        schemas: [
          {
            id: mockId("tschema"),
            name: "ingestion",
            tables: [
              {
                id: mockId("ttbl"),
                name: "incoming_users",
                schema: "ingestion",
                columns: [
                  { id: mockId("tcol"), name: "id", dataType: "string", nullable: false },
                  { id: mockId("tcol"), name: "email", dataType: "string", nullable: false },
                  { id: mockId("tcol"), name: "display_name", dataType: "string", nullable: true },
                  { id: mockId("tcol"), name: "source_system", dataType: "string", nullable: false },
                  { id: mockId("tcol"), name: "received_at", dataType: "datetime", nullable: false },
                ],
              },
              {
                id: mockId("ttbl"),
                name: "incoming_events",
                schema: "ingestion",
                columns: [
                  { id: mockId("tcol"), name: "event_id", dataType: "string", nullable: false },
                  { id: mockId("tcol"), name: "event_type", dataType: "string", nullable: false },
                  { id: mockId("tcol"), name: "payload", dataType: "json", nullable: true },
                  { id: mockId("tcol"), name: "received_at", dataType: "datetime", nullable: false },
                ],
              },
            ],
          },
          {
            id: mockId("tschema"),
            name: "processed",
            tables: [
              {
                id: mockId("ttbl"),
                name: "enriched_users",
                schema: "processed",
                columns: [
                  { id: mockId("tcol"), name: "user_id", dataType: "string", nullable: false },
                  { id: mockId("tcol"), name: "email", dataType: "string", nullable: false },
                  { id: mockId("tcol"), name: "name", dataType: "string", nullable: false },
                  { id: mockId("tcol"), name: "segment", dataType: "string", nullable: true },
                  { id: mockId("tcol"), name: "enriched_at", dataType: "datetime", nullable: false },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
];

// ── Mock Data: Connector Load Types ─────────────────────────────────────

export const connectorLoadTypes: ConnectorLoadTypes[] = [
  {
    connectorId: "postgresql",
    loadTypes: [
      {
        id: mockId("lt"),
        name: "Full Load",
        description: "Extract all records from the source table on each run. Best for small tables or initial loads.",
        icon: "download",
      },
      {
        id: mockId("lt"),
        name: "Incremental Load",
        description: "Extract only new or modified records since the last run using a timestamp or sequence column.",
        icon: "update",
      },
      {
        id: mockId("lt"),
        name: "CDC (Change Data Capture)",
        description: "Stream real-time changes from the database transaction log for near-zero latency.",
        icon: "stream",
      },
    ],
  },
  {
    connectorId: "snowflake",
    loadTypes: [
      {
        id: mockId("lt"),
        name: "Full Load",
        description: "Extract all records from the source table on each run. Best for small tables or initial loads.",
        icon: "download",
      },
      {
        id: mockId("lt"),
        name: "Incremental Load",
        description: "Extract only new or modified records since the last run using a watermark column.",
        icon: "update",
      },
      {
        id: mockId("lt"),
        name: "Time Travel Query",
        description: "Leverage Snowflake Time Travel to extract changes within a specified time window.",
        icon: "history",
      },
    ],
  },
  {
    connectorId: "databricks",
    loadTypes: [
      {
        id: mockId("lt"),
        name: "Full Load",
        description: "Read the entire Delta table on each execution. Suitable for smaller datasets.",
        icon: "download",
      },
      {
        id: mockId("lt"),
        name: "Delta Change Feed",
        description: "Use Delta Lake Change Data Feed to capture row-level inserts, updates, and deletes.",
        icon: "change_history",
      },
      {
        id: mockId("lt"),
        name: "Structured Streaming",
        description: "Continuously stream new data as it arrives using Spark Structured Streaming.",
        icon: "stream",
      },
    ],
  },
];
