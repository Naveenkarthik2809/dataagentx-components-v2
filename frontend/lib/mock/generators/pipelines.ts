import { mockId, daysAgo } from "./helpers";

export interface Pipeline {
  id: string;
  name: string;
  description: string;
  status: "active" | "paused" | "failed" | "draft";
  schedule: string;
  lastRunAt: string;
  createdAt: string;
  owner: string;
  successRate: number;
  avgDuration: string;
}

export interface PipelineRun {
  id: string;
  pipelineId: string;
  pipelineName: string;
  status: "success" | "failed" | "running" | "cancelled";
  startedAt: string;
  duration: string;
  recordsProcessed: number;
  triggeredBy: string;
}

export interface PipelineNode {
  id: string;
  type: "source" | "transform" | "destination" | "filter" | "join";
  label: string;
  x: number;
  y: number;
}

export interface PipelineEdge {
  id: string;
  source: string;
  target: string;
}

const pipelineNames = [
  "ETL_Users_Snowflake", "Sync_Orders_BigQuery", "Stream_Events_Kafka",
  "Transform_Products", "Load_Transactions", "Aggregate_Sessions",
  "Enrich_Leads", "Dedupe_Contacts", "Archive_Invoices",
  "Replicate_Payments", "Merge_Subscriptions", "Filter_Campaigns",
  "Normalize_Tickets", "Index_Articles", "Classify_Categories",
  "Tag_Comments", "Score_Reviews", "Track_Shipments",
  "Reconcile_Inventory", "Validate_Warehouses", "Import_Suppliers",
  "Export_Analytics",
];
const schedules = ["0 */6 * * *", "0 0 * * *", "*/30 * * * *", "0 2 * * 1", "manual"];
const pStatuses: Pipeline["status"][] = ["active", "active", "active", "paused", "failed", "draft"];

export const pipelines: Pipeline[] = pipelineNames.map((name, i) => ({
  id: mockId("pip"),
  name,
  description: `Pipeline for ${name.replace(/_/g, " ").toLowerCase()}`,
  status: pStatuses[i % pStatuses.length],
  schedule: schedules[i % schedules.length],
  lastRunAt: daysAgo(i % 5),
  createdAt: daysAgo(90 + i * 3),
  owner: ["alice@dataagentx.io", "bob@dataagentx.io", "carol@dataagentx.io"][i % 3],
  successRate: 85 + (i % 15),
  avgDuration: `${1 + (i % 10)}m ${(i * 7) % 60}s`,
}));

const runStatuses: PipelineRun["status"][] = ["success", "success", "success", "failed", "running", "cancelled"];

export const pipelineRuns: PipelineRun[] = Array.from({ length: 24 }, (_, i) => ({
  id: mockId("run"),
  pipelineId: pipelines[i % pipelines.length].id,
  pipelineName: pipelines[i % pipelines.length].name,
  status: runStatuses[i % runStatuses.length],
  startedAt: daysAgo(i % 14),
  duration: `${1 + (i % 8)}m ${(i * 13) % 60}s`,
  recordsProcessed: 5000 + i * 3210,
  triggeredBy: i % 3 === 0 ? "manual" : "schedule",
}));

export const pipelineGraphNodes: PipelineNode[] = [
  { id: "n1", type: "source", label: "PostgreSQL Source", x: 50, y: 100 },
  { id: "n2", type: "filter", label: "Filter Active", x: 250, y: 50 },
  { id: "n3", type: "transform", label: "Normalize Fields", x: 250, y: 150 },
  { id: "n4", type: "join", label: "Join Enrichment", x: 450, y: 100 },
  { id: "n5", type: "destination", label: "Snowflake Sink", x: 650, y: 100 },
];

export const pipelineGraphEdges: PipelineEdge[] = [
  { id: "e1", source: "n1", target: "n2" },
  { id: "e2", source: "n1", target: "n3" },
  { id: "e3", source: "n2", target: "n4" },
  { id: "e4", source: "n3", target: "n4" },
  { id: "e5", source: "n4", target: "n5" },
];
