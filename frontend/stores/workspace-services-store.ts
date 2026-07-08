/**
 * Workspace Services Store — Manages workspace service integration configs (GitHub/Snowflake).
 *
 * Provides CRUD actions (fetchServices, createService, updateService, deleteService)
 * plus a validateService action that tests connection/credentials.
 * All operations call the /workspace-services API endpoints.
 *
 * Validates: Design — Workspace Service Integrations
 */

import { create } from "zustand";
import { apiClient } from "@/lib/api/client";
import type { BaseStoreState, BaseStoreActions } from "./types";

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface WorkspaceServiceConfig {
  id: string;
  workspace_id: string;
  service_type: "github" | "gitlab" | "snowflake" | "databricks" | "azure_devops";
  name: string;
  auth_method: "oauth" | "manual" | "pat";
  config: Record<string, unknown>;
  status: "active" | "inactive" | "error" | "expired";
  last_validated_at: string | null;
  created_at: string;
  updated_at: string;
  // NOTE: credentials are NEVER returned in responses
}

export interface WorkspaceServiceConfigCreate {
  service_type: "github" | "gitlab" | "snowflake" | "databricks" | "azure_devops";
  name: string;
  auth_method: "oauth" | "manual" | "pat";
  credentials: Record<string, unknown>;
  config?: Record<string, unknown>;
}

export interface WorkspaceServiceConfigUpdate {
  name?: string;
  auth_method?: "oauth" | "manual" | "pat";
  credentials?: Record<string, unknown>;
  config?: Record<string, unknown>;
  status?: "active" | "inactive" | "error" | "expired";
}

export interface ValidationResult {
  valid: boolean;
  message?: string;
  validated_at?: string;
}

export interface WorkspaceServicesState extends BaseStoreState<WorkspaceServiceConfig> {
  validating: boolean;
}

export interface WorkspaceServicesActions extends BaseStoreActions<WorkspaceServiceConfig> {
  fetchServices: (params?: Record<string, unknown>) => Promise<void>;
  createService: (data: WorkspaceServiceConfigCreate) => Promise<void>;
  updateService: (id: string, data: WorkspaceServiceConfigUpdate) => Promise<void>;
  deleteService: (id: string) => Promise<void>;
  validateService: (id: string) => Promise<void>;
}

// ── Initial State ───────────────────────────────────────────────────────────

const initialState: WorkspaceServicesState = {
  data: [],
  loading: false,
  error: null,
  selectedItem: null,
  meta: null,
  validating: false,
};

// ── Store ───────────────────────────────────────────────────────────────────

export const useWorkspaceServicesStore = create<
  WorkspaceServicesState & WorkspaceServicesActions
>((set, get) => ({
  ...initialState,

  // ── BaseStoreActions ────────────────────────────────────────────────────

  fetch: async (params) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.get<WorkspaceServiceConfig[]>(
        "/workspace-services",
        params
      );
      set({ data: res.data ?? [], meta: res.meta ?? null, loading: false });
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  create: async (item) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.post<WorkspaceServiceConfig>(
        "/workspace-services",
        item
      );
      if (res.success) {
        set((s) => ({ data: [...s.data, res.data], loading: false }));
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
      const res = await apiClient.put<WorkspaceServiceConfig>(
        `/workspace-services/${id}`,
        item
      );
      if (res.success) {
        set((s) => ({
          data: s.data.map((d) => (d.id === id ? { ...d, ...res.data } : d)),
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
    const { data, selectedItem } = get();
    set({ loading: true, error: null });
    try {
      await apiClient.delete(`/workspace-services/${id}`);
      set({
        data: data.filter((d) => d.id !== id),
        selectedItem: selectedItem?.id === id ? null : selectedItem,
        loading: false,
      });
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  setSelected: (item) => set({ selectedItem: item }),

  reset: () => set({ ...initialState }),

  // ── Named CRUD Actions ──────────────────────────────────────────────────

  fetchServices: async (params) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.get<WorkspaceServiceConfig[]>(
        "/workspace-services",
        params
      );
      set({ data: res.data ?? [], meta: res.meta ?? null, loading: false });
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  createService: async (data) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.post<WorkspaceServiceConfig>(
        "/workspace-services",
        data
      );
      if (res.success) {
        set((s) => ({ data: [...s.data, res.data], loading: false }));
      } else {
        set({ error: res.message, loading: false });
      }
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  updateService: async (id, data) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.put<WorkspaceServiceConfig>(
        `/workspace-services/${id}`,
        data
      );
      if (res.success) {
        set((s) => ({
          data: s.data.map((d) => (d.id === id ? { ...d, ...res.data } : d)),
          loading: false,
        }));
      } else {
        set({ error: res.message, loading: false });
      }
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  deleteService: async (id) => {
    const { data, selectedItem } = get();
    set({ loading: true, error: null });
    try {
      await apiClient.delete(`/workspace-services/${id}`);
      set({
        data: data.filter((d) => d.id !== id),
        selectedItem: selectedItem?.id === id ? null : selectedItem,
        loading: false,
      });
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  validateService: async (id) => {
    set({ validating: true, error: null });
    try {
      const res = await apiClient.post<ValidationResult>(
        `/workspace-services/${id}/validate`,
        {}
      );
      if (res.success && res.data) {
        // Update the service's status and last_validated_at based on validation result
        set((s) => ({
          data: s.data.map((d) =>
            d.id === id
              ? {
                  ...d,
                  status: res.data.valid ? "active" : "error",
                  last_validated_at: res.data.validated_at ?? d.last_validated_at,
                }
              : d
          ),
          validating: false,
        }));
      } else {
        set({ error: res.message || "Validation failed", validating: false });
      }
    } catch (e) {
      set({ error: (e as Error).message, validating: false });
    }
  },
}));
