import { mockId, daysAgo } from "./helpers";

export interface Source {
  id: string;
  name: string;
  /** Backend field name for connector type */
  type?: string;
  /** Legacy frontend field — use `type` for real API data */
  connectorType?: string;
  status: "healthy" | "syncing" | "failed" | "paused";
  lastSyncAt: string;
  createdAt: string;
  recordCount: number;
  transferRate: string;
  owner: string;
  /** Tables/objects belonging to this data source (from backend) */
  objects?: Array<{ name?: string; schema_name?: string; type?: string }>;
}

const connectors = ["PostgreSQL", "MySQL", "Snowflake", "Google BigQuery", "Amazon S3", "Apache Kafka", "MongoDB", "Amazon Redshift", "Salesforce", "HubSpot"];
const statuses: Source["status"][] = ["healthy", "healthy", "healthy", "syncing", "failed", "paused"];
const owners = ["alice@dataagentx.io", "bob@dataagentx.io", "carol@dataagentx.io", "dave@dataagentx.io"];

export const sources: Source[] = Array.from({ length: 24 }, (_, i) => ({
  id: mockId("src"),
  name: `${connectors[i % connectors.length]}_${["Main", "Analytics", "Staging", "Prod", "Dev", "Backup"][i % 6]}`,
  connectorType: connectors[i % connectors.length],
  status: statuses[i % statuses.length],
  lastSyncAt: daysAgo(i % 7),
  createdAt: daysAgo(30 + i * 3),
  recordCount: 10000 + i * 5432,
  transferRate: `${(1.2 + i * 0.3).toFixed(1)} MB/s`,
  owner: owners[i % owners.length],
}));
