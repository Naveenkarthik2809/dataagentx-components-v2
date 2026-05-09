/**
 * Connectors Store — Manages the data/marketplace page state including
 * connector data, filters, search, pagination, and sorting.
 */

import { create } from "zustand";
import { mockClient } from "@/lib/api/mock-client";
import { connectors as seedConnectors, type Connector } from "@/lib/mock/generators";
import type { BaseStoreState, BaseStoreActions } from "./types";

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface ConnectorsState extends BaseStoreState<Connector> {
  filters: {
    category: string;
    status: string;
  };
  searchQuery: string;
  sortBy: "nameAsc" | "nameDesc";
  page: number;
  pageSize: number;
  installingIds: string[]; // IDs of connectors currently being installed
}

export interface ConnectorsActions extends BaseStoreActions<Connector> {
  setFilter: (key: keyof ConnectorsState["filters"], value: string) => void;
  setSearchQuery: (query: string) => void;
  setSortBy: (sort: ConnectorsState["sortBy"]) => void;
  setPage: (page: number) => void;
  setPageSize: (size: number) => void;
  installConnector: (id: string) => Promise<void>;
}

// ── Initial State ───────────────────────────────────────────────────────────

const initialState: ConnectorsState = {
  data: [...seedConnectors],
  loading: false,
  error: null,
  selectedItem: null,
  meta: null,
  filters: {
    category: "all",
    status: "all",
  },
  searchQuery: "",
  sortBy: "nameAsc",
  page: 1,
  pageSize: 10,
  installingIds: [],
};

// ── Store ───────────────────────────────────────────────────────────────────

export const useConnectorsStore = create<ConnectorsState & ConnectorsActions>(
  (set, get) => ({
    ...initialState,

    // ── BaseStoreActions ──────────────────────────────────────────────────

    fetch: async (params) => {
      set({ loading: true, error: null });
      try {
        const res = await mockClient.get<Connector[]>("/connectors", params);
        set({ data: res.data, meta: res.meta ?? null, loading: false });
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    create: async (item) => {
      set({ loading: true, error: null });
      try {
        const res = await mockClient.post<Connector>("/connectors", item);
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
        const res = await mockClient.put<Connector>(`/connectors/${id}`, item);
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
      await mockClient.delete(`/connectors/${id}`);
      set({
        data: data.filter((d) => d.id !== id),
        selectedItem: selectedItem?.id === id ? null : selectedItem,
      });
    },

    setSelected: (item) => set({ selectedItem: item }),

    reset: () => set({ ...initialState, data: [...seedConnectors] }),

    // ── ConnectorsActions ────────────────────────────────────────────────

    setFilter: (key, value) =>
      set((s) => ({
        filters: { ...s.filters, [key]: value },
        page: 1,
      })),

    setSearchQuery: (query) => set({ searchQuery: query, page: 1 }),

    setSortBy: (sort) => set({ sortBy: sort }),

    setPage: (page) => set({ page }),

    setPageSize: (size) => set({ pageSize: size, page: 1 }),

    installConnector: async (id) => {
      // Add to installing list
      set((s) => ({ installingIds: [...s.installingIds, id] }));

      // Simulate installation delay (5 seconds)
      await new Promise((resolve) => setTimeout(resolve, 5000));

      // Update connector status to "installed" and remove from installing list
      set((s) => ({
        data: s.data.map((c) => (c.id === id ? { ...c, status: "installed" as const } : c)),
        installingIds: s.installingIds.filter((i) => i !== id),
      }));
    },
  })
);
