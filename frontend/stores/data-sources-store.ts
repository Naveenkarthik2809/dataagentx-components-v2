/**
 * Data Sources Store — Manages the Data Sources list page state including
 * source data, filters, search, pagination, and sorting.
 */

import { create } from "zustand";
import { apiClient } from "@/lib/api/client";
import type { Source } from "@/lib/mock/generators";
import type { BaseStoreState, BaseStoreActions } from "./types";

// ── Constants ───────────────────────────────────────────────────────────────

export const STALE_THRESHOLD_MS = 5 * 60 * 1000; // 5 minutes

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface DataSourcesState extends BaseStoreState<Source> {
  filters: {
    status: string;
    connectorType: string;
    owner: string;
  };
  searchQuery: string;
  sortBy: "newest" | "nameAsc" | "nameDesc" | "mostRecords";
  page: number;
  pageSize: number;
  lastFetchedAt: number | null;
}

export interface DataSourcesActions extends Omit<BaseStoreActions<Source>, "create"> {
  create: (item: Partial<Source>) => Promise<Source | null>;
  setFilter: (key: keyof DataSourcesState["filters"], value: string) => void;
  setSearchQuery: (query: string) => void;
  setSortBy: (sort: DataSourcesState["sortBy"]) => void;
  setPage: (page: number) => void;
  setPageSize: (size: number) => void;
  /** Fetch connections only if cache is empty or stale */
  fetchIfStale: () => Promise<void>;
}

// ── Initial State ───────────────────────────────────────────────────────────

const initialState: DataSourcesState = {
  data: [],
  loading: false,
  error: null,
  selectedItem: null,
  meta: null,
  filters: {
    status: "all",
    connectorType: "all",
    owner: "all",
  },
  searchQuery: "",
  sortBy: "newest",
  page: 1,
  pageSize: 10,
  lastFetchedAt: null,
};

// ── Store ───────────────────────────────────────────────────────────────────

export const useDataSourcesStore = create<DataSourcesState & DataSourcesActions>(
  (set, get) => ({
    ...initialState,

    // ── BaseStoreActions ──────────────────────────────────────────────────

    fetch: async (params) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.get<Source[]>("/data-sources", {
          ...params,
        });
        set({ data: Array.isArray(res.data) ? res.data : [], meta: res.meta ?? null, loading: false, lastFetchedAt: Date.now() });
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    create: async (item) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.post<Source>("/data-sources", item);
        if (res.success) {
          set((s) => ({ data: [...s.data, res.data], loading: false }));
          return res.data;
        }
        set({ error: res.message, loading: false });
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
      return null;
    },

    update: async (id, item) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.put<Source>(`/data-sources/${id}`, item);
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
      set({ loading: true, error: null });
      try {
        const res = await apiClient.delete(`/data-sources/${id}`);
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

    // ── DataSourcesActions ───────────────────────────────────────────────

    setFilter: (key, value) =>
      set((s) => ({
        filters: { ...s.filters, [key]: value },
        page: 1,
      })),

    setSearchQuery: (query) => set({ searchQuery: query, page: 1 }),

    setSortBy: (sort) => set({ sortBy: sort }),

    setPage: (page) => set({ page }),

    setPageSize: (size) => set({ pageSize: size, page: 1 }),

    // ── Stale Cache with API Fallback ────────────────────────────────────

    fetchIfStale: async () => {
      const { data, lastFetchedAt } = get();
      const now = Date.now();
      const isStale = !lastFetchedAt || (now - lastFetchedAt) > STALE_THRESHOLD_MS;
      const isEmpty = data.length === 0;

      if (!isEmpty && !isStale) return; // Use cached data

      set({ loading: true, error: null });
      try {
        const res = await apiClient.get<Source[]>("/data-sources");
        set({
          data: Array.isArray(res.data) ? res.data : [],
          meta: res.meta ?? null,
          loading: false,
          lastFetchedAt: Date.now(),
        });
      } catch (e) {
        // On failure, keep stale data but set error
        set({ error: (e as Error).message, loading: false });
      }
    },
  })
);
