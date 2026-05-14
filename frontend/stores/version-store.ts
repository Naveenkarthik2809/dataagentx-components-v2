/**
 * Version Store — Manages model version history state including
 * fetching, creating, restoring, and setting default versions.
 */

import { create } from "zustand";
import { apiClient } from "@/lib/api/client";

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface VersionEntry {
  id: string;
  model_id: string;
  model_type: "semantic" | "domain";
  version_number: string;
  description: string | null;
  is_default: boolean;
  created_at: string;
  created_by: string | null;
}

export interface CreateVersionPayload {
  model_id: string;
  model_type: "semantic" | "domain";
  version_number: string;
  description?: string;
  snapshot: Record<string, unknown>;
}

export interface VersionStoreState {
  versions: VersionEntry[];
  loading: boolean;
  error: string | null;
}

export interface VersionStoreActions {
  fetchVersions: (modelId: string, modelType: string) => Promise<void>;
  createVersion: (payload: CreateVersionPayload) => Promise<void>;
  restoreVersion: (versionId: string) => Promise<void>;
  setDefaultVersion: (versionId: string) => Promise<void>;
  reset: () => void;
}

// ── Initial State ───────────────────────────────────────────────────────────

const initialState: VersionStoreState = {
  versions: [],
  loading: false,
  error: null,
};

// ── Store ───────────────────────────────────────────────────────────────────

export const useVersionStore = create<VersionStoreState & VersionStoreActions>(
  (set, get) => ({
    ...initialState,

    fetchVersions: async (modelId, modelType) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.get<VersionEntry[]>("/versions", {
          model_id: modelId,
          model_type: modelType,
        });
        set({
          versions: Array.isArray(res.data) ? res.data : [],
          loading: false,
        });
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    createVersion: async (payload) => {
      set({ loading: true, error: null });
      try {
        await apiClient.post<VersionEntry>("/versions", payload);
        // Refresh the versions list after creation
        const { fetchVersions } = get();
        await fetchVersions(payload.model_id, payload.model_type);
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    restoreVersion: async (versionId) => {
      set({ loading: true, error: null });
      try {
        await apiClient.post(`/versions/${versionId}/restore`, {});
        set({ loading: false });
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    setDefaultVersion: async (versionId) => {
      set({ loading: true, error: null });
      try {
        await apiClient.post(`/versions/${versionId}/set-default`, {});
        // Refresh the versions list to reflect the new default
        const { versions, fetchVersions } = get();
        const current = versions.find((v) => v.id === versionId);
        if (current) {
          await fetchVersions(current.model_id, current.model_type);
        } else {
          set({ loading: false });
        }
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    reset: () => set({ ...initialState }),
  })
);
