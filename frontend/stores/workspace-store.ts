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

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  description: string;
  region: string;
  timezone: string;
  sourceStorage: "github" | "gitlab" | null;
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
}

interface WorkspaceActions {
  addWorkspace: (data: WorkspaceFormData, sourceStorage: "github" | "gitlab" | null) => Workspace;
  updateWorkspace: (id: string, data: WorkspaceFormData, sourceStorage: "github" | "gitlab" | null) => void;
  removeWorkspace: (id: string) => void;
  startEdit: (workspace: Workspace) => void;
  cancelEdit: () => void;
  openSetupForm: () => void;
  closeSetupForm: () => void;
}

let counter = 0;
function genId() {
  return `ws-${Date.now()}-${++counter}`;
}

// ── Store ───────────────────────────────────────────────────────────────────

export const useWorkspaceSetupStore = create<WorkspaceState & WorkspaceActions>()(
  persist(
    (set) => ({
      workspaces: [],
      setupComplete: false,
      editingWorkspace: null,
      showSetupForm: false,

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

      startEdit: (workspace) => set({ editingWorkspace: workspace, showSetupForm: true }),
      cancelEdit: () => set({ editingWorkspace: null, showSetupForm: false }),
      openSetupForm: () => set({ showSetupForm: true, editingWorkspace: null }),
      closeSetupForm: () => set({ showSetupForm: false, editingWorkspace: null }),
    }),
    {
      name: "dataagentx-workspaces",
      // Only persist the data fields, not transient UI state
      partialize: (state) => ({
        workspaces: state.workspaces,
        setupComplete: state.setupComplete,
      }),
    },
  ),
);
