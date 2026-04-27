/**
 * Data Objects Store — Manages the Data Objects list page state including
 * data object data, filters, search, pagination, and sorting.
 *
 * This store is shared by models/objects and data/preview pages.
 */

import { create } from "zustand";
import { mockClient } from "@/lib/api/mock-client";
import {
  dataObjects as seedDataObjects,
  type DataObject,
} from "@/lib/mock/generators";
import type { BaseStoreState, BaseStoreActions } from "./types";

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface DataObjectsState extends BaseStoreState<DataObject> {
  filters: {
    type: string;
    source: string;
  };
  searchQuery: string;
  sortBy: "newest" | "nameAsc" | "nameDesc" | "mostRows" | "mostFields";
  page: number;
  pageSize: number;
}

export interface DataObjectsActions extends BaseStoreActions<DataObject> {
  setFilter: (key: keyof DataObjectsState["filters"], value: string) => void;
  setSearchQuery: (query: string) => void;
  setSortBy: (sort: DataObjectsState["sortBy"]) => void;
  setPage: (page: number) => void;
  setPageSize: (size: number) => void;
}

// ── Initial State ───────────────────────────────────────────────────────────

const initialState: DataObjectsState = {
  data: [...seedDataObjects],
  loading: false,
  error: null,
  selectedItem: null,
  meta: null,
  filters: {
    type: "all",
    source: "all",
  },
  searchQuery: "",
  sortBy: "newest",
  page: 1,
  pageSize: 10,
};

// ── Store ───────────────────────────────────────────────────────────────────

export const useDataObjectsStore = create<DataObjectsState & DataObjectsActions>(
  (set, get) => ({
    ...initialState,

    // ── BaseStoreActions ──────────────────────────────────────────────────

    fetch: async (params) => {
      set({ loading: true, error: null });
      try {
        const res = await mockClient.get<DataObject[]>("/data-objects", params);
        set({ data: res.data, meta: res.meta ?? null, loading: false });
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    create: async (item) => {
      set({ loading: true, error: null });
      try {
        const res = await mockClient.post<DataObject>("/data-objects", item);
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
        const res = await mockClient.put<DataObject>(`/data-objects/${id}`, item);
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
      await mockClient.delete(`/data-objects/${id}`);
      set({
        data: data.filter((d) => d.id !== id),
        selectedItem: selectedItem?.id === id ? null : selectedItem,
      });
    },

    setSelected: (item) => set({ selectedItem: item }),

    reset: () => set({ ...initialState, data: [...seedDataObjects] }),

    // ── DataObjectsActions ──────────────────────────────────────────────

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
