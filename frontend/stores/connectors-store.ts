/**
 * Connectors Store — Manages the connector catalog fetched once after login.
 *
 * Fetch lifecycle:
 *   1. auth-provider calls `useConnectorsStore.getState().fetch()` after login.
 *   2. `initialized` is set to true on first successful fetch.
 *   3. Components read from `data` — no individual page re-fetches needed.
 */

import { create } from "zustand";
import { apiClient } from "@/lib/api/client";
import type { Connector } from "@/lib/mock/generators";
import type { BaseStoreState, BaseStoreActions } from "./types";

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface ConnectorsState extends BaseStoreState<Connector> {
  initialized: boolean; // true after first successful fetch
  filters: {
    category: string;
    status: string;
  };
  searchQuery: string;
  sortBy: "nameAsc" | "nameDesc";
  page: number;
  pageSize: number;
  installingIds: string[];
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
  data: [],
  loading: false,
  error: null,
  selectedItem: null,
  meta: null,
  initialized: false,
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
      // Skip if already loaded — data lives in Zustand for the session
      if (get().initialized) return;

      set({ loading: true, error: null });
      try {
        const res = await apiClient.get<Connector[]>("/connectors", params);
        set({ data: res.data ?? [], meta: res.meta ?? null, loading: false, initialized: true });
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    create: async (item) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.post<Connector>("/connections", item);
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
        const res = await apiClient.put<Connector>(`/connections/${id}`, item);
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
        const res = await apiClient.delete(`/connections/${id}`);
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
      set((s) => ({ installingIds: [...s.installingIds, id] }));

      // Simulate installation delay
      await new Promise((resolve) => setTimeout(resolve, 5000));

      set((s) => ({
        data: s.data.map((c) => (c.id === id ? { ...c, status: "installed" as const } : c)),
        installingIds: s.installingIds.filter((i) => i !== id),
      }));
    },
  })
);
