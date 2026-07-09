import { create } from "zustand";
import { apiClient } from "@/lib/api/client";
import type { Report } from "@/lib/mock/generators";
import type { BaseStoreState, BaseStoreActions } from "./types";

type ReportsStore = BaseStoreState<Report> & BaseStoreActions<Report>;

const initialState: BaseStoreState<Report> = {
  data: [],
  loading: false,
  error: null,
  selectedItem: null,
  meta: null,
};

export const useReportsStore = create<ReportsStore>((set, get) => ({
  ...initialState,

  fetch: async (params) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.get<Report[]>("/reports", params);
      set({ data: res.data ?? [], meta: res.meta ?? null, loading: false });
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  create: async (item) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.post<Report>("/reports", item);
      if (res.success) set((s) => ({ data: [...s.data, res.data], loading: false }));
      else set({ error: res.message, loading: false });
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  update: async (id, item) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.put<Report>(`/reports/${id}`, item);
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
      const res = await apiClient.delete(`/reports/${id}`);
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

  reset: () => set(initialState),
}));
