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

const defs: Pick<Connector, "name" | "icon" | "category">[] = [
  { name: "PostgreSQL", icon: "database", category: "database" },
  { name: "MySQL", icon: "database", category: "database" },
  { name: "MongoDB", icon: "database", category: "database" },
  { name: "Redis", icon: "database", category: "database" },
  { name: "Snowflake", icon: "ac_unit", category: "warehouse" },
  { name: "BigQuery", icon: "cloud", category: "warehouse" },
  { name: "Redshift", icon: "cloud", category: "warehouse" },
  { name: "Databricks", icon: "hub", category: "warehouse" },
  { name: "Amazon S3", icon: "folder", category: "file" },
  { name: "Azure Blob", icon: "folder", category: "file" },
  { name: "GCS", icon: "folder", category: "file" },
  { name: "SFTP", icon: "folder", category: "file" },
  { name: "Kafka", icon: "stream", category: "streaming" },
  { name: "Kinesis", icon: "stream", category: "streaming" },
  { name: "Pulsar", icon: "stream", category: "streaming" },
  { name: "RabbitMQ", icon: "stream", category: "streaming" },
  { name: "Salesforce", icon: "business", category: "saas" },
  { name: "HubSpot", icon: "business", category: "saas" },
  { name: "Stripe", icon: "payments", category: "saas" },
  { name: "Zendesk", icon: "support", category: "saas" },
  { name: "REST API", icon: "api", category: "api" },
  { name: "GraphQL", icon: "api", category: "api" },
];

const installStatuses: Connector["status"][] = ["available", "installed", "installed", "deprecated"];

export const connectors: Connector[] = defs.map((d, i) => ({
  id: mockId("con"),
  ...d,
  version: `${Math.floor(i / 5) + 1}.${i % 10}.0`,
  status: installStatuses[i % installStatuses.length],
  description: `Connect to ${d.name} for data ingestion and synchronization.`,
}));
