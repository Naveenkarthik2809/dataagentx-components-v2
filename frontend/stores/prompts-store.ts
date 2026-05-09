/**
 * Prompts Store — Manages the Prompts list page state including
 * prompt data, filters, search, pagination, and sorting.
 */

import { create } from "zustand";
import { mockClient } from "@/lib/api/mock-client";
import { prompts as seedPrompts, type Prompt } from "@/lib/mock/generators";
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

// ── Initial State ───────────────────────────────────────────────────────────

const initialState: PromptsState = {
  data: [...seedPrompts],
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
  (set, get) => ({
    ...initialState,

    // ── BaseStoreActions ──────────────────────────────────────────────────

    fetch: async (params) => {
      set({ loading: true, error: null });
      try {
        const res = await mockClient.get<Prompt[]>("/prompts", params);
        set({ data: res.data, meta: res.meta ?? null, loading: false });
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    create: async (item) => {
      set({ loading: true, error: null });
      try {
        const res = await mockClient.post<Prompt>("/prompts", item);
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
        const res = await mockClient.put<Prompt>(`/prompts/${id}`, item);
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
      await mockClient.delete(`/prompts/${id}`);
      set({
        data: data.filter((d) => d.id !== id),
        selectedItem: selectedItem?.id === id ? null : selectedItem,
      });
    },

    setSelected: (item) => set({ selectedItem: item }),

    reset: () => set({ ...initialState, data: [...seedPrompts] }),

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
