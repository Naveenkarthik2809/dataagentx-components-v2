import { mockId, daysAgo } from "./helpers";

// --- Type Definitions ---

export interface Project {
  id: string;
  name: string;
  description: string;
  owner: string;
  environment: "DEV" | "STAGING" | "PROD";
  status: "Active" | "Draft" | "Archived";
  tags: string[];
  resources: {
    pipelines: number;
    agents: number;
    semanticModels: number;
    dataSources: number;
  };
  lastUpdated: string;
  createdAt: string;
}

export type ProjectDetailTab =
  | "overview"
  | "pipelines"
  | "agents"
  | "semantic-models"
  | "data-sources"
  | "settings";

export interface ResourceDrawerItem {
  type: "agent" | "semantic-model" | "data-source";
  id: string;
  name: string;
  data: Record<string, unknown>;
}

// --- Helper for hour-level offsets (daysAgo works in whole days) ---

function hoursAgo(n: number): string {
  const d = new Date("2025-01-15T10:00:00Z");
  d.setTime(d.getTime() - n * 60 * 60 * 1000);
  return d.toISOString();
}

// --- Mock Data ---

export const projects: Project[] = [
  {
    id: mockId("proj"),
    name: "Healthcare Analytics",
    description: "Clinical data pipelines and patient analytics platform",
    owner: "Clinical Data Team",
    environment: "PROD",
    status: "Active",
    tags: ["healthcare", "analytics", "clinical"],
    resources: {
      pipelines: 3,
      agents: 2,
      semanticModels: 2,
      dataSources: 2,
    },
    lastUpdated: hoursAgo(2),
    createdAt: daysAgo(90),
  },
  {
    id: mockId("proj"),
    name: "Finance Ops",
    description: "Financial operations data processing and reporting",
    owner: "Finance Ops",
    environment: "STAGING",
    status: "Active",
    tags: ["finance", "operations"],
    resources: {
      pipelines: 1,
      agents: 1,
      semanticModels: 1,
      dataSources: 1,
    },
    lastUpdated: daysAgo(1),
    createdAt: daysAgo(60),
  },
  {
    id: mockId("proj"),
    name: "Supply Chain",
    description: "Supply chain data integration and inventory tracking",
    owner: "Supply Chain",
    environment: "PROD",
    status: "Active",
    tags: ["supply-chain", "inventory"],
    resources: {
      pipelines: 1,
      agents: 0,
      semanticModels: 1,
      dataSources: 1,
    },
    lastUpdated: hoursAgo(3),
    createdAt: daysAgo(45),
  },
  {
    id: mockId("proj"),
    name: "Customer Data Platform",
    description: "Unified customer data management and segmentation",
    owner: "Alex Admin",
    environment: "DEV",
    status: "Draft",
    tags: ["customer", "cdp", "segmentation"],
    resources: {
      pipelines: 1,
      agents: 1,
      semanticModels: 2,
      dataSources: 1,
    },
    lastUpdated: daysAgo(5),
    createdAt: daysAgo(30),
  },
  {
    id: mockId("proj"),
    name: "SecOps",
    description: "Security operations monitoring and compliance",
    owner: "SecOps",
    environment: "DEV",
    status: "Archived",
    tags: ["security", "compliance"],
    resources: {
      pipelines: 0,
      agents: 0,
      semanticModels: 1,
      dataSources: 0,
    },
    lastUpdated: daysAgo(14),
    createdAt: daysAgo(120),
  },
];
