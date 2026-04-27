/**
 * Rules Store — Manages the Rules list page state including
 * rule data, filters, search, pagination, and sorting.
 */

import { create } from "zustand";
import { mockClient } from "@/lib/api/mock-client";
import { rules as seedRules, type Rule } from "@/lib/mock/generators";
import type { BaseStoreState, BaseStoreActions } from "./types";

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface RulesState extends BaseStoreState<Rule> {
  filters: {
    status: string;
    type: string;
    owner: string;
  };
  searchQuery: string;
  sortBy: "newest" | "nameAsc" | "nameDesc" | "priorityHigh";
  page: number;
  pageSize: number;
}

export interface RulesActions extends BaseStoreActions<Rule> {
  setFilter: (key: keyof RulesState["filters"], value: string) => void;
  setSearchQuery: (query: string) => void;
  setSortBy: (sort: RulesState["sortBy"]) => void;
  setPage: (page: number) => void;
  setPageSize: (size: number) => void;
}

// ── Initial State ───────────────────────────────────────────────────────────

const initialState: RulesState = {
  data: [...seedRules],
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

export const useRulesStore = create<RulesState & RulesActions>(
  (set, get) => ({
    ...initialState,

    // ── BaseStoreActions ──────────────────────────────────────────────────

    fetch: async (params) => {
      set({ loading: true, error: null });
      try {
        const res = await mockClient.get<Rule[]>("/rules", params);
        set({ data: res.data, meta: res.meta ?? null, loading: false });
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    create: async (item) => {
      set({ loading: true, error: null });
      try {
        const res = await mockClient.post<Rule>("/rules", item);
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
        const res = await mockClient.put<Rule>(`/rules/${id}`, item);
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
      await mockClient.delete(`/rules/${id}`);
      set({
        data: data.filter((d) => d.id !== id),
        selectedItem: selectedItem?.id === id ? null : selectedItem,
      });
    },

    setSelected: (item) => set({ selectedItem: item }),

    reset: () => set({ ...initialState, data: [...seedRules] }),

    // ── RulesActions ─────────────────────────────────────────────────────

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
