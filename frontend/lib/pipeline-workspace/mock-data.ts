/**
 * Pipeline Workspace — Mock data for the visual ETL builder.
 */

import type {
  CanvasNode,
  CanvasConnection,
  DatabaseSchema,
  ColumnDef,
  PipelineDraft,
  PipelineExecution,
  ExecutionTask,
  ColumnMapping,
  PipelineListItem,
  ConnectorDef,
  SemanticModelDef,
} from "./types";

// ── Mock Columns ────────────────────────────────────────────────────────────

const userColumns: ColumnDef[] = [
  { name: "id", type: "INTEGER", nullable: false, isPii: false },
  { name: "email", type: "VARCHAR(255)", nullable: false, isPii: true },
  { name: "full_name", type: "VARCHAR(128)", nullable: false, isPii: true },
  { name: "phone", type: "VARCHAR(20)", nullable: true, isPii: true },
  { name: "created_at", type: "TIMESTAMP", nullable: false, isPii: false },
  { name: "status", type: "VARCHAR(20)", nullable: false, isPii: false },
  { name: "country_code", type: "VARCHAR(3)", nullable: true, isPii: false },
];

const orderColumns: ColumnDef[] = [
  { name: "order_id", type: "INTEGER", nullable: false, isPii: false },
  { name: "user_id", type: "INTEGER", nullable: false, isPii: false },
  { name: "amount", type: "DECIMAL(10,2)", nullable: false, isPii: false },
  { name: "currency", type: "VARCHAR(3)", nullable: false, isPii: false },
  { name: "status", type: "VARCHAR(20)", nullable: false, isPii: false },
  { name: "ordered_at", type: "TIMESTAMP", nullable: false, isPii: false },
  { name: "shipping_address", type: "TEXT", nullable: true, isPii: true },
];

const productColumns: ColumnDef[] = [
  { name: "product_id", type: "INTEGER", nullable: false, isPii: false },
  { name: "name", type: "VARCHAR(255)", nullable: false, isPii: false },
  { name: "category", type: "VARCHAR(64)", nullable: false, isPii: false },
  { name: "price", type: "DECIMAL(10,2)", nullable: false, isPii: false },
  { name: "stock_qty", type: "INTEGER", nullable: false, isPii: false },
  { name: "created_at", type: "TIMESTAMP", nullable: false, isPii: false },
];

// ── Mock Database Explorer ──────────────────────────────────────────────────

export const mockDatabases: DatabaseSchema[] = [
  {
    name: "production_db",
    schemas: [
      {
        name: "public",
        tables: [
          { name: "users", rowCount: 145_230, columns: userColumns },
          { name: "orders", rowCount: 892_410, columns: orderColumns },
          { name: "products", rowCount: 12_840, columns: productColumns },
        ],
      },
      {
        name: "analytics",
        tables: [
          {
            name: "sessions",
            rowCount: 2_340_100,
            columns: [
              { name: "session_id", type: "UUID", nullable: false, isPii: false },
              { name: "user_id", type: "INTEGER", nullable: true, isPii: false },
              { name: "started_at", type: "TIMESTAMP", nullable: false, isPii: false },
              { name: "duration_sec", type: "INTEGER", nullable: true, isPii: false },
              { name: "page_views", type: "INTEGER", nullable: false, isPii: false },
            ],
          },
          {
            name: "events",
            rowCount: 8_120_500,
            columns: [
              { name: "event_id", type: "UUID", nullable: false, isPii: false },
              { name: "event_type", type: "VARCHAR(64)", nullable: false, isPii: false },
              { name: "user_id", type: "INTEGER", nullable: true, isPii: false },
              { name: "payload", type: "JSONB", nullable: true, isPii: false },
              { name: "created_at", type: "TIMESTAMP", nullable: false, isPii: false },
            ],
          },
        ],
      },
    ],
  },
  {
    name: "warehouse_db",
    schemas: [
      {
        name: "raw",
        tables: [
          { name: "raw_users", rowCount: 145_230, columns: userColumns },
          { name: "raw_orders", rowCount: 892_410, columns: orderColumns },
        ],
      },
      {
        name: "staging",
        tables: [
          {
            name: "stg_customers",
            rowCount: 142_100,
            columns: [
              { name: "customer_id", type: "INTEGER", nullable: false, isPii: false },
              { name: "email_hash", type: "VARCHAR(64)", nullable: false, isPii: false },
              { name: "name", type: "VARCHAR(128)", nullable: false, isPii: false },
              { name: "segment", type: "VARCHAR(32)", nullable: true, isPii: false },
              { name: "loaded_at", type: "TIMESTAMP", nullable: false, isPii: false },
            ],
          },
        ],
      },
    ],
  },
];

// ── Default Canvas Nodes ────────────────────────────────────────────────────

export const defaultNodes: CanvasNode[] = [
  {
    id: "node-src-users",
    type: "source-table",
    label: "users",
    position: { x: 80, y: 120 },
    width: 180,
    height: 56,
    selected: false,
    config: {
      database: "production_db",
      schema: "public",
      table: "users",
      columns: userColumns,
    },
  },
  {
    id: "node-src-orders",
    type: "source-table",
    label: "orders",
    position: { x: 80, y: 260 },
    width: 180,
    height: 56,
    selected: false,
    config: {
      database: "production_db",
      schema: "public",
      table: "orders",
      columns: orderColumns,
    },
  },
  {
    id: "node-dedup",
    type: "transform",
    label: "Deduplicate Users",
    position: { x: 360, y: 120 },
    width: 200,
    height: 56,
    selected: false,
    config: {
      transformType: "deduplication",
      transformConfig: { column: "email", keepStrategy: "last", orderBy: "created_at" },
    },
  },
  {
    id: "node-null",
    type: "transform",
    label: "Handle Nulls",
    position: { x: 360, y: 260 },
    width: 200,
    height: 56,
    selected: false,
    config: {
      transformType: "null-handling",
      transformConfig: { column: "shipping_address", strategy: "static", staticValue: "N/A" },
    },
  },
  {
    id: "node-join",
    type: "transform",
    label: "Join Users & Orders",
    position: { x: 660, y: 180 },
    width: 210,
    height: 56,
    selected: false,
    config: {
      transformType: "join",
      transformConfig: { joinType: "inner", leftKey: "id", rightKey: "user_id" },
    },
  },
  {
    id: "node-pii",
    type: "transform",
    label: "Mask PII",
    position: { x: 960, y: 180 },
    width: 180,
    height: 56,
    selected: false,
    config: {
      transformType: "pii-masking",
      transformConfig: { column: "email", strategy: "hash" },
    },
  },
  {
    id: "node-dest",
    type: "model",
    label: "dim_customers",
    position: { x: 1240, y: 180 },
    width: 190,
    height: 56,
    selected: false,
    config: {
      materialization: "table",
      targetSchema: "marts",
      nodeMode: "input-only",
      mappedColumns: 0,
      description: "Customer dimension table with masked PII",
      tags: ["production", "pii-compliant"],
    },
  },
];

export const defaultConnections: CanvasConnection[] = [
  { id: "conn-1", sourceNodeId: "node-src-users", targetNodeId: "node-dedup", sourceHandle: "right", targetHandle: "left" },
  { id: "conn-2", sourceNodeId: "node-src-orders", targetNodeId: "node-null", sourceHandle: "right", targetHandle: "left" },
  { id: "conn-3", sourceNodeId: "node-dedup", targetNodeId: "node-join", sourceHandle: "right", targetHandle: "left" },
  { id: "conn-4", sourceNodeId: "node-null", targetNodeId: "node-join", sourceHandle: "right", targetHandle: "left" },
  { id: "conn-5", sourceNodeId: "node-join", targetNodeId: "node-pii", sourceHandle: "right", targetHandle: "left" },
  { id: "conn-6", sourceNodeId: "node-pii", targetNodeId: "node-dest", sourceHandle: "right", targetHandle: "left" },
];

// ── Mock Column Mappings ────────────────────────────────────────────────────

export const mockColumnMappings: ColumnMapping[] = [
  { sourceColumn: "id", sourceType: "INTEGER", destinationColumn: "", destinationType: "", mapped: false },
  { sourceColumn: "full_name", sourceType: "VARCHAR(128)", destinationColumn: "", destinationType: "", mapped: false },
  { sourceColumn: "email", sourceType: "VARCHAR(255)", destinationColumn: "", destinationType: "", mapped: false },
  { sourceColumn: "country_code", sourceType: "VARCHAR(3)", destinationColumn: "", destinationType: "", mapped: false },
  { sourceColumn: "status", sourceType: "VARCHAR(20)", destinationColumn: "", destinationType: "", mapped: false },
  { sourceColumn: "created_at", sourceType: "TIMESTAMP", destinationColumn: "", destinationType: "", mapped: false },
  { sourceColumn: "phone", sourceType: "VARCHAR(20)", destinationColumn: "", destinationType: "", mapped: false },
];

// ── Mock Drafts ─────────────────────────────────────────────────────────────

export const mockDrafts: PipelineDraft[] = [
  {
    id: "draft-001",
    name: "Customer ETL Pipeline",
    nodes: defaultNodes,
    connections: defaultConnections,
    savedAt: "2025-01-15T10:30:00Z",
    nodeCount: 7,
    connectionCount: 6,
    status: "draft",
  },
  {
    id: "draft-002",
    name: "Order Analytics Pipeline",
    nodes: [],
    connections: [],
    savedAt: "2025-01-14T16:45:00Z",
    nodeCount: 5,
    connectionCount: 4,
    status: "published",
  },
];

// ── Mock Execution ──────────────────────────────────────────────────────────

export function createMockExecution(mode: "run" | "dry-run"): PipelineExecution {
  const tasks: ExecutionTask[] = [
    { id: "task-extract", name: "Extract", status: "pending" },
    { id: "task-transform", name: "Transform", status: "pending" },
    { id: "task-load", name: "Load", status: "pending" },
    { id: "task-pii", name: "PII Masking", status: "pending" },
    { id: "task-validate", name: "Validate", status: "pending" },
  ];
  return {
    id: `exec-${Date.now()}`,
    phase: "initialization",
    mode,
    tasks,
    startedAt: new Date().toISOString(),
  };
}

// ── Generated Code Samples ──────────────────────────────────────────────────

export const mockGeneratedSQL = `-- Auto-generated pipeline: Customer ETL Pipeline
-- Template: SQL | Target: marts.dim_customers

WITH source_users AS (
    SELECT
        id,
        email,
        full_name,
        phone,
        created_at,
        status,
        country_code
    FROM production_db.public.users
),

source_orders AS (
    SELECT
        order_id,
        user_id,
        amount,
        currency,
        status,
        ordered_at,
        COALESCE(shipping_address, 'N/A') AS shipping_address
    FROM production_db.public.orders
),

deduplicated_users AS (
    SELECT *
    FROM (
        SELECT *,
            ROW_NUMBER() OVER (
                PARTITION BY email
                ORDER BY created_at DESC
            ) AS _row_num
        FROM source_users
    ) t
    WHERE _row_num = 1
),

joined_data AS (
    SELECT
        u.id AS customer_id,
        u.full_name AS name,
        MD5(u.email) AS email_hash,
        u.country_code AS country,
        u.status,
        u.created_at AS registered_at,
        COUNT(o.order_id) AS total_orders,
        SUM(o.amount) AS total_spent
    FROM deduplicated_users u
    INNER JOIN source_orders o ON u.id = o.user_id
    GROUP BY u.id, u.full_name, u.email, u.country_code, u.status, u.created_at
)

SELECT * FROM joined_data;`;

// ── Mock Pipeline List ──────────────────────────────────────────────────────

export const mockPipelineList: PipelineListItem[] = [
  { id: "pl-1", name: "Customer ETL Pipeline", project: "Healthcare Analytics", type: "ETL", version: "2.4.1", environment: "PROD", status: "ACTIVE", lastUpdated: "2 hours ago", nodeCount: 7, connectionCount: 6 },
  { id: "pl-2", name: "Invoice Ingestion", project: "Finance Ops", type: "Ingestion", version: "1.1.0", environment: "DEV", status: "DRAFT", lastUpdated: "1 day ago", nodeCount: 3, connectionCount: 2 },
  { id: "pl-3", name: "Stock Sync", project: "Supply Chain", type: "ELT", version: "3.0.2", environment: "STAGING", status: "ACTIVE", lastUpdated: "3 hours ago", nodeCount: 5, connectionCount: 4 },
  { id: "pl-4", name: "User Identity Transform", project: "Customer Data Platform", type: "Transformation", version: "0.9.0", environment: "DEV", status: "DEPRECATED", lastUpdated: "5 days ago", nodeCount: 4, connectionCount: 3 },
  { id: "pl-5", name: "Claims Streaming", project: "Healthcare Analytics", type: "Streaming", version: "1.2.0", environment: "PROD", status: "ACTIVE", lastUpdated: "30 minutes ago", nodeCount: 6, connectionCount: 5 },
];

// ── Mock Connectors ─────────────────────────────────────────────────────────

export const mockConnectors: ConnectorDef[] = [
  // Table connectors
  { id: "bigquery", name: "Bigquery", icon: "database", category: "table" },
  { id: "databricks-table", name: "Databricks", icon: "database", category: "table" },
  { id: "hana", name: "Hana", icon: "database", category: "table" },
  { id: "mongodb", name: "Mongodb", icon: "database", category: "table" },
  { id: "mssql", name: "Mssql", icon: "database", category: "table" },
  { id: "oracle", name: "Oracle", icon: "database", category: "table" },
  { id: "postgres", name: "Postgres", icon: "database", category: "table" },
  { id: "redshift", name: "Redshift", icon: "database", category: "table" },
  { id: "salesforce", name: "Salesforce", icon: "database", category: "table" },
  { id: "snowflake-table", name: "Snowflake", icon: "database", category: "table" },
  { id: "synapse", name: "Synapse", icon: "database", category: "table" },
  // File connectors
  { id: "adls", name: "Adls", icon: "folder", category: "file" },
  { id: "databricks-file", name: "Databricks", icon: "folder", category: "file" },
  { id: "gcs", name: "Gcs", icon: "folder", category: "file" },
  { id: "onedrive", name: "Onedrive", icon: "folder", category: "file" },
  { id: "s3", name: "S3", icon: "folder", category: "file" },
  { id: "sftp", name: "Sftp", icon: "folder", category: "file" },
  { id: "sharepoint", name: "Sharepoint", icon: "folder", category: "file" },
  { id: "smartsheet", name: "Smartsheet", icon: "folder", category: "file" },
  { id: "snowflake-file", name: "Snowflake", icon: "folder", category: "file" },
  // Semantic model connectors
  { id: "sm-core-patient", name: "Core Patient Schema", icon: "view_in_ar", category: "semantic-model" },
  { id: "sm-global-invoice", name: "Global Invoice", icon: "view_in_ar", category: "semantic-model" },
  { id: "sm-inventory-ledger", name: "Inventory Ledger", icon: "view_in_ar", category: "semantic-model" },
  { id: "sm-customer-dimension", name: "Customer Dimension", icon: "view_in_ar", category: "semantic-model" },
  { id: "sm-sales-fact", name: "Sales Fact", icon: "view_in_ar", category: "semantic-model" },
];

// ── Mock Semantic Models ────────────────────────────────────────────────────

export const mockSemanticModels: SemanticModelDef[] = [
  { id: "sm-1", name: "Core Patient Schema", version: "V2.4.1", status: "ACTIVE", entityCount: 42 },
  { id: "sm-2", name: "Global Invoice", version: "V1.1.0", status: "DRAFT", entityCount: 18 },
  { id: "sm-3", name: "Inventory Ledger", version: "V3.0.2", status: "ACTIVE", entityCount: 31 },
  { id: "sm-4", name: "Customer Dimension", version: "V2.0.0", status: "ACTIVE", entityCount: 12 },
  { id: "sm-5", name: "Sales Fact", version: "V1.5.0", status: "ACTIVE", entityCount: 24 },
];
