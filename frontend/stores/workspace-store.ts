/**
 * Workspace Store — Manages workspace state with real backend API integration.
 *
 * On first login, provisions a default workspace via POST /workspaces/provision.
 * Fetches workspaces from GET /workspaces/me.
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { toast } from "sonner";
import { apiClient } from "@/lib/api/client";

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
  ownerId: string | null;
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
  loading: boolean;
  initialized: boolean;
  selectedItem: Workspace | null;
  error: string | null;
}

interface WorkspaceActions {
  // Standard BaseStoreActions CRUD
  fetch: (params?: Record<string, unknown>) => Promise<void>;
  create: (item: Partial<Workspace>) => Promise<void>;
  update: (id: string, item: Partial<Workspace>) => Promise<void>;
  remove: (id: string) => Promise<void>;
  setSelected: (item: Workspace | null) => void;
  // Legacy actions (preserved for backward compatibility)
  fetchWorkspaces: () => Promise<void>;
  provisionWorkspace: (userName: string) => Promise<Workspace | null>;
  addWorkspace: (data: WorkspaceFormData, sourceStorage: "github" | "gitlab" | null) => Promise<Workspace | null>;
  updateWorkspace: (id: string, data: WorkspaceFormData, sourceStorage: "github" | "gitlab" | null) => void;
  removeWorkspace: (id: string) => void;
  startEdit: (workspace: Workspace) => void;
  cancelEdit: () => void;
  openSetupForm: () => void;
  closeSetupForm: () => void;
  viewWorkspace: (workspace: Workspace) => void;
  closeView: () => void;
  setActiveWorkspace: (id: string) => void;
  reset: () => void;
}

// ── Helpers ─────────────────────────────────────────────────────────────────

const EMPTY_RESOURCES: WorkspaceResources = {
  pipelines: [],
  agents: [],
  semanticModels: [],
  domainModels: [],
};

/** Map a backend workspace response to the frontend Workspace shape */
function mapApiWorkspace(raw: Record<string, unknown>): Workspace {
  return {
    id: String(raw.id ?? ""),
    name: String(raw.name ?? ""),
    slug: String(raw.slug ?? ""),
    description: String(raw.description ?? ""),
    region: String(raw.region ?? ""),
    timezone: String(raw.timezone ?? ""),
    sourceStorage: null,
    resources: EMPTY_RESOURCES,
    ownerId: (raw.owner_id ?? raw.ownerId) ? String(raw.owner_id ?? raw.ownerId) : null,
    createdAt: String(raw.created_at ?? raw.createdAt ?? ""),
    updatedAt: String(raw.updated_at ?? raw.updatedAt ?? ""),
  };
}

// ── Store ───────────────────────────────────────────────────────────────────

export const useWorkspaceSetupStore = create<WorkspaceState & WorkspaceActions>()(
  persist(
    (set, get) => ({
      workspaces: [],
      setupComplete: false,
      editingWorkspace: null,
      showSetupForm: false,
      viewingWorkspace: null,
      activeWorkspaceId: null,
      loading: false,
      initialized: false,
      selectedItem: null,
      error: null,

      // ── Standard BaseStoreActions CRUD ────────────────────────────────────

      fetch: async (params?) => {
        set({ loading: true, error: null });
        try {
          const res = await apiClient.get<Record<string, unknown>[]>("/workspaces", params);
          if (res.success && Array.isArray(res.data)) {
            const workspaces = res.data.map(mapApiWorkspace);
            const currentActive = get().activeWorkspaceId;
            const activeExists = workspaces.some((w) => w.id === currentActive);
            set({
              workspaces,
              setupComplete: workspaces.length > 0,
              activeWorkspaceId: activeExists ? currentActive : (workspaces[0]?.id ?? null),
              initialized: true,
              loading: false,
            });
          } else {
            set({ error: res.message, loading: false });
          }
        } catch (e) {
          set({ error: (e as Error).message, loading: false });
        }
      },

      create: async (item) => {
        set({ loading: true, error: null });
        try {
          const res = await apiClient.post<Record<string, unknown>>("/workspaces", item);
          if (res.success && res.data) {
            const workspace = mapApiWorkspace(res.data);
            set((s) => ({
              workspaces: [...s.workspaces, workspace],
              setupComplete: true,
              loading: false,
            }));
          } else {
            set({ error: res.message, loading: false });
          }
        } catch (e) {
          set({ error: (e as Error).message, loading: false });
        }
      },

      update: async (id, item) => {
        set({ loading: true, error: null });
        try {
          const res = await apiClient.put<Record<string, unknown>>(`/workspaces/${id}`, item);
          if (res.success && res.data) {
            const updated = mapApiWorkspace(res.data);
            set((s) => ({
              workspaces: s.workspaces.map((w) => (w.id === id ? { ...w, ...updated } : w)),
              selectedItem: s.selectedItem?.id === id ? { ...s.selectedItem, ...updated } : s.selectedItem,
              loading: false,
            }));
          } else {
            set({ error: res.message, loading: false });
          }
        } catch (e) {
          set({ error: (e as Error).message, loading: false });
        }
      },

      remove: async (id) => {
        set({ loading: true, error: null });
        try {
          const res = await apiClient.delete(`/workspaces/${id}`);
          if (res.success) {
            set((s) => ({
              workspaces: s.workspaces.filter((w) => w.id !== id),
              selectedItem: s.selectedItem?.id === id ? null : s.selectedItem,
              activeWorkspaceId: s.activeWorkspaceId === id ? (s.workspaces.find((w) => w.id !== id)?.id ?? null) : s.activeWorkspaceId,
              loading: false,
            }));
          } else {
            set({ error: res.message, loading: false });
          }
        } catch (e) {
          set({ error: (e as Error).message, loading: false });
        }
      },

      setSelected: (item) => set({ selectedItem: item }),

      reset: () => set({
        workspaces: [],
        setupComplete: false,
        editingWorkspace: null,
        showSetupForm: false,
        viewingWorkspace: null,
        activeWorkspaceId: null,
        loading: false,
        initialized: false,
        selectedItem: null,
        error: null,
      }),

      // ── Legacy Actions ────────────────────────────────────────────────────

      fetchWorkspaces: async () => {
        set({ loading: true });
        try {
          const res = await apiClient.get<Record<string, unknown>[]>("/workspaces/me");
          if (res.success && Array.isArray(res.data)) {
            const workspaces = res.data.map(mapApiWorkspace);
            const currentActive = get().activeWorkspaceId;
            const activeExists = workspaces.some((w) => w.id === currentActive);
            set({
              workspaces,
              setupComplete: workspaces.length > 0,
              activeWorkspaceId: activeExists ? currentActive : (workspaces[0]?.id ?? null),
              initialized: true,
            });
          }
        } catch {
          // Network error — keep existing state
        } finally {
          set({ loading: false });
        }
      },

      provisionWorkspace: async (userName: string) => {
        set({ loading: true });
        try {
          const res = await apiClient.post<Record<string, unknown>>("/workspaces/provision", {});
          if (res.success && res.data) {
            const workspace = mapApiWorkspace(res.data);
            // If the API returned a workspace, update the name to match the user
            set((s) => ({
              workspaces: [workspace, ...s.workspaces.filter((w) => w.id !== workspace.id)],
              activeWorkspaceId: workspace.id,
              setupComplete: true,
              initialized: true,
            }));
            return workspace;
          }
        } catch {
          // Provision failed — user can retry
        } finally {
          set({ loading: false });
        }
        return null;
      },

      addWorkspace: async (data, sourceStorage) => {
        set({ loading: true, error: null });
        try {
          const res = await apiClient.post<Record<string, unknown>>("/workspaces", {
            name: data.name,
            slug: data.slug || data.name.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, ""),
            description: data.description || null,
            region: data.region || null,
            timezone: data.timezone || null,
          });
          if (res.success && res.data) {
            const workspace = mapApiWorkspace(res.data);
            set((s) => ({
              workspaces: [...s.workspaces, workspace],
              activeWorkspaceId: workspace.id,
              setupComplete: true,
              showSetupForm: false,
              loading: false,
            }));
            return workspace;
          } else {
            set({ error: res.message, loading: false });
            toast.error(res.message || "Failed to create workspace");
            return null;
          }
        } catch (e) {
          const msg = (e as Error).message;
          set({ error: msg, loading: false });
          toast.error(msg);
          return null;
        }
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
      version: 4,
      partialize: (state) => ({
        workspaces: state.workspaces,
        setupComplete: state.setupComplete,
        activeWorkspaceId: state.activeWorkspaceId,
      }),
      migrate: () => {
        // Clear old mock data on version bump
        return { workspaces: [], setupComplete: false, activeWorkspaceId: null, initialized: false };
      },
      merge: (persisted, current) => {
        const p = persisted as Partial<WorkspaceState> | undefined;
        if (p && p.workspaces && p.workspaces.length > 0) {
          return { ...current, ...p };
        }
        return current;
      },
    },
  ),
);
