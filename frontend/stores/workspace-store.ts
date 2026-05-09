/**
 * Workspace Store — Manages workspace setup flow, workspace CRUD,
 * and source storage connection state.
 *
 * Uses Zustand persist middleware so data survives navigation and
 * page refreshes within the same login session.
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";

// ── Types ───────────────────────────────────────────────────────────────────

export interface WorkspaceResource {
  id: string;
  name: string;
  status?: string;
  owner?: string;
  contributors?: string[];
  version?: string;
}

export interface WorkspaceResources {
  pipelines: WorkspaceResource[];
  agents: WorkspaceResource[];
  semanticModels: WorkspaceResource[];
  domainModels: WorkspaceResource[];
}

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  description: string;
  region: string;
  timezone: string;
  sourceStorage: "github" | "gitlab" | null;
  resources: WorkspaceResources;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceFormData {
  name: string;
  slug: string;
  description: string;
  region: string;
  timezone: string;
}

interface WorkspaceState {
  workspaces: Workspace[];
  setupComplete: boolean;
  editingWorkspace: Workspace | null;
  showSetupForm: boolean;
  viewingWorkspace: Workspace | null;
  activeWorkspaceId: string | null;
}

interface WorkspaceActions {
  addWorkspace: (data: WorkspaceFormData, sourceStorage: "github" | "gitlab" | null) => Workspace;
  updateWorkspace: (id: string, data: WorkspaceFormData, sourceStorage: "github" | "gitlab" | null) => void;
  removeWorkspace: (id: string) => void;
  startEdit: (workspace: Workspace) => void;
  cancelEdit: () => void;
  openSetupForm: () => void;
  closeSetupForm: () => void;
  viewWorkspace: (workspace: Workspace) => void;
  closeView: () => void;
  setActiveWorkspace: (id: string) => void;
}

// ── Mock seed data ──────────────────────────────────────────────────────────

const EMPTY_RESOURCES: WorkspaceResources = {
  pipelines: [],
  agents: [],
  semanticModels: [],
  domainModels: [],
};

const seedWorkspaces: Workspace[] = [
  {
    id: "ws-seed-1",
    name: "Healthcare Analytics",
    slug: "healthcare-analytics",
    description: "Clinical data pipelines and patient analytics platform",
    region: "us-east-1",
    timezone: "America/New_York",
    sourceStorage: "github",
    resources: {
      pipelines: [
        { id: "p-1", name: "Patient ETL Pipeline", status: "ACTIVE", owner: "Sarah Chen", contributors: ["Sarah Chen", "Mike Ross", "Priya Patel"], version: "v2.1" },
        { id: "p-2", name: "Claims Streaming", status: "ACTIVE", owner: "James Wilson", contributors: ["James Wilson", "Anna Lee"], version: "v1.4" },
        { id: "p-3", name: "Lab Results Ingestion", status: "DRAFT", owner: "Priya Patel", contributors: ["Priya Patel"], version: "v0.3" },
      ],
      agents: [
        { id: "a-1", name: "Data Quality Checker", status: "ACTIVE", owner: "Mike Ross", contributors: ["Mike Ross", "Sarah Chen", "Tom Baker"], version: "v3.0" },
        { id: "a-2", name: "Anomaly Detector", status: "ACTIVE", owner: "Anna Lee", contributors: ["Anna Lee", "James Wilson"], version: "v1.2" },
      ],
      semanticModels: [
        { id: "sm-1", name: "Core Patient Schema", status: "ACTIVE", owner: "Tom Baker", contributors: ["Tom Baker", "Sarah Chen", "Priya Patel", "Mike Ross"], version: "v2.4.1" },
        { id: "sm-2", name: "Clinical Events Model", status: "DRAFT", owner: "Sarah Chen", contributors: ["Sarah Chen"], version: "v0.9" },
      ],
      domainModels: [
        { id: "dm-1", name: "Healthcare Domain v2.4", status: "ACTIVE", owner: "Priya Patel", contributors: ["Priya Patel", "Tom Baker"], version: "v2.4" },
      ],
    },
    createdAt: "2025-10-15T08:00:00Z",
    updatedAt: "2026-04-25T14:30:00Z",
  },
  {
    id: "ws-seed-2",
    name: "Finance Ops",
    slug: "finance-ops",
    description: "Financial operations data processing and reporting",
    region: "eu-west-1",
    timezone: "Europe/London",
    sourceStorage: "gitlab",
    resources: {
      pipelines: [
        { id: "p-4", name: "Invoice Ingestion", status: "ACTIVE", owner: "Lana Sparks", contributors: ["Lana Sparks", "Oliver Nash"], version: "v1.0" },
      ],
      agents: [
        { id: "a-3", name: "Report Generator", status: "ACTIVE", owner: "Oliver Nash", contributors: ["Oliver Nash"], version: "v2.1" },
      ],
      semanticModels: [
        { id: "sm-3", name: "Global Invoice Model", status: "ACTIVE", owner: "Lana Sparks", contributors: ["Lana Sparks", "Oliver Nash", "Jarek Owczarek"], version: "v1.1" },
      ],
      domainModels: [
        { id: "dm-2", name: "Finance Domain v1.1", status: "ACTIVE", owner: "Jarek Owczarek", contributors: ["Jarek Owczarek", "Lana Sparks"], version: "v1.1" },
      ],
    },
    createdAt: "2025-11-20T10:00:00Z",
    updatedAt: "2026-04-20T09:15:00Z",
  },
  {
    id: "ws-seed-3",
    name: "Supply Chain",
    slug: "supply-chain",
    description: "Supply chain data integration and inventory tracking",
    region: "us-west-2",
    timezone: "America/Los_Angeles",
    sourceStorage: "github",
    resources: {
      pipelines: [
        { id: "p-5", name: "Stock Sync Pipeline", status: "ACTIVE", owner: "Derek Huang", contributors: ["Derek Huang", "Nina Volkov"], version: "v1.3" },
        { id: "p-6", name: "Vendor Feed Ingestion", status: "DRAFT", owner: "Nina Volkov", contributors: ["Nina Volkov"], version: "v0.1" },
      ],
      agents: [],
      semanticModels: [
        { id: "sm-4", name: "Inventory Ledger", status: "ACTIVE", owner: "Derek Huang", contributors: ["Derek Huang", "Nina Volkov", "Raj Mehta"], version: "v3.0.2" },
      ],
      domainModels: [],
    },
    createdAt: "2025-12-01T12:00:00Z",
    updatedAt: "2026-04-22T16:45:00Z",
  },
  {
    id: "ws-seed-4",
    name: "Customer Data Platform",
    slug: "customer-data-platform",
    description: "Unified customer data management and segmentation",
    region: "eu-central-1",
    timezone: "Europe/Berlin",
    sourceStorage: null,
    resources: {
      pipelines: [
        { id: "p-7", name: "User Identity Transform", status: "ACTIVE", owner: "Alex Admin", contributors: ["Alex Admin", "Barte Member"], version: "v1.0" },
      ],
      agents: [
        { id: "a-4", name: "Schema Validator", status: "ACTIVE", owner: "Barte Member", contributors: ["Barte Member", "Alex Admin"], version: "v2.0" },
        { id: "a-5", name: "Query Optimizer", status: "INACTIVE", owner: "Ewelina Krol", contributors: ["Ewelina Krol"], version: "v0.8" },
      ],
      semanticModels: [
        { id: "sm-5", name: "Customer Dimension", status: "ACTIVE", owner: "Alex Admin", contributors: ["Alex Admin", "Patt Member", "Barte Member"], version: "v2.0" },
        { id: "sm-6", name: "Sales Fact Model", status: "ACTIVE", owner: "Patt Member", contributors: ["Patt Member", "Alex Admin"], version: "v1.5" },
      ],
      domainModels: [
        { id: "dm-3", name: "Retail Domain v3.0", status: "ACTIVE", owner: "Alex Admin", contributors: ["Alex Admin", "Barte Member", "Ewelina Krol"], version: "v3.0" },
        { id: "dm-4", name: "CRM Domain v1.0", status: "DRAFT", owner: "Patt Member", contributors: ["Patt Member"], version: "v1.0" },
      ],
    },
    createdAt: "2026-01-10T09:00:00Z",
    updatedAt: "2026-04-18T11:20:00Z",
  },
];

let counter = 100;
function genId() {
  return `ws-${Date.now()}-${++counter}`;
}

// ── Store ───────────────────────────────────────────────────────────────────

export const useWorkspaceSetupStore = create<WorkspaceState & WorkspaceActions>()(
  persist(
    (set) => ({
      workspaces: seedWorkspaces,
      setupComplete: true,
      editingWorkspace: null,
      showSetupForm: false,
      viewingWorkspace: null,
      activeWorkspaceId: null,

      addWorkspace: (data, sourceStorage) => {
        const now = new Date().toISOString();
        const ws: Workspace = {
          id: genId(),
          name: data.name,
          slug: data.slug || data.name.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, ""),
          description: data.description,
          region: data.region,
          timezone: data.timezone,
          sourceStorage,
          resources: { ...EMPTY_RESOURCES },
          createdAt: now,
          updatedAt: now,
        };
        set((s) => ({
          workspaces: [...s.workspaces, ws],
          setupComplete: true,
          showSetupForm: false,
        }));
        return ws;
      },

      updateWorkspace: (id, data, sourceStorage) => {
        set((s) => ({
          workspaces: s.workspaces.map((w) =>
            w.id === id
              ? {
                  ...w,
                  name: data.name,
                  slug: data.slug || data.name.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, ""),
                  description: data.description,
                  region: data.region,
                  timezone: data.timezone,
                  sourceStorage,
                  updatedAt: new Date().toISOString(),
                }
              : w,
          ),
          editingWorkspace: null,
          showSetupForm: false,
        }));
      },

      removeWorkspace: (id) => {
        set((s) => ({
          workspaces: s.workspaces.filter((w) => w.id !== id),
        }));
      },

      startEdit: (workspace) => set({ editingWorkspace: workspace, showSetupForm: true, viewingWorkspace: null }),
      cancelEdit: () => set({ editingWorkspace: null, showSetupForm: false }),
      openSetupForm: () => set({ showSetupForm: true, editingWorkspace: null, viewingWorkspace: null }),
      closeSetupForm: () => set({ showSetupForm: false, editingWorkspace: null }),
      viewWorkspace: (workspace) => set({ viewingWorkspace: workspace, showSetupForm: false, editingWorkspace: null }),
      closeView: () => set({ viewingWorkspace: null }),
      setActiveWorkspace: (id) => set({ activeWorkspaceId: id }),
    }),
    {
      name: "dataagentx-workspaces",
      version: 2,
      partialize: (state) => ({
        workspaces: state.workspaces,
        setupComplete: state.setupComplete,
        activeWorkspaceId: state.activeWorkspaceId,
      }),
      migrate: () => {
        // v1 → v2: seed data changed (added contributors/owner/version).
        // Discard old persisted data so fresh seed takes effect.
        return { workspaces: seedWorkspaces, setupComplete: true, activeWorkspaceId: null };
      },
      merge: (persisted, current) => {
        const p = persisted as Partial<WorkspaceState> | undefined;
        if (p && p.workspaces && p.workspaces.length > 0) {
          // Check seed workspaces have contributors (v2 schema)
          const isV2 = p.workspaces.some(
            (w) => w.resources?.pipelines?.some((r) => r.contributors != null),
          );
          if (isV2) {
            return { ...current, ...p };
          }
        }
        return current;
      },
    },
  ),
);
