import { mockId } from "./helpers";

export interface Connector {
  id: string;
  name: string;
  icon: string;
  category: "database" | "warehouse" | "file" | "streaming" | "saas" | "api";
  version: string;
  status: "available" | "installed" | "deprecated";
  description: string;
}

interface ConnectorDef {
  name: string;
  icon: string;
  category: Connector["category"];
  status: Connector["status"];
  description: string;
}

const defs: ConnectorDef[] = [
  { name: "MySQL", icon: "mysql", category: "database", status: "installed", description: "Open-source relational database for web applications and analytics." },
  { name: "PostgreSQL", icon: "postgresql", category: "database", status: "installed", description: "Advanced open-source relational database with extensibility." },
  { name: "Microsoft SQL Server", icon: "mssql", category: "database", status: "available", description: "Enterprise relational database by Microsoft." },
  { name: "Oracle Database", icon: "oracle", category: "database", status: "available", description: "Multi-model database management system by Oracle." },
  { name: "MongoDB", icon: "mongodb", category: "database", status: "installed", description: "Document-oriented NoSQL database for modern applications." },
  { name: "Snowflake", icon: "snowflake", category: "warehouse", status: "installed", description: "Cloud-native data warehouse with elastic scaling." },
  { name: "Google BigQuery", icon: "bigquery", category: "warehouse", status: "installed", description: "Serverless, multi-cloud data warehouse by Google." },
  { name: "Amazon Redshift", icon: "redshift", category: "warehouse", status: "installed", description: "Fully managed petabyte-scale data warehouse on AWS." },
  { name: "Azure Synapse Analytics", icon: "synapse", category: "warehouse", status: "available", description: "Limitless analytics service by Microsoft Azure." },
  { name: "Amazon S3", icon: "s3", category: "file", status: "installed", description: "Scalable object storage for data lakes and backups." },
  { name: "Google Cloud Storage", icon: "gcs", category: "file", status: "available", description: "Unified object storage by Google Cloud Platform." },
  { name: "Azure Blob Storage", icon: "azure-blob", category: "file", status: "installed", description: "Massively scalable object storage for unstructured data." },
  { name: "Apache Kafka", icon: "kafka", category: "streaming", status: "installed", description: "Distributed event streaming platform for real-time pipelines." },
  { name: "Amazon Kinesis", icon: "kinesis", category: "streaming", status: "available", description: "Real-time data streaming service on AWS." },
  { name: "Salesforce", icon: "salesforce", category: "saas", status: "installed", description: "CRM platform for sales, service, and marketing data." },
  { name: "Google Analytics", icon: "google-analytics", category: "saas", status: "available", description: "Web analytics service for tracking website traffic." },
  { name: "HubSpot", icon: "hubspot", category: "saas", status: "installed", description: "Inbound marketing, sales, and CRM platform." },
  { name: "Stripe", icon: "stripe", category: "saas", status: "installed", description: "Payment processing platform for internet businesses." },
  { name: "Google Sheets", icon: "google-sheets", category: "file", status: "available", description: "Cloud-based spreadsheet for collaborative data entry." },
  { name: "Microsoft Excel", icon: "excel", category: "file", status: "available", description: "Spreadsheet application for data analysis and reporting." },
  { name: "REST API", icon: "rest-api", category: "api", status: "installed", description: "Generic REST API connector for custom endpoints." },
  { name: "QuickBooks", icon: "quickbooks", category: "saas", status: "available", description: "Accounting software for small and medium businesses." },
  { name: "SFTP", icon: "sftp", category: "file", status: "installed", description: "Secure file transfer protocol for encrypted data exchange." },
];

export const connectors: Connector[] = defs.map((d, i) => ({
  id: mockId("con"),
  name: d.name,
  icon: d.icon,
  category: d.category,
  version: `${Math.floor(i / 5) + 1}.${i % 10}.0`,
  status: d.status,
  description: d.description,
}));
