/**
 * Agents Store — Manages the Agents list page state including
 * agent data, filters, search, pagination, and sorting.
 */

import { create } from "zustand";
import { apiClient } from "@/lib/api/client";
import type { Agent } from "@/lib/mock/generators";
import type { BaseStoreState, BaseStoreActions } from "./types";

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface AgentsState extends BaseStoreState<Agent> {
  filters: {
    status: string;
    modelName: string;
  };
  searchQuery: string;
  sortBy: "nameAsc" | "nameDesc" | "mostRuns" | "highestSuccessRate";
  page: number;
  pageSize: number;
}

export interface AgentsActions extends BaseStoreActions<Agent> {
  setFilter: (key: keyof AgentsState["filters"], value: string) => void;
  setSearchQuery: (query: string) => void;
  setSortBy: (sort: AgentsState["sortBy"]) => void;
  setPage: (page: number) => void;
  setPageSize: (size: number) => void;
}

// ── Backend → Frontend normalizer ───────────────────────────────────────────

function normalizeAgent(raw: Record<string, unknown>): Agent & { prompt_ids: string[]; tool_ids: string[] } {
  const config = (raw.config as Record<string, number>) ?? {};
  const stats = (raw.stats as Record<string, number>) ?? {};
  return {
    id: String(raw.id ?? ""),
    name: String(raw.name ?? ""),
    description: String(raw.description ?? ""),
    modelId: String(raw.model_name ?? raw.modelId ?? ""),
    modelName: String(raw.model_name ?? raw.modelName ?? ""),
    status: (raw.status as Agent["status"]) ?? "active",
    temperature: Number(config.temperature ?? raw.temperature ?? 0.7),
    maxTokens: Number(config.max_tokens ?? raw.maxTokens ?? 4096),
    topP: Number(config.top_p ?? raw.topP ?? 0.9),
    totalRuns: Number(stats.total_runs ?? raw.totalRuns ?? 0),
    successRate: Number(stats.success_rate ?? raw.successRate ?? 0),
    createdAt: String(raw.created_at ?? raw.createdAt ?? new Date().toISOString()),
    owner: String(raw.owner_id ?? raw.owner ?? ""),
    prompt_ids: Array.isArray(raw.prompt_ids) ? (raw.prompt_ids as string[]) : [],
    tool_ids: Array.isArray(raw.tool_ids) ? (raw.tool_ids as string[]) : [],
  };
}

// ── Initial State ───────────────────────────────────────────────────────────

const initialState: AgentsState = {
  data: [],
  loading: false,
  error: null,
  selectedItem: null,
  meta: null,
  filters: {
    status: "all",
    modelName: "all",
  },
  searchQuery: "",
  sortBy: "nameAsc",
  page: 1,
  pageSize: 10,
};

// ── Store ───────────────────────────────────────────────────────────────────

export const useAgentsStore = create<AgentsState & AgentsActions>(
  (set, get) => ({
    ...initialState,

    // ── BaseStoreActions ──────────────────────────────────────────────────

    fetch: async (params) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.get<Record<string, unknown>[]>("/agents", params);
        const raw = Array.isArray(res.data) ? res.data : [];
        set({ data: raw.map(normalizeAgent), meta: res.meta ?? null, loading: false });
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    create: async (item) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.post<Record<string, unknown>>("/agents", item);
        if (res.success)
          set((s) => ({ data: [...s.data, normalizeAgent(res.data as Record<string, unknown>)], loading: false }));
        else set({ error: res.message, loading: false });
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    update: async (id, item) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.put<Record<string, unknown>>(`/agents/${id}`, item);
        if (res.success) {
          const updated = normalizeAgent(res.data as Record<string, unknown>);
          set((s) => ({
            data: s.data.map((d) => (d.id === id ? updated : d)),
            loading: false,
          }));
        } else set({ error: res.message, loading: false });
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    remove: async (id) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.delete(`/agents/${id}`);
        if (res.success) {
          set((s) => ({
            data: s.data.filter((d) => d.id !== id),
            selectedItem: s.selectedItem?.id === id ? null : s.selectedItem,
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

    reset: () => set({ ...initialState }),

    // ── AgentsActions ────────────────────────────────────────────────────

    setFilter: (key, value) =>
      set((s) => ({
        filters: { ...s.filters, [key]: value },
        page: 1,
      })),

    setSearchQuery: (query) => set({ searchQuery: query, page: 1 }),

    setSortBy: (sort) => set({ sortBy: sort }),

    setPage: (page) => set({ page }),

    setPageSize: (size) => set({ pageSize: size, page: 1 }),
  })
);
