/**
 * Policies Store — CRUD operations for governance policies.
 */

import { create } from "zustand";
import { apiClient } from "@/lib/api/client";
import type { BaseStoreState, BaseStoreActions } from "./types";

export interface Policy {
  id: string;
  name: string;
  description: string;
  type: string;
  status: "active" | "inactive" | "draft";
  rules: unknown[];
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

const initialState: BaseStoreState<Policy> = {
  data: [],
  loading: false,
  error: null,
  selectedItem: null,
  meta: null,
};

export const usePoliciesStore = create<BaseStoreState<Policy> & BaseStoreActions<Policy>>(
  (set) => ({
    ...initialState,

    fetch: async (params) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.get<Policy[]>("/policies", params);
        set({ data: res.data ?? [], meta: res.meta ?? null, loading: false });
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    create: async (item) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.post<Policy>("/policies", item);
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
        const res = await apiClient.put<Policy>(`/policies/${id}`, item);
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
        const res = await apiClient.delete(`/policies/${id}`);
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
