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
