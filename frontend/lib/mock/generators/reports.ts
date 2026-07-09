import { mockId, daysAgo } from "./helpers";

export interface Report {
  id: string;
  name: string;
  type: "table" | "chart" | "summary" | "custom";
  dataset: string;
  owner: string;
  lastRunAt: string;
  schedule: string | null;
  createdAt: string;
}

export interface Dashboard {
  id: string;
  name: string;
  description: string;
  widgetCount: number;
  owner: string;
  isPublic: boolean;
  lastViewedAt: string;
  createdAt: string;
}

export interface ChartDataPoint {
  label: string;
  value: number;
  category: string;
}

const reportNames = [
  "Daily Ingestion Summary", "Weekly Pipeline Health", "Monthly Data Quality",
  "Source Latency Report", "Destination Throughput", "Error Rate Analysis",
  "User Activity Log", "Cost Breakdown", "SLA Compliance",
  "Agent Performance", "Model Usage Stats", "Query Performance",
  "Storage Utilization", "API Call Volume", "Security Audit",
  "Compliance Status", "Data Freshness", "Schema Drift",
  "Pipeline Duration Trends", "Anomaly Detection Results",
  "Resource Allocation", "Capacity Planning",
];
const reportTypes: Report["type"][] = ["table", "chart", "summary", "custom"];

export const reports: Report[] = reportNames.map((name, i) => ({
  id: mockId("rpt"),
  name,
  type: reportTypes[i % reportTypes.length],
  dataset: ["users", "orders", "events", "transactions", "sessions"][i % 5],
  owner: ["alice@dataagentx.io", "bob@dataagentx.io", "carol@dataagentx.io"][i % 3],
  lastRunAt: daysAgo(i % 7),
  schedule: i % 3 === 0 ? "0 8 * * *" : null,
  createdAt: daysAgo(45 + i * 2),
}));

export const dashboards: Dashboard[] = Array.from({ length: 22 }, (_, i) => ({
  id: mockId("dash"),
  name: `${["Executive", "Engineering", "Data Ops", "Analytics", "Security", "Finance"][i % 6]} Dashboard ${Math.floor(i / 6) + 1}`,
  description: `Dashboard for ${["executive overview", "engineering metrics", "data operations", "analytics insights", "security monitoring", "financial reporting"][i % 6]}`,
  widgetCount: 4 + (i % 8),
  owner: ["alice@dataagentx.io", "bob@dataagentx.io"][i % 2],
  isPublic: i % 4 === 0,
  lastViewedAt: daysAgo(i % 5),
  createdAt: daysAgo(30 + i * 3),
}));

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const categories = ["Ingestion", "Processing", "Storage"];

export const chartData: ChartDataPoint[] = months.flatMap((label) =>
  categories.map((category) => ({
    label,
    value: Math.floor(1000 + Math.random() * 9000),
    category,
  }))
);
