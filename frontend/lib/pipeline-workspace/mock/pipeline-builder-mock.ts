/**
 * Pipeline Builder — Mock data for the pipeline list, connectors, and semantic models.
 */

import type {
  PipelineListItem,
  ConnectorDef,
  SemanticModelDef,
} from "../types";

// ── Mock Pipeline List ──────────────────────────────────────────────────────

export const mockPipelineList: PipelineListItem[] = [
  { id: "pl-1", name: "Customer ETL Pipeline", project: "Healthcare Analytics", type: "ETL", pipelineType: "orchestration", version: "2.4.1", environment: "PROD", status: "ACTIVE", lastUpdated: "2 hours ago", nodeCount: 7, connectionCount: 6 },
  { id: "pl-2", name: "Invoice Ingestion", project: "Finance Ops", type: "Ingestion", pipelineType: "orchestration", version: "1.1.0", environment: "DEV", status: "DRAFT", lastUpdated: "1 day ago", nodeCount: 3, connectionCount: 2 },
  { id: "pl-3", name: "Stock Sync", project: "Supply Chain", type: "ELT", pipelineType: "transformation", version: "3.0.2", environment: "STAGING", status: "ACTIVE", lastUpdated: "3 hours ago", nodeCount: 5, connectionCount: 4 },
  { id: "pl-4", name: "User Identity Transform", project: "Customer Data Platform", type: "Transformation", pipelineType: "transformation", version: "0.9.0", environment: "DEV", status: "DEPRECATED", lastUpdated: "5 days ago", nodeCount: 4, connectionCount: 3 },
  { id: "pl-5", name: "Claims Streaming", project: "Healthcare Analytics", type: "Streaming", pipelineType: "orchestration", version: "1.2.0", environment: "PROD", status: "ACTIVE", lastUpdated: "30 minutes ago", nodeCount: 6, connectionCount: 5 },
];

// ── Mock Connectors ─────────────────────────────────────────────────────────

export const mockConnectors: ConnectorDef[] = [
  // Table connectors
  { id: "mysql", name: "MySQL", icon: "storage", category: "table" },
  { id: "postgres", name: "PostgreSQL", icon: "database", category: "table" },
  { id: "mssql", name: "Microsoft SQL Server", icon: "storage", category: "table" },
  { id: "oracle", name: "Oracle Database", icon: "dns", category: "table" },
  { id: "mongodb", name: "MongoDB", icon: "leaf", category: "table" },
  { id: "snowflake-table", name: "Snowflake", icon: "ac_unit", category: "table" },
  { id: "bigquery", name: "Google BigQuery", icon: "cloud_circle", category: "table" },
  { id: "redshift", name: "Amazon Redshift", icon: "rocket_launch", category: "table" },
  { id: "synapse", name: "Azure Synapse Analytics", icon: "neurology", category: "table" },
  // File / Storage connectors
  { id: "s3", name: "Amazon S3", icon: "inventory_2", category: "file" },
  { id: "gcs", name: "Google Cloud Storage", icon: "cloud_circle", category: "file" },
  { id: "azure-blob", name: "Azure Blob Storage", icon: "cloud_upload", category: "file" },
  { id: "sftp", name: "SFTP", icon: "swap_vert", category: "file" },
  { id: "google-sheets", name: "Google Sheets", icon: "grid_on", category: "file" },
  { id: "excel", name: "Microsoft Excel", icon: "table_chart", category: "file" },
  // Streaming connectors
  { id: "kafka", name: "Apache Kafka", icon: "stream", category: "file" },
  { id: "kinesis", name: "Amazon Kinesis", icon: "dynamic_feed", category: "file" },
  // SaaS / API connectors
  { id: "salesforce", name: "Salesforce", icon: "cloud", category: "table" },
  { id: "google-analytics", name: "Google Analytics", icon: "analytics", category: "table" },
  { id: "hubspot", name: "HubSpot", icon: "hub", category: "table" },
  { id: "stripe", name: "Stripe", icon: "payments", category: "table" },
  { id: "quickbooks", name: "QuickBooks", icon: "receipt_long", category: "table" },
  { id: "rest-api", name: "REST API", icon: "api", category: "table" },
  // Semantic model connectors
  { id: "sm-core-patient", name: "Core Patient Schema", icon: "schema", category: "semantic-model" },
  { id: "sm-global-invoice", name: "Global Invoice", icon: "schema", category: "semantic-model" },
  { id: "sm-inventory-ledger", name: "Inventory Ledger", icon: "schema", category: "semantic-model" },
  { id: "sm-customer-dimension", name: "Customer Dimension", icon: "schema", category: "semantic-model" },
  { id: "sm-sales-fact", name: "Sales Fact", icon: "schema", category: "semantic-model" },
];

// ── Mock Semantic Models ────────────────────────────────────────────────────

export const mockSemanticModels: SemanticModelDef[] = [
  { id: "sm-1", name: "Core Patient Schema", version: "V2.4.1", status: "ACTIVE", entityCount: 42 },
  { id: "sm-2", name: "Global Invoice", version: "V1.1.0", status: "DRAFT", entityCount: 18 },
  { id: "sm-3", name: "Inventory Ledger", version: "V3.0.2", status: "ACTIVE", entityCount: 31 },
  { id: "sm-4", name: "Customer Dimension", version: "V2.0.0", status: "ACTIVE", entityCount: 12 },
  { id: "sm-5", name: "Sales Fact", version: "V1.5.0", status: "ACTIVE", entityCount: 24 },
];
