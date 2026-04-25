import type { DataModel, ActivityEntry } from "@/lib/semantic-architect/types";

export const featuredModel: DataModel = {
  id: "dm-001",
  name: "Core Patient Schema",
  version: "V2.4.1",
  status: "active",
  team: "Clinical Data Team",
  lastActivity: "2 hours ago",
  entityCount: 42,
  description:
    "Comprehensive patient demographics and clinical encounter data model supporting real-time analytics across all care facilities.",
  action: "EDIT",
};

export const models: DataModel[] = [
  {
    id: "dm-002",
    name: "Global Invoice",
    version: "V1.1.0",
    status: "draft",
    team: "Finance Ops",
    lastActivity: "5 hours ago",
    entityCount: 18,
    description:
      "Unified invoicing schema for multi-region billing and revenue reconciliation.",
    action: "REVIEW",
  },
  {
    id: "dm-003",
    name: "Inventory Ledger",
    version: "V3.0.2",
    status: "active",
    team: "Supply Chain",
    lastActivity: "1 day ago",
    entityCount: 31,
    description:
      "End-to-end inventory tracking model covering warehouse, transit, and point-of-sale data.",
    action: "MANAGE",
  },
  {
    id: "dm-004",
    name: "Legacy Auth Mapping",
    version: "V0.9.0",
    status: "deprecated",
    team: "SecOps",
    lastActivity: "3 days ago",
    entityCount: 12,
    description:
      "Legacy authentication and authorization mapping scheduled for decommission.",
    action: "VIEW",
  },
];

export const activityFeed: ActivityEntry[] = [
  {
    id: "af-001",
    timestamp: "2025-01-15T14:32:00Z",
    user: "Dr. Sarah Chen",
    action: "deployed",
    model: "Core Patient Schema",
    detail: "Promoted V2.4.1 to production with updated encounter mappings.",
  },
  {
    id: "af-002",
    timestamp: "2025-01-15T11:05:00Z",
    user: "Marcus Rivera",
    action: "updated",
    model: "Global Invoice",
    detail: "Added multi-currency support columns to billing entity.",
  },
  {
    id: "af-003",
    timestamp: "2025-01-14T16:48:00Z",
    user: "Aisha Patel",
    action: "created",
    model: "Inventory Ledger",
    detail: "Initialized V3.0.2 with warehouse transfer relations.",
  },
  {
    id: "af-004",
    timestamp: "2025-01-13T09:15:00Z",
    user: "James Kowalski",
    action: "deprecated",
    model: "Legacy Auth Mapping",
    detail: "Marked V0.9.0 as deprecated pending migration to new RBAC model.",
  },
];
