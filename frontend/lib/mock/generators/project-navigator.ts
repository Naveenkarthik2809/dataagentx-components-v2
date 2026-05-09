import { mockId } from "./helpers";

// --- Type Definitions ---

export interface NavigatorPipelineNode {
  id: string;
  name: string;
  type: "source-table" | "transform" | "model";
  subtype?: string;
}

export interface NavigatorPipeline {
  id: string;
  name: string;
  status: "ACTIVE" | "DRAFT" | "DEPRECATED";
  childNodes: NavigatorPipelineNode[];
}

export interface NavigatorAgent {
  id: string;
  name: string;
  status: "ACTIVE" | "INACTIVE" | "ERROR";
}

export interface NavigatorAIModel {
  id: string;
  name: string;
}

export interface NavigatorSemanticModel {
  id: string;
  name: string;
  version: string;
  status: "ACTIVE" | "DRAFT";
}

export interface NavigatorDataSource {
  id: string;
  name: string;
  type: string;
}

// --- Mock Data ---

export const navigatorPipelines: NavigatorPipeline[] = [
  {
    id: mockId("nav-pipe"),
    name: "Customer ETL Pipeline",
    status: "ACTIVE",
    childNodes: [
      { id: mockId("nav-node"), name: "customers_raw", type: "source-table" },
      { id: mockId("nav-node"), name: "Deduplication", type: "transform", subtype: "deduplication" },
      { id: mockId("nav-node"), name: "customers_clean", type: "model" },
    ],
  },
  {
    id: mockId("nav-pipe"),
    name: "Invoice Ingestion",
    status: "DRAFT",
    childNodes: [
      { id: mockId("nav-node"), name: "invoices_csv", type: "source-table" },
      { id: mockId("nav-node"), name: "Null Handling", type: "transform", subtype: "null-handling" },
      { id: mockId("nav-node"), name: "invoices_staged", type: "model" },
    ],
  },
  {
    id: mockId("nav-pipe"),
    name: "Stock Sync",
    status: "ACTIVE",
    childNodes: [
      { id: mockId("nav-node"), name: "inventory_feed", type: "source-table" },
      { id: mockId("nav-node"), name: "Aggregation", type: "transform", subtype: "aggregation" },
      { id: mockId("nav-node"), name: "stock_levels", type: "model" },
    ],
  },
  {
    id: mockId("nav-pipe"),
    name: "User Identity Transform",
    status: "DEPRECATED",
    childNodes: [
      { id: mockId("nav-node"), name: "user_profiles", type: "source-table" },
      { id: mockId("nav-node"), name: "Masking", type: "transform", subtype: "masking" },
      { id: mockId("nav-node"), name: "user_identities", type: "model" },
    ],
  },
  {
    id: mockId("nav-pipe"),
    name: "Claims Streaming",
    status: "ACTIVE",
    childNodes: [
      { id: mockId("nav-node"), name: "claims_stream", type: "source-table" },
      { id: mockId("nav-node"), name: "Validation", type: "transform", subtype: "validation" },
      { id: mockId("nav-node"), name: "claims_processed", type: "model" },
    ],
  },
];

export const navigatorAgents: NavigatorAgent[] = [
  { id: mockId("nav-agt"), name: "Data Quality Checker", status: "ACTIVE" },
  { id: mockId("nav-agt"), name: "Schema Validator", status: "ACTIVE" },
  { id: mockId("nav-agt"), name: "Query Optimizer", status: "ACTIVE" },
  { id: mockId("nav-agt"), name: "Anomaly Detector", status: "INACTIVE" },
  { id: mockId("nav-agt"), name: "Report Generator", status: "ERROR" },
  { id: mockId("nav-agt"), name: "Pipeline Advisor", status: "ACTIVE" },
];

export const navigatorAIModels: NavigatorAIModel[] = [
  { id: mockId("nav-mdl"), name: "GPT-4o" },
  { id: mockId("nav-mdl"), name: "GPT-4o-mini" },
  { id: mockId("nav-mdl"), name: "Claude-3.5-Sonnet" },
  { id: mockId("nav-mdl"), name: "Claude-3-Haiku" },
  { id: mockId("nav-mdl"), name: "Llama-3.1-70B" },
  { id: mockId("nav-mdl"), name: "Mistral-Large" },
];

export const navigatorSemanticModels: NavigatorSemanticModel[] = [
  { id: mockId("nav-sem"), name: "Core Patient Schema", version: "V2.4.1", status: "ACTIVE" },
  { id: mockId("nav-sem"), name: "Global Invoice", version: "V1.1.0", status: "DRAFT" },
  { id: mockId("nav-sem"), name: "Inventory Ledger", version: "V3.0.2", status: "ACTIVE" },
  { id: mockId("nav-sem"), name: "Customer Dimension", version: "V2.0.0", status: "ACTIVE" },
  { id: mockId("nav-sem"), name: "Sales Fact", version: "V1.5.0", status: "ACTIVE" },
];

export const navigatorDataSources: NavigatorDataSource[] = [
  { id: mockId("nav-ds"), name: "Healthcare_DB", type: "PostgreSQL" },
  { id: mockId("nav-ds"), name: "Patient_Analytics", type: "Snowflake" },
  { id: mockId("nav-ds"), name: "Legacy_Records", type: "MySQL" },
];


// --- Project-level resource mapping ---
// Maps each project to its child resources for the navigator tree view.

export interface NavigatorProject {
  id: string;
  name: string;
  status: "Active" | "Draft" | "Archived";
  environment: string;
  pipelines: NavigatorPipeline[];
  agents: NavigatorAgent[];
  aiModels: NavigatorAIModel[];
  semanticModels: NavigatorSemanticModel[];
  dataSources: NavigatorDataSource[];
}

export const navigatorProjects: NavigatorProject[] = [
  {
    id: "nav-proj-healthcare",
    name: "Healthcare Analytics",
    status: "Active",
    environment: "PROD",
    pipelines: [navigatorPipelines[0], navigatorPipelines[4], navigatorPipelines[3]],
    agents: [navigatorAgents[0], navigatorAgents[1]],
    aiModels: [navigatorAIModels[0], navigatorAIModels[2]],
    semanticModels: [navigatorSemanticModels[0], navigatorSemanticModels[3]],
    dataSources: [navigatorDataSources[0], navigatorDataSources[1]],
  },
  {
    id: "nav-proj-finance",
    name: "Finance Ops",
    status: "Active",
    environment: "STAGING",
    pipelines: [navigatorPipelines[1]],
    agents: [navigatorAgents[2]],
    aiModels: [navigatorAIModels[1]],
    semanticModels: [navigatorSemanticModels[1]],
    dataSources: [navigatorDataSources[2]],
  },
  {
    id: "nav-proj-supply",
    name: "Supply Chain",
    status: "Active",
    environment: "PROD",
    pipelines: [navigatorPipelines[2]],
    agents: [],
    aiModels: [navigatorAIModels[3]],
    semanticModels: [navigatorSemanticModels[2]],
    dataSources: [navigatorDataSources[0]],
  },
  {
    id: "nav-proj-cdp",
    name: "Customer Data Platform",
    status: "Draft",
    environment: "DEV",
    pipelines: [navigatorPipelines[3]],
    agents: [navigatorAgents[3]],
    aiModels: [navigatorAIModels[4], navigatorAIModels[5]],
    semanticModels: [navigatorSemanticModels[3], navigatorSemanticModels[4]],
    dataSources: [navigatorDataSources[1]],
  },
  {
    id: "nav-proj-secops",
    name: "SecOps",
    status: "Archived",
    environment: "DEV",
    pipelines: [],
    agents: [],
    aiModels: [],
    semanticModels: [navigatorSemanticModels[4]],
    dataSources: [],
  },
];
