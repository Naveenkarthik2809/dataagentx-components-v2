/**
 * Tools Store — Manages the Tools list page state including
 * tool data, filters, search, pagination, and sorting.
 *
 * Tools are now standalone workspace-scoped resources with their own table.
 * API endpoints: GET/POST /tools, GET/PUT/DELETE /tools/{id}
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
  (set) => ({
    ...initialState,

    // ── BaseStoreActions ──────────────────────────────────────────────────

    fetch: async (params) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.get<AgentTool[]>("/tools", params);
        set({ data: Array.isArray(res.data) ? res.data : [], meta: res.meta ?? null, loading: false });
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    create: async (item) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.post<AgentTool>("/tools", item);
        if (res.success)
          set((s) => ({ data: [res.data, ...s.data], loading: false }));
        else set({ error: res.message, loading: false });
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    update: async (id, item) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.put<AgentTool>(`/tools/${id}`, item);
        if (res.success)
          set((s) => ({
            data: s.data.map((d) => (d.id === id ? { ...d, ...res.data } : d)),
            selectedItem: s.selectedItem?.id === id ? { ...s.selectedItem, ...res.data } : s.selectedItem,
            loading: false,
          }));
        else set({ error: res.message, loading: false });
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    remove: async (id) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.delete(`/tools/${id}`);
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
