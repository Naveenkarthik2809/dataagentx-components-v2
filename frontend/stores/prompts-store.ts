/**
 * Prompts Store — Manages the Prompts list page state including
 * prompt data, filters, search, pagination, and sorting.
 *
 * Prompts are now standalone workspace-scoped resources with their own table.
 * API endpoints: GET/POST /prompts, GET/PUT/DELETE /prompts/{id}
 */

import { create } from "zustand";
import { apiClient } from "@/lib/api/client";
import type { Prompt } from "@/lib/mock/generators";
import type { BaseStoreState, BaseStoreActions } from "./types";

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface PromptsState extends BaseStoreState<Prompt> {
  filters: {
    version: string;
  };
  searchQuery: string;
  sortBy: "nameAsc" | "nameDesc" | "newest";
  page: number;
  pageSize: number;
}

export interface PromptsActions extends BaseStoreActions<Prompt> {
  setFilter: (key: keyof PromptsState["filters"], value: string) => void;
  setSearchQuery: (query: string) => void;
  setSortBy: (sort: PromptsState["sortBy"]) => void;
  setPage: (page: number) => void;
  setPageSize: (size: number) => void;
}

// ── Backend → Frontend normalizer ───────────────────────────────────────────

function normalizePrompt(raw: Record<string, unknown>): Prompt & { variable_defaults: Record<string, string> } {
  return {
    id: String(raw.id ?? ""),
    name: String(raw.name ?? ""),
    template: (raw.template as string) ?? "",
    variables: Array.isArray(raw.variables) ? (raw.variables as string[]) : [],
    version: String(raw.version ?? "1.0"),
    agentId: String(raw.agent_id ?? raw.agentId ?? ""),
    createdAt: String(raw.created_at ?? raw.createdAt ?? new Date().toISOString()),
    variable_defaults: (raw.variable_defaults as Record<string, string>) ?? {},
  };
}

// ── Initial State ───────────────────────────────────────────────────────────

const initialState: PromptsState = {
  data: [],
  loading: false,
  error: null,
  selectedItem: null,
  meta: null,
  filters: {
    version: "all",
  },
  searchQuery: "",
  sortBy: "newest",
  page: 1,
  pageSize: 10,
};

// ── Store ───────────────────────────────────────────────────────────────────

export const usePromptsStore = create<PromptsState & PromptsActions>(
  (set) => ({
    ...initialState,

    // ── BaseStoreActions ──────────────────────────────────────────────────

    fetch: async (params) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.get<Record<string, unknown>[]>("/prompts", params);
        const raw = Array.isArray(res.data) ? res.data : [];
        set({ data: raw.map(normalizePrompt), meta: res.meta ?? null, loading: false });
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    create: async (item) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.post<Record<string, unknown>>("/prompts", item);
        if (res.success)
          set((s) => ({ data: [normalizePrompt(res.data as Record<string, unknown>), ...s.data], loading: false }));
        else set({ error: res.message, loading: false });
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    update: async (id, item) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.put<Record<string, unknown>>(`/prompts/${id}`, item);
        if (res.success) {
          const updated = normalizePrompt(res.data as Record<string, unknown>);
          set((s) => ({
            data: s.data.map((d) => (d.id === id ? updated : d)),
            selectedItem: s.selectedItem?.id === id ? updated : s.selectedItem,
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
        const res = await apiClient.delete(`/prompts/${id}`);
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

    // ── PromptsActions ───────────────────────────────────────────────────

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
