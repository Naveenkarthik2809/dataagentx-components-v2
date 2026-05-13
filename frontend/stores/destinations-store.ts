/**
 * Destinations Store — Manages the Destinations list page state including
 * destination data, filters, search, pagination, and sorting.
 */

import { create } from "zustand";
import { apiClient } from "@/lib/api/client";
import type { Destination } from "@/lib/mock/generators";
import type { BaseStoreState, BaseStoreActions } from "./types";

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface DestinationsState extends BaseStoreState<Destination> {
  filters: {
    status: string;
    type: string;
    owner: string;
  };
  searchQuery: string;
  sortBy: "newest" | "nameAsc" | "nameDesc" | "mostRecordsWritten";
  page: number;
  pageSize: number;
}

export interface DestinationsActions extends BaseStoreActions<Destination> {
  setFilter: (
    key: keyof DestinationsState["filters"],
    value: string
  ) => void;
  setSearchQuery: (query: string) => void;
  setSortBy: (sort: DestinationsState["sortBy"]) => void;
  setPage: (page: number) => void;
  setPageSize: (size: number) => void;
}

// ── Initial State ───────────────────────────────────────────────────────────

const initialState: DestinationsState = {
  data: [],
  loading: false,
  error: null,
  selectedItem: null,
  meta: null,
  filters: {
    status: "all",
    type: "all",
    owner: "all",
  },
  searchQuery: "",
  sortBy: "newest",
  page: 1,
  pageSize: 10,
};

// ── Store ───────────────────────────────────────────────────────────────────

export const useDestinationsStore = create<
  DestinationsState & DestinationsActions
>((set, get) => ({
  ...initialState,

  // ── BaseStoreActions ──────────────────────────────────────────────────

  fetch: async (params) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.get<Destination[]>(
        "/data-endpoints",
        { direction: "destination", ...params }
      );
      set({ data: res.data ?? [], meta: res.meta ?? null, loading: false });
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  create: async (item) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.post<Destination>("/data-endpoints", item);
      if (res.success)
        set((s) => ({ data: [...s.data, res.data], loading: false }));
      else set({ error: res.message, loading: false });
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  update: async (id, item) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.put<Destination>(
        `/data-endpoints/${id}`,
        item
      );
      if (res.success)
        set((s) => ({
          data: s.data.map((d) =>
            d.id === id ? { ...d, ...res.data } : d
          ),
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
      const res = await apiClient.delete(`/data-endpoints/${id}`);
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

  // ── DestinationsActions ────────────────────────────────────────────────

  setFilter: (key, value) =>
    set((s) => ({
      filters: { ...s.filters, [key]: value },
      page: 1,
    })),

  setSearchQuery: (query) => set({ searchQuery: query, page: 1 }),

  setSortBy: (sort) => set({ sortBy: sort }),

  setPage: (page) => set({ page }),

  setPageSize: (size) => set({ pageSize: size, page: 1 }),
}));
