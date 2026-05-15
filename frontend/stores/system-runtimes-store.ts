/**
 * System Runtimes Store — Fetches and caches available system runtimes
 * for the pipeline creation flow.
 *
 * Data flow:
 *   PipelineOnboarding component → this store → GET /system-runtimes → cache
 *
 * Only active runtimes are shown in the creation flow. The store caches
 * results after the first successful fetch (loaded flag) to avoid
 * redundant API calls.
 */

import { create } from "zustand";
import { apiClient } from "@/lib/api/client";

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface SystemRuntime {
  id: string;
  name: string;
  runtimeType: "snowflake" | "databricks" | "dataagentx";
  status: "active" | "inactive" | "error";
}

interface SystemRuntimesState {
  runtimes: SystemRuntime[];
  loading: boolean;
  loaded: boolean;
  error: string | null;
}

interface SystemRuntimesActions {
  /** Fetch all runtimes from the backend. Skips if already loaded. */
  fetchRuntimes: () => Promise<void>;
  /** Returns only runtimes with status === "active" */
  getActiveRuntimes: () => SystemRuntime[];
  /** Force re-fetch (ignores loaded cache) */
  refetch: () => Promise<void>;
  /** Reset store to initial state */
  reset: () => void;
}

// ── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Maps a backend SystemRuntimeResponse (snake_case) to the frontend
 * SystemRuntime interface (camelCase).
 */
function mapBackendToFrontend(raw: Record<string, unknown>): SystemRuntime {
  return {
    id: String(raw.id ?? ""),
    name: String(raw.name ?? ""),
    runtimeType: (raw.runtime_type as SystemRuntime["runtimeType"]) ?? "dataagentx",
    status: (raw.status as SystemRuntime["status"]) ?? "inactive",
  };
}

// ── Initial State ───────────────────────────────────────────────────────────

const initialState: SystemRuntimesState = {
  runtimes: [],
  loading: false,
  loaded: false,
  error: null,
};

// ── Store ───────────────────────────────────────────────────────────────────

export const useSystemRuntimesStore = create<SystemRuntimesState & SystemRuntimesActions>(
  (set, get) => ({
    ...initialState,

    fetchRuntimes: async () => {
      // Skip if already loaded (cached)
      if (get().loaded) return;

      set({ loading: true, error: null });
      try {
        const res = await apiClient.get<unknown[]>("/system-runtimes");
        const runtimes = (Array.isArray(res.data) ? res.data : []).map((item) =>
          mapBackendToFrontend(item as Record<string, unknown>),
        );
        set({ runtimes, loading: false, loaded: true });
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    getActiveRuntimes: () => {
      return get().runtimes.filter((r) => r.status === "active");
    },

    refetch: async () => {
      set({ loading: true, error: null, loaded: false });
      try {
        const res = await apiClient.get<unknown[]>("/system-runtimes");
        const runtimes = (Array.isArray(res.data) ? res.data : []).map((item) =>
          mapBackendToFrontend(item as Record<string, unknown>),
        );
        set({ runtimes, loading: false, loaded: true });
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    reset: () => set({ ...initialState }),
  }),
);
