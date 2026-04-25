import { mockId, daysAgo } from "./helpers";

export interface Agent {
  id: string;
  name: string;
  description: string;
  modelId: string;
  modelName: string;
  status: "active" | "inactive" | "error";
  temperature: number;
  maxTokens: number;
  topP: number;
  totalRuns: number;
  successRate: number;
  createdAt: string;
  owner: string;
}

export interface Prompt {
  id: string;
  name: string;
  template: string;
  variables: string[];
  agentId: string;
  version: string;
  createdAt: string;
}

export interface AgentTool {
  id: string;
  name: string;
  type: "mcp" | "function" | "api" | "webhook";
  description: string;
  endpoint: string;
  agentId: string;
  createdAt: string;
  auth?: "none" | "api_key" | "bearer_token" | "oauth2";
  timeoutMs?: number;
  tags?: string[];
}

export interface AgentRun {
  id: string;
  agentName: string;
  status: "success" | "failed" | "running";
  duration: string;
  tokensUsed: number;
  timestamp: string;
}

export interface RagContext {
  id: string;
  name: string;
  documentCount: number;
  embeddingModel: string;
  chunkSize: number;
  overlapSize: number;
  lastIndexedAt: string;
  createdAt: string;
}

const agentNames = [
  "Data Quality Checker", "Schema Validator", "Query Optimizer",
  "Anomaly Detector", "Report Generator", "Pipeline Advisor",
  "Cost Analyzer", "Security Scanner", "Compliance Auditor",
  "Data Classifier", "Entity Resolver", "Sentiment Analyzer",
  "Trend Forecaster", "Alert Triager", "Log Summarizer",
  "Code Reviewer", "Doc Generator", "Test Builder",
  "Migration Planner", "Performance Tuner", "Capacity Planner",
  "Incident Responder",
];
const models = ["gpt-4o", "gpt-4o-mini", "claude-3.5-sonnet", "claude-3-haiku", "llama-3.1-70b", "mistral-large"];
const aStatuses: Agent["status"][] = ["active", "active", "active", "inactive", "error"];

export const agents: Agent[] = agentNames.map((name, i) => ({
  id: mockId("agt"),
  name,
  description: `AI agent for ${name.toLowerCase()} tasks`,
  modelId: mockId("mdl"),
  modelName: models[i % models.length],
  status: aStatuses[i % aStatuses.length],
  temperature: +(0.1 + (i % 10) * 0.2).toFixed(1),
  maxTokens: 1024 * (1 + (i % 8)),
  topP: +(0.5 + (i % 5) * 0.1).toFixed(1),
  totalRuns: 100 + i * 47,
  successRate: 88 + (i % 12),
  createdAt: daysAgo(60 + i * 3),
  owner: ["alice@dataagentx.io", "bob@dataagentx.io"][i % 2],
}));

export const prompts: Prompt[] = Array.from({ length: 22 }, (_, i) => ({
  id: mockId("pmt"),
  name: `${agentNames[i % agentNames.length]} Prompt v${1 + (i % 3)}`,
  template: `You are a {{role}}. Analyze the following {{input_type}} and provide {{output_format}}.`,
  variables: ["role", "input_type", "output_format"],
  agentId: agents[i % agents.length].id,
  version: `${1 + (i % 3)}.0`,
  createdAt: daysAgo(30 + i * 2),
}));

const toolTypes: AgentTool["type"][] = ["mcp", "function", "api", "webhook"];
const authTypes: NonNullable<AgentTool["auth"]>[] = ["none", "api_key", "bearer_token", "oauth2"];
const tagOptions = ["data", "io", "validation", "alerting", "metrics", "search", "transform", "sql", "schema", "integration"];

export const agentTools: AgentTool[] = Array.from({ length: 22 }, (_, i) => ({
  id: mockId("tool"),
  name: `tool_${["query_db", "read_file", "write_file", "call_api", "run_sql", "parse_json", "validate_schema", "send_alert", "fetch_metrics", "transform_data", "search_docs"][i % 11]}`,
  type: toolTypes[i % toolTypes.length],
  description: `Tool for ${["querying databases", "reading files", "writing files", "calling APIs", "running SQL", "parsing JSON", "validating schemas", "sending alerts", "fetching metrics", "transforming data", "searching docs"][i % 11]}`,
  endpoint: `https://tools.dataagentx.io/v1/${i}`,
  agentId: agents[i % agents.length].id,
  createdAt: daysAgo(20 + i),
  ...(i % 3 === 0 ? { auth: authTypes[i % authTypes.length] } : {}),
  ...(i % 2 === 0 ? { timeoutMs: 3000 + (i % 5) * 1000 } : {}),
  ...(i % 4 === 0 ? { tags: [tagOptions[i % tagOptions.length], tagOptions[(i + 3) % tagOptions.length]] } : {}),
}));

const embeddingModels = ["text-embedding-3-small", "text-embedding-3-large", "voyage-3", "bge-large-en-v1.5"];

export const ragContexts: RagContext[] = Array.from({ length: 10 }, (_, i) => ({
  id: mockId("rag"),
  name: `${["Product Docs", "API Reference", "Knowledge Base", "Support Tickets", "Code Samples", "Runbooks", "Policies", "FAQs", "Tutorials", "Changelogs"][i]}`,
  documentCount: 50 + i * 120,
  embeddingModel: embeddingModels[i % embeddingModels.length],
  chunkSize: 512 + (i % 4) * 256,
  overlapSize: 50 + (i % 3) * 25,
  lastIndexedAt: daysAgo(i % 5),
  createdAt: daysAgo(30 + i * 5),
}));

const runStatuses: AgentRun["status"][] = ["success", "success", "success", "failed", "running"];
const durations = ["1.2s", "3.4s", "0.8s", "5.1s", "2.7s", "4.3s", "0.5s", "6.9s", "1.8s", "3.0s"];

export const agentRuns: AgentRun[] = Array.from({ length: 30 }, (_, i) => ({
  id: mockId("run"),
  agentName: agentNames[i % agentNames.length],
  status: runStatuses[i % runStatuses.length],
  duration: durations[i % durations.length],
  tokensUsed: 500 + i * 137,
  timestamp: daysAgo(i),
}));
