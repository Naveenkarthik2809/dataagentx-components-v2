/**
 * Tools Store — Manages the Agent Tools list page state including
 * tool data, filters, search, pagination, and sorting.
 */

import { create } from "zustand";
import { apiClient } from "@/lib/api/client";
import type { AgentTool } from "@/lib/mock/generators";
import type { BaseStoreState, BaseStoreActions } from "./types";

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface ToolsState extends BaseStoreState<AgentTool> {
  filters: {
    type: string;
  };
  searchQuery: string;
  sortBy: "nameAsc" | "nameDesc" | "newest";
  page: number;
  pageSize: number;
}

export interface ToolsActions extends BaseStoreActions<AgentTool> {
  setFilter: (key: keyof ToolsState["filters"], value: string) => void;
  setSearchQuery: (query: string) => void;
  setSortBy: (sort: ToolsState["sortBy"]) => void;
  setPage: (page: number) => void;
  setPageSize: (size: number) => void;
}

// ── Initial State ───────────────────────────────────────────────────────────

const initialState: ToolsState = {
  data: [],
  loading: false,
  error: null,
  selectedItem: null,
  meta: null,
  filters: {
    type: "all",
  },
  searchQuery: "",
  sortBy: "newest",
  page: 1,
  pageSize: 10,
};

// ── Store ───────────────────────────────────────────────────────────────────

export const useToolsStore = create<ToolsState & ToolsActions>(
  (set, get) => ({
    ...initialState,

    // ── BaseStoreActions ──────────────────────────────────────────────────

    fetch: async (params) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.get<AgentTool[]>("/agent-tools", params);
        set({ data: res.data ?? [], meta: res.meta ?? null, loading: false });
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    create: async (item) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.post<AgentTool>("/agent-tools", item);
        if (res.success) set((s) => ({ data: [res.data, ...s.data], loading: false }));
        else set({ error: res.message, loading: false });
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    update: async (id, item) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.put<AgentTool>(`/agent-tools/${id}`, item);
        if (res.success)
          set((s) => ({
            data: s.data.map((d) => (d.id === id ? { ...d, ...res.data } : d)),
            loading: false,
          }));
        else set({ error: res.message, loading: false });
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    remove: async (id) => {
      const { data, selectedItem } = get();
      await apiClient.delete(`/agent-tools/${id}`);
      set({
        data: data.filter((d) => d.id !== id),
        selectedItem: selectedItem?.id === id ? null : selectedItem,
      });
    },

    setSelected: (item) => set({ selectedItem: item }),

    reset: () => set({ ...initialState }),

    // ── ToolsActions ─────────────────────────────────────────────────────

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
