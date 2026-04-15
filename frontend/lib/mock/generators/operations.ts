import { mockId, daysAgo } from "./helpers";

export interface Alert {
  id: string;
  title: string;
  severity: "critical" | "warning" | "info";
  source: string;
  status: "open" | "acknowledged" | "resolved";
  message: string;
  createdAt: string;
  resolvedAt: string | null;
}

export interface MetricValue {
  id: string;
  name: string;
  value: number;
  unit: string;
  trend: "up" | "down" | "stable";
  timestamp: string;
}

export interface HealthStatus {
  id: string;
  service: string;
  status: "healthy" | "degraded" | "down";
  uptime: number;
  lastCheckAt: string;
  responseTimeMs: number;
}

const alertTitles = [
  "Pipeline ETL_Users failed", "High latency on Snowflake connector",
  "SLA breach: orders freshness", "Disk usage above 85%",
  "Agent timeout: Data Quality Checker", "Schema drift detected: products",
  "API rate limit approaching", "Memory usage critical",
  "Sync failure: Salesforce source", "Certificate expiring in 7 days",
  "Duplicate records detected", "Query timeout on BigQuery",
  "Backup job failed", "Unauthorized access attempt",
  "Data quality score below threshold", "Pipeline queue backlog",
  "Network latency spike", "Storage quota warning",
  "Model inference errors", "Webhook delivery failures",
  "Connection pool exhausted", "Replication lag detected",
];
const severities: Alert["severity"][] = ["critical", "warning", "warning", "info"];
const alertStatuses: Alert["status"][] = ["open", "open", "acknowledged", "resolved"];

export const alerts: Alert[] = alertTitles.map((title, i) => ({
  id: mockId("alt"),
  title,
  severity: severities[i % severities.length],
  source: ["pipelines", "connectors", "agents", "infrastructure", "security"][i % 5],
  status: alertStatuses[i % alertStatuses.length],
  message: `${title}. Immediate attention required.`,
  createdAt: daysAgo(i % 14),
  resolvedAt: i % 4 === 3 ? daysAgo(Math.max(0, (i % 14) - 1)) : null,
}));

const metricNames = [
  "CPU Usage", "Memory Usage", "Disk I/O", "Network Throughput",
  "Active Connections", "Query Latency", "Error Rate", "Throughput",
  "Queue Depth", "Cache Hit Rate", "API Response Time", "Records/sec",
  "Pipeline Success Rate", "Agent Uptime", "Data Freshness Score",
  "Storage Used", "Bandwidth", "Concurrent Users", "Token Usage",
  "Cost per Query", "Ingestion Rate", "Processing Latency",
];
const units = ["%", "%", "MB/s", "Gbps", "", "ms", "%", "req/s", "", "%", "ms", "rec/s", "%", "%", "", "TB", "Mbps", "", "tokens/hr", "$", "GB/hr", "ms"];
const trends: MetricValue["trend"][] = ["up", "down", "stable"];

export const metricValues: MetricValue[] = metricNames.map((name, i) => ({
  id: mockId("met"),
  name,
  value: +(10 + Math.random() * 90).toFixed(1),
  unit: units[i % units.length],
  trend: trends[i % trends.length],
  timestamp: daysAgo(0),
}));

const services = [
  "API Gateway", "Auth Service", "Pipeline Engine", "Agent Runtime",
  "Data Connector Hub", "Query Engine", "Storage Service", "Cache Layer",
  "Message Queue", "Scheduler", "Monitoring Service", "Notification Service",
  "Search Index", "ML Inference", "Webhook Relay", "Audit Logger",
  "Config Service", "Secret Manager", "Load Balancer", "CDN",
  "DNS Resolver", "Certificate Manager",
];
const healthStatusValues: HealthStatus["status"][] = ["healthy", "healthy", "healthy", "degraded", "down"];

export const healthStatuses: HealthStatus[] = services.map((service, i) => ({
  id: mockId("hlt"),
  service,
  status: healthStatusValues[i % healthStatusValues.length],
  uptime: 95 + (i % 5),
  lastCheckAt: daysAgo(0),
  responseTimeMs: 10 + i * 15,
}));
