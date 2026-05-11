import { create } from "zustand";
import { apiClient } from "@/lib/api/client";
import type { Pipeline } from "@/lib/mock/generators";
import type { BaseStoreState, BaseStoreActions } from "./types";

type PipelinesStore = BaseStoreState<Pipeline> & BaseStoreActions<Pipeline>;

const initialState: BaseStoreState<Pipeline> = {
  data: [],
  loading: false,
  error: null,
  selectedItem: null,
  meta: null,
};

export const usePipelinesStore = create<PipelinesStore>((set, get) => ({
  ...initialState,

  fetch: async (params) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.get<Pipeline[]>("/pipelines", params);
      set({ data: res.data, meta: res.meta ?? null, loading: false });
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  create: async (item) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.post<Pipeline>("/pipelines", item);
      if (res.success) set((s) => ({ data: [...s.data, res.data], loading: false }));
      else set({ error: res.message, loading: false });
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  update: async (id, item) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.put<Pipeline>(`/pipelines/${id}`, item);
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
    await apiClient.delete(`/pipelines/${id}`);
    set({
      data: data.filter((d) => d.id !== id),
      selectedItem: selectedItem?.id === id ? null : selectedItem,
    });
  },

  setSelected: (item) => set({ selectedItem: item }),

  reset: () => set(initialState),
}));
