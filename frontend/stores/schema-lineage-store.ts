/**
 * Schema Lineage Store — CRUD operations for schema lineage tracking.
 */

import { create } from "zustand";
import { apiClient } from "@/lib/api/client";
import type { BaseStoreState, BaseStoreActions } from "./types";

export interface SchemaLineage {
  id: string;
  name: string;
  sourceId: string;
  destinationId: string;
  version: string;
  status: "active" | "stale" | "broken";
  nodes: unknown[];
  edges: unknown[];
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

const initialState: BaseStoreState<SchemaLineage> = {
  data: [],
  loading: false,
  error: null,
  selectedItem: null,
  meta: null,
};

export const useSchemaLineageStore = create<BaseStoreState<SchemaLineage> & BaseStoreActions<SchemaLineage>>(
  (set) => ({
    ...initialState,

    fetch: async (params) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.get<SchemaLineage[]>("/schema-lineage", params);
        set({ data: res.data ?? [], meta: res.meta ?? null, loading: false });
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    create: async (item) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.post<SchemaLineage>("/schema-lineage", item);
        if (res.success) {
          set((s) => ({ data: [...s.data, res.data], loading: false }));
        } else {
          set({ error: res.message, loading: false });
        }
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    update: async (id, item) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.put<SchemaLineage>(`/schema-lineage/${id}`, item);
        if (res.success) {
          set((s) => ({
            data: s.data.map((d) => (d.id === id ? { ...d, ...res.data } : d)),
            selectedItem: s.selectedItem?.id === id ? { ...s.selectedItem, ...res.data } : s.selectedItem,
            loading: false,
          }));
        } else {
          set({ error: res.message, loading: false });
        }
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    remove: async (id) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.delete(`/schema-lineage/${id}`);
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
  })
);
