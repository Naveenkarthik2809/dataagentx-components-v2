import { mockId } from "./helpers";

// ── Connector Auth Configuration ────────────────────────────────────────

export type AuthFieldType = "text" | "password" | "select" | "toggle";

export interface AuthField {
  name: string;
  label: string;
  type: AuthFieldType;
  required: boolean;
  placeholder?: string;
  options?: Array<{ label: string; value: string } | string>;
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
  /** Snapshot of wizard state for edit/view mode */
  wizardSnapshot?: {
    connectorId: string;
    connectorName: string;
    connectorIcon: string;
    authMethod: string;
    authConfig: Record<string, unknown>;
    selectedTableIds: string[];
    environmentId: string;
    environmentName: string;
    targetSchema: string | null;
    targetTableIds: string[];
    mappingCount: number;
    loadTypeName: string;
  };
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
  {
    connectorId: "mysql",
    connectorName: "MySQL",
    authMethods: [
      {
        id: "mysql-user-pass",
        name: "Username & Password",
        description: "Authenticate using MySQL credentials",
        fields: [
          { name: "host", label: "Host", type: "text", required: true, placeholder: "localhost", validation: { minLength: 1 } },
          { name: "port", label: "Port", type: "text", required: true, placeholder: "3306", defaultValue: "3306", validation: { pattern: "^[0-9]{1,5}$" } },
          { name: "database", label: "Database", type: "text", required: true, placeholder: "my_database", validation: { minLength: 1 } },
          { name: "username", label: "Username", type: "text", required: true, placeholder: "root", validation: { minLength: 1 } },
          { name: "password", label: "Password", type: "password", required: true, placeholder: "Enter password" },
          { name: "ssl", label: "Use SSL", type: "toggle", required: false, defaultValue: false },
        ],
      },
    ],
  },
  {
    connectorId: "mongodb",
    connectorName: "MongoDB",
    authMethods: [
      {
        id: "mongo-uri",
        name: "Connection URI",
        description: "Authenticate using a MongoDB connection string",
        fields: [
          { name: "uri", label: "Connection URI", type: "password", required: true, placeholder: "mongodb+srv://user:pass@cluster.mongodb.net/db", validation: { minLength: 10 } },
          { name: "database", label: "Database", type: "text", required: true, placeholder: "my_database", validation: { minLength: 1 } },
          { name: "tls", label: "Use TLS", type: "toggle", required: false, defaultValue: true },
        ],
      },
      {
        id: "mongo-user-pass",
        name: "Username & Password",
        description: "Authenticate with host, username, and password",
        fields: [
          { name: "host", label: "Host", type: "text", required: true, placeholder: "cluster0.mongodb.net", validation: { minLength: 1 } },
          { name: "port", label: "Port", type: "text", required: true, placeholder: "27017", defaultValue: "27017", validation: { pattern: "^[0-9]{1,5}$" } },
          { name: "database", label: "Database", type: "text", required: true, placeholder: "my_database", validation: { minLength: 1 } },
          { name: "username", label: "Username", type: "text", required: true, placeholder: "admin", validation: { minLength: 1 } },
          { name: "password", label: "Password", type: "password", required: true, placeholder: "Enter password" },
          { name: "authSource", label: "Auth Source", type: "text", required: false, placeholder: "admin" },
          { name: "tls", label: "Use TLS", type: "toggle", required: false, defaultValue: true },
        ],
      },
    ],
  },
  {
    connectorId: "bigquery",
    connectorName: "BigQuery",
    authMethods: [
      {
        id: "bq-service-account",
        name: "Service Account Key",
        description: "Authenticate using a GCP service account JSON key",
        fields: [
          { name: "projectId", label: "Project ID", type: "text", required: true, placeholder: "my-gcp-project", validation: { minLength: 1 } },
          { name: "serviceAccountKey", label: "Service Account Key (JSON)", type: "password", required: true, placeholder: "Paste JSON key contents" },
          { name: "dataset", label: "Default Dataset", type: "text", required: false, placeholder: "my_dataset" },
          { name: "location", label: "Location", type: "select", required: true, options: [{ label: "US", value: "US" }, { label: "EU", value: "EU" }, { label: "asia-east1", value: "asia-east1" }] },
        ],
      },
    ],
  },
  {
    connectorId: "redshift",
    connectorName: "Redshift",
    authMethods: [
      {
        id: "rs-user-pass",
        name: "Username & Password",
        description: "Authenticate using Redshift cluster credentials",
        fields: [
          { name: "host", label: "Cluster Endpoint", type: "text", required: true, placeholder: "my-cluster.xxxxx.region.redshift.amazonaws.com", validation: { minLength: 5 } },
          { name: "port", label: "Port", type: "text", required: true, placeholder: "5439", defaultValue: "5439", validation: { pattern: "^[0-9]{1,5}$" } },
          { name: "database", label: "Database", type: "text", required: true, placeholder: "dev", validation: { minLength: 1 } },
          { name: "username", label: "Username", type: "text", required: true, placeholder: "awsuser", validation: { minLength: 1 } },
          { name: "password", label: "Password", type: "password", required: true, placeholder: "Enter password" },
          { name: "ssl", label: "Use SSL", type: "toggle", required: false, defaultValue: true },
        ],
      },
      {
        id: "rs-iam",
        name: "IAM Authentication",
        description: "Authenticate using AWS IAM credentials",
        fields: [
          { name: "host", label: "Cluster Endpoint", type: "text", required: true, placeholder: "my-cluster.xxxxx.region.redshift.amazonaws.com", validation: { minLength: 5 } },
          { name: "database", label: "Database", type: "text", required: true, placeholder: "dev", validation: { minLength: 1 } },
          { name: "accessKeyId", label: "AWS Access Key ID", type: "text", required: true, placeholder: "AKIA...", validation: { minLength: 16 } },
          { name: "secretAccessKey", label: "AWS Secret Access Key", type: "password", required: true, placeholder: "Enter secret key" },
          { name: "region", label: "Region", type: "select", required: true, options: [{ label: "us-east-1", value: "us-east-1" }, { label: "us-west-2", value: "us-west-2" }, { label: "eu-west-1", value: "eu-west-1" }] },
        ],
      },
    ],
  },
  {
    connectorId: "azure blob",
    connectorName: "Azure Blob",
    authMethods: [
      {
        id: "az-connection-string",
        name: "Connection String",
        description: "Authenticate using an Azure Storage connection string",
        fields: [
          { name: "connectionString", label: "Connection String", type: "password", required: true, placeholder: "DefaultEndpointsProtocol=https;AccountName=...", validation: { minLength: 20 } },
          { name: "container", label: "Container Name", type: "text", required: true, placeholder: "my-container", validation: { minLength: 1 } },
        ],
      },
      {
        id: "az-sas-token",
        name: "SAS Token",
        description: "Authenticate using a Shared Access Signature token",
        fields: [
          { name: "accountName", label: "Storage Account Name", type: "text", required: true, placeholder: "mystorageaccount", validation: { minLength: 3 } },
          { name: "sasToken", label: "SAS Token", type: "password", required: true, placeholder: "?sv=2021-06-08&ss=b..." },
          { name: "container", label: "Container Name", type: "text", required: true, placeholder: "my-container", validation: { minLength: 1 } },
        ],
      },
    ],
  },
  {
    connectorId: "gcs",
    connectorName: "GCS",
    authMethods: [
      {
        id: "gcs-service-account",
        name: "Service Account Key",
        description: "Authenticate using a GCP service account JSON key",
        fields: [
          { name: "projectId", label: "Project ID", type: "text", required: true, placeholder: "my-gcp-project", validation: { minLength: 1 } },
          { name: "serviceAccountKey", label: "Service Account Key (JSON)", type: "password", required: true, placeholder: "Paste JSON key contents" },
          { name: "bucket", label: "Bucket Name", type: "text", required: true, placeholder: "my-bucket", validation: { minLength: 1 } },
          { name: "prefix", label: "Path Prefix", type: "text", required: false, placeholder: "data/" },
        ],
      },
    ],
  },
  {
    connectorId: "kinesis",
    connectorName: "Kinesis",
    authMethods: [
      {
        id: "kinesis-iam",
        name: "IAM Credentials",
        description: "Authenticate using AWS IAM access keys",
        fields: [
          { name: "streamName", label: "Stream Name", type: "text", required: true, placeholder: "my-stream", validation: { minLength: 1 } },
          { name: "region", label: "AWS Region", type: "select", required: true, options: [{ label: "us-east-1", value: "us-east-1" }, { label: "us-west-2", value: "us-west-2" }, { label: "eu-west-1", value: "eu-west-1" }] },
          { name: "accessKeyId", label: "AWS Access Key ID", type: "text", required: true, placeholder: "AKIA...", validation: { minLength: 16 } },
          { name: "secretAccessKey", label: "AWS Secret Access Key", type: "password", required: true, placeholder: "Enter secret key" },
        ],
      },
    ],
  },
  {
    connectorId: "pulsar",
    connectorName: "Pulsar",
    authMethods: [
      {
        id: "pulsar-token",
        name: "Token Authentication",
        description: "Authenticate using a Pulsar JWT token",
        fields: [
          { name: "serviceUrl", label: "Service URL", type: "text", required: true, placeholder: "pulsar://localhost:6650", validation: { minLength: 5 } },
          { name: "token", label: "Auth Token", type: "password", required: true, placeholder: "Enter JWT token" },
          { name: "tenant", label: "Tenant", type: "text", required: true, placeholder: "public", validation: { minLength: 1 } },
          { name: "namespace", label: "Namespace", type: "text", required: true, placeholder: "default", validation: { minLength: 1 } },
          { name: "tlsEnabled", label: "Enable TLS", type: "toggle", required: false, defaultValue: true },
        ],
      },
    ],
  },
  {
    connectorId: "hubspot",
    connectorName: "HubSpot",
    authMethods: [
      {
        id: "hubspot-api-key",
        name: "API Key",
        description: "Authenticate using a HubSpot private app access token",
        fields: [
          { name: "accessToken", label: "Access Token", type: "password", required: true, placeholder: "pat-na1-...", validation: { minLength: 5 } },
          { name: "portalId", label: "Portal ID", type: "text", required: false, placeholder: "12345678" },
        ],
      },
      {
        id: "hubspot-oauth",
        name: "OAuth 2.0",
        description: "Authenticate using OAuth 2.0 client credentials",
        fields: [
          { name: "clientId", label: "Client ID", type: "text", required: true, placeholder: "Enter client ID", validation: { minLength: 1 } },
          { name: "clientSecret", label: "Client Secret", type: "password", required: true, placeholder: "Enter client secret" },
          { name: "refreshToken", label: "Refresh Token", type: "password", required: true, placeholder: "Enter refresh token" },
        ],
      },
    ],
  },
  {
    connectorId: "stripe",
    connectorName: "Stripe",
    authMethods: [
      {
        id: "stripe-api-key",
        name: "API Key",
        description: "Authenticate using a Stripe secret API key",
        fields: [
          { name: "apiKey", label: "Secret Key", type: "password", required: true, placeholder: "sk_live_...", validation: { minLength: 7 } },
          { name: "accountId", label: "Account ID (optional)", type: "text", required: false, placeholder: "acct_..." },
        ],
      },
    ],
  },
  {
    connectorId: "graphql",
    connectorName: "GraphQL",
    authMethods: [
      {
        id: "graphql-bearer",
        name: "Bearer Token",
        description: "Authenticate using a bearer token in the Authorization header",
        fields: [
          { name: "endpoint", label: "GraphQL Endpoint", type: "text", required: true, placeholder: "https://api.example.com/graphql", validation: { minLength: 10, pattern: "^https?://" } },
          { name: "token", label: "Bearer Token", type: "password", required: true, placeholder: "Enter token" },
          { name: "headers", label: "Custom Headers (JSON)", type: "text", required: false, placeholder: '{"X-Custom": "value"}' },
        ],
      },
      {
        id: "graphql-api-key",
        name: "API Key",
        description: "Authenticate using an API key header",
        fields: [
          { name: "endpoint", label: "GraphQL Endpoint", type: "text", required: true, placeholder: "https://api.example.com/graphql", validation: { minLength: 10, pattern: "^https?://" } },
          { name: "apiKeyHeader", label: "API Key Header Name", type: "text", required: true, placeholder: "x-api-key", defaultValue: "x-api-key", validation: { minLength: 1 } },
          { name: "apiKeyValue", label: "API Key Value", type: "password", required: true, placeholder: "Enter API key" },
        ],
      },
    ],
  },
  {
    connectorId: "amazon s3",
    connectorName: "Amazon S3",
    authMethods: [
      {
        id: "s3-iam",
        name: "IAM Credentials",
        description: "Authenticate using AWS IAM access keys",
        fields: [
          { name: "bucket", label: "Bucket Name", type: "text", required: true, placeholder: "my-data-bucket", validation: { minLength: 3 } },
          { name: "region", label: "AWS Region", type: "select", required: true, options: [{ label: "us-east-1", value: "us-east-1" }, { label: "us-west-2", value: "us-west-2" }, { label: "eu-west-1", value: "eu-west-1" }, { label: "ap-southeast-1", value: "ap-southeast-1" }] },
          { name: "accessKeyId", label: "Access Key ID", type: "text", required: true, placeholder: "AKIA...", validation: { minLength: 16 } },
          { name: "secretAccessKey", label: "Secret Access Key", type: "password", required: true, placeholder: "Enter secret key" },
          { name: "prefix", label: "Path Prefix", type: "text", required: false, placeholder: "data/raw/" },
        ],
      },
    ],
  },
  {
    connectorId: "salesforce",
    connectorName: "Salesforce",
    authMethods: [
      {
        id: "sf-oauth",
        name: "OAuth 2.0",
        description: "Authenticate using Salesforce Connected App credentials",
        fields: [
          { name: "instanceUrl", label: "Instance URL", type: "text", required: true, placeholder: "https://myorg.salesforce.com", validation: { minLength: 10, pattern: "^https://" } },
          { name: "clientId", label: "Consumer Key", type: "text", required: true, placeholder: "Enter consumer key", validation: { minLength: 1 } },
          { name: "clientSecret", label: "Consumer Secret", type: "password", required: true, placeholder: "Enter consumer secret" },
          { name: "username", label: "Username", type: "text", required: true, placeholder: "user@company.com", validation: { minLength: 1 } },
          { name: "password", label: "Password + Security Token", type: "password", required: true, placeholder: "Enter password and token" },
          { name: "sandbox", label: "Sandbox Environment", type: "toggle", required: false, defaultValue: false },
        ],
      },
    ],
  },
  {
    connectorId: "apache kafka",
    connectorName: "Apache Kafka",
    authMethods: [
      {
        id: "kafka-sasl",
        name: "SASL Authentication",
        description: "Authenticate using SASL/PLAIN or SASL/SCRAM",
        fields: [
          { name: "bootstrapServers", label: "Bootstrap Servers", type: "text", required: true, placeholder: "broker1:9092,broker2:9092", validation: { minLength: 5 } },
          { name: "securityProtocol", label: "Security Protocol", type: "select", required: true, options: [{ label: "SASL_SSL", value: "SASL_SSL" }, { label: "SASL_PLAINTEXT", value: "SASL_PLAINTEXT" }, { label: "SSL", value: "SSL" }] },
          { name: "saslMechanism", label: "SASL Mechanism", type: "select", required: true, options: [{ label: "PLAIN", value: "PLAIN" }, { label: "SCRAM-SHA-256", value: "SCRAM-SHA-256" }, { label: "SCRAM-SHA-512", value: "SCRAM-SHA-512" }] },
          { name: "username", label: "Username", type: "text", required: true, placeholder: "kafka-user", validation: { minLength: 1 } },
          { name: "password", label: "Password", type: "password", required: true, placeholder: "Enter password" },
        ],
      },
    ],
  },
  {
    connectorId: "rest api",
    connectorName: "REST API",
    authMethods: [
      {
        id: "rest-bearer",
        name: "Bearer Token",
        description: "Authenticate using a bearer token",
        fields: [
          { name: "baseUrl", label: "Base URL", type: "text", required: true, placeholder: "https://api.example.com/v1", validation: { minLength: 10, pattern: "^https?://" } },
          { name: "token", label: "Bearer Token", type: "password", required: true, placeholder: "Enter token" },
          { name: "headers", label: "Custom Headers (JSON)", type: "text", required: false, placeholder: '{"X-Custom": "value"}' },
        ],
      },
      {
        id: "rest-api-key",
        name: "API Key",
        description: "Authenticate using an API key in headers or query params",
        fields: [
          { name: "baseUrl", label: "Base URL", type: "text", required: true, placeholder: "https://api.example.com/v1", validation: { minLength: 10, pattern: "^https?://" } },
          { name: "apiKeyName", label: "API Key Header/Param Name", type: "text", required: true, placeholder: "x-api-key", validation: { minLength: 1 } },
          { name: "apiKeyValue", label: "API Key Value", type: "password", required: true, placeholder: "Enter API key" },
          { name: "keyLocation", label: "Key Location", type: "select", required: true, options: [{ label: "Header", value: "header" }, { label: "Query Parameter", value: "query" }] },
        ],
      },
    ],
  },
  {
    connectorId: "sftp",
    connectorName: "SFTP",
    authMethods: [
      {
        id: "sftp-password",
        name: "Username & Password",
        description: "Authenticate using SFTP credentials",
        fields: [
          { name: "host", label: "Host", type: "text", required: true, placeholder: "sftp.example.com", validation: { minLength: 1 } },
          { name: "port", label: "Port", type: "text", required: true, placeholder: "22", defaultValue: "22", validation: { pattern: "^[0-9]{1,5}$" } },
          { name: "username", label: "Username", type: "text", required: true, placeholder: "sftp-user", validation: { minLength: 1 } },
          { name: "password", label: "Password", type: "password", required: true, placeholder: "Enter password" },
          { name: "remotePath", label: "Remote Path", type: "text", required: false, placeholder: "/data/incoming/" },
        ],
      },
      {
        id: "sftp-key",
        name: "SSH Key",
        description: "Authenticate using an SSH private key",
        fields: [
          { name: "host", label: "Host", type: "text", required: true, placeholder: "sftp.example.com", validation: { minLength: 1 } },
          { name: "port", label: "Port", type: "text", required: true, placeholder: "22", defaultValue: "22", validation: { pattern: "^[0-9]{1,5}$" } },
          { name: "username", label: "Username", type: "text", required: true, placeholder: "sftp-user", validation: { minLength: 1 } },
          { name: "privateKey", label: "Private Key", type: "password", required: true, placeholder: "Paste SSH private key" },
          { name: "passphrase", label: "Key Passphrase", type: "password", required: false, placeholder: "Optional passphrase" },
          { name: "remotePath", label: "Remote Path", type: "text", required: false, placeholder: "/data/incoming/" },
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
  {
    connectorId: "mysql",
    loadTypes: [
      { id: mockId("lt"), name: "Full Load", description: "Extract all records from the source table on each run.", icon: "download" },
      { id: mockId("lt"), name: "Incremental Load", description: "Extract only new or modified records using a timestamp column.", icon: "update" },
      { id: mockId("lt"), name: "CDC (Binlog)", description: "Stream real-time changes from the MySQL binary log.", icon: "stream" },
    ],
  },
  {
    connectorId: "mongodb",
    loadTypes: [
      { id: mockId("lt"), name: "Full Load", description: "Export the entire collection on each run.", icon: "download" },
      { id: mockId("lt"), name: "Change Streams", description: "Stream real-time changes using MongoDB Change Streams.", icon: "stream" },
    ],
  },
  {
    connectorId: "bigquery",
    loadTypes: [
      { id: mockId("lt"), name: "Full Load", description: "Query and extract all rows from the source table.", icon: "download" },
      { id: mockId("lt"), name: "Incremental Load", description: "Extract rows modified since the last run using a partition column.", icon: "update" },
    ],
  },
  {
    connectorId: "redshift",
    loadTypes: [
      { id: mockId("lt"), name: "Full Load", description: "Unload all records from the source table.", icon: "download" },
      { id: mockId("lt"), name: "Incremental Load", description: "Extract only new or modified records using a watermark column.", icon: "update" },
    ],
  },
  {
    connectorId: "azure blob",
    loadTypes: [
      { id: mockId("lt"), name: "Full Sync", description: "Sync all files from the container on each run.", icon: "download" },
      { id: mockId("lt"), name: "New Files Only", description: "Only process files added since the last sync.", icon: "update" },
    ],
  },
  {
    connectorId: "gcs",
    loadTypes: [
      { id: mockId("lt"), name: "Full Sync", description: "Sync all objects from the bucket on each run.", icon: "download" },
      { id: mockId("lt"), name: "New Files Only", description: "Only process objects added since the last sync.", icon: "update" },
    ],
  },
  {
    connectorId: "kinesis",
    loadTypes: [
      { id: mockId("lt"), name: "Real-time Stream", description: "Continuously consume records from the Kinesis stream.", icon: "stream" },
      { id: mockId("lt"), name: "Batch Read", description: "Read records in batches at scheduled intervals.", icon: "download" },
    ],
  },
  {
    connectorId: "pulsar",
    loadTypes: [
      { id: mockId("lt"), name: "Real-time Subscription", description: "Subscribe and consume messages in real-time.", icon: "stream" },
      { id: mockId("lt"), name: "Batch Read", description: "Read messages in batches from a specific position.", icon: "download" },
    ],
  },
  {
    connectorId: "hubspot",
    loadTypes: [
      { id: mockId("lt"), name: "Full Sync", description: "Fetch all records from the HubSpot API.", icon: "download" },
      { id: mockId("lt"), name: "Incremental Sync", description: "Fetch only records modified since the last sync.", icon: "update" },
    ],
  },
  {
    connectorId: "stripe",
    loadTypes: [
      { id: mockId("lt"), name: "Full Sync", description: "Fetch all objects from the Stripe API.", icon: "download" },
      { id: mockId("lt"), name: "Incremental Sync", description: "Fetch only events and objects created since the last sync.", icon: "update" },
    ],
  },
  {
    connectorId: "graphql",
    loadTypes: [
      { id: mockId("lt"), name: "Full Query", description: "Execute the full query and extract all results.", icon: "download" },
      { id: mockId("lt"), name: "Cursor-based Pagination", description: "Paginate through results using cursor-based incremental fetching.", icon: "update" },
    ],
  },
  {
    connectorId: "amazon s3",
    loadTypes: [
      { id: mockId("lt"), name: "Full Sync", description: "Sync all objects from the bucket on each run.", icon: "download" },
      { id: mockId("lt"), name: "New Files Only", description: "Only process objects added since the last sync.", icon: "update" },
    ],
  },
  {
    connectorId: "salesforce",
    loadTypes: [
      { id: mockId("lt"), name: "Full Sync", description: "Fetch all records from Salesforce objects.", icon: "download" },
      { id: mockId("lt"), name: "Incremental Sync", description: "Fetch only records modified since the last sync using SystemModstamp.", icon: "update" },
    ],
  },
  {
    connectorId: "apache kafka",
    loadTypes: [
      { id: mockId("lt"), name: "Real-time Stream", description: "Continuously consume messages from Kafka topics.", icon: "stream" },
      { id: mockId("lt"), name: "Batch Consume", description: "Read messages in batches at scheduled intervals.", icon: "download" },
    ],
  },
  {
    connectorId: "rest api",
    loadTypes: [
      { id: mockId("lt"), name: "Full Fetch", description: "Fetch all data from the API endpoint.", icon: "download" },
      { id: mockId("lt"), name: "Paginated Fetch", description: "Fetch data using pagination parameters.", icon: "update" },
    ],
  },
  {
    connectorId: "sftp",
    loadTypes: [
      { id: mockId("lt"), name: "Full Sync", description: "Download all files from the remote directory.", icon: "download" },
      { id: mockId("lt"), name: "New Files Only", description: "Only download files added since the last sync.", icon: "update" },
    ],
  },
];
