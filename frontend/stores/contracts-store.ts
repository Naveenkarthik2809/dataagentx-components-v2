/**
 * Contracts Store — CRUD operations for data contracts.
 */

import { create } from "zustand";
import { apiClient } from "@/lib/api/client";
import type { BaseStoreState, BaseStoreActions } from "./types";

export interface Contract {
  id: string;
  name: string;
  description: string;
  version: string;
  status: "active" | "draft" | "violated" | "deprecated";
  sourceId: string;
  destinationId: string;
  schema: unknown;
  sla: unknown;
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

export interface ContractsActions extends BaseStoreActions<Contract> {
  validate: (id: string) => Promise<void>;
}

const initialState: BaseStoreState<Contract> = {
  data: [],
  loading: false,
  error: null,
  selectedItem: null,
  meta: null,
};

export const useContractsStore = create<BaseStoreState<Contract> & ContractsActions>(
  (set) => ({
    ...initialState,

    fetch: async (params) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.get<Contract[]>("/contracts", params);
        set({ data: res.data ?? [], meta: res.meta ?? null, loading: false });
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    create: async (item) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.post<Contract>("/contracts", item);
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
        const res = await apiClient.put<Contract>(`/contracts/${id}`, item);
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
        const res = await apiClient.delete(`/contracts/${id}`);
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

    validate: async (id) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.post<Contract>(`/contracts/${id}/validate`, {});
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
  })
);
