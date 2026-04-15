import { mockId, daysAgo } from "./helpers";

export interface Destination {
  id: string;
  name: string;
  type: string;
  status: "active" | "inactive" | "error";
  lastWriteAt: string;
  createdAt: string;
  recordsWritten: number;
  owner: string;
}

const types = ["Snowflake", "BigQuery", "Redshift", "S3", "Azure Blob", "GCS", "PostgreSQL", "Databricks", "Elasticsearch", "ClickHouse"];
const statuses: Destination["status"][] = ["active", "active", "active", "inactive", "error"];

export const destinations: Destination[] = Array.from({ length: 22 }, (_, i) => ({
  id: mockId("dst"),
  name: `${types[i % types.length]}_${["Warehouse", "Lake", "Archive", "Staging", "Prod"][i % 5]}`,
  type: types[i % types.length],
  status: statuses[i % statuses.length],
  lastWriteAt: daysAgo(i % 5),
  createdAt: daysAgo(60 + i * 2),
  recordsWritten: 50000 + i * 12345,
  owner: ["alice@dataagentx.io", "bob@dataagentx.io", "carol@dataagentx.io"][i % 3],
}));
