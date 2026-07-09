import { mockId, daysAgo } from "./helpers";

export interface SuggestedQuery {
  id: string;
  text: string;
  category: "data" | "pipeline" | "agent" | "report" | "general";
}

export interface HistoricalContext {
  id: string;
  query: string;
  response: string;
  timestamp: string;
}

export const suggestedQueries: SuggestedQuery[] = [
  { id: mockId("sq"), text: "Show me all failing pipelines", category: "pipeline" },
  { id: mockId("sq"), text: "What sources have the highest latency?", category: "data" },
  { id: mockId("sq"), text: "Summarize today's data quality issues", category: "data" },
  { id: mockId("sq"), text: "Which agents had the most errors this week?", category: "agent" },
  { id: mockId("sq"), text: "Generate a report on ingestion volume trends", category: "report" },
  { id: mockId("sq"), text: "List all SLA breaches in the last 24 hours", category: "data" },
  { id: mockId("sq"), text: "Compare pipeline success rates month over month", category: "pipeline" },
  { id: mockId("sq"), text: "What's the current system health status?", category: "general" },
  { id: mockId("sq"), text: "Show schema changes in the last week", category: "data" },
  { id: mockId("sq"), text: "Recommend optimizations for slow pipelines", category: "pipeline" },
];

export const historicalContexts: HistoricalContext[] = Array.from({ length: 15 }, (_, i) => ({
  id: mockId("hc"),
  query: [
    "Show failing pipelines",
    "What's the error rate trend?",
    "List inactive sources",
    "Summarize agent performance",
    "Show storage usage breakdown",
    "Which models are most used?",
    "List overdue billing invoices",
    "Show recent audit events",
    "What rules triggered today?",
    "Compare source throughput",
    "Show destination write errors",
    "List expired contracts",
    "Show pipeline run durations",
    "What alerts are open?",
    "Summarize workspace activity",
  ][i],
  response: [
    "Found 3 pipelines in failed state: ETL_Users, Stream_Events, Archive_Invoices.",
    "Error rate decreased 12% over the past week, from 4.2% to 3.7%.",
    "4 sources are currently inactive: MySQL_Dev, S3_Backup, Kafka_Staging, Redis_Cache.",
    "Agent success rate is 94.2% across 1,247 runs this week.",
    "Total storage: 2.4 TB. Snowflake: 1.1 TB, S3: 0.8 TB, BigQuery: 0.5 TB.",
    "GPT-4o leads with 45% of all inference calls, followed by Claude 3.5 Sonnet at 28%.",
    "2 invoices overdue: November ($2,150) and December ($2,300).",
    "47 audit events in the last 24 hours. 12 creates, 18 updates, 5 deletes, 12 logins.",
    "8 rules triggered today: 3 validation, 2 alerting, 2 compliance, 1 routing.",
    "PostgreSQL_Main leads at 4.8 MB/s, followed by Snowflake_Analytics at 3.2 MB/s.",
    "2 write errors on BigQuery_Prod in the last hour. Schema mismatch detected.",
    "3 contracts expired: orders_quality, sessions_freshness, events_completeness.",
    "Average pipeline duration: 4m 23s. Longest: ETL_Users at 12m 45s.",
    "7 open alerts: 2 critical, 3 warning, 2 info.",
    "142 actions across 18 active users in the last 24 hours.",
  ][i],
  timestamp: daysAgo(i),
}));
