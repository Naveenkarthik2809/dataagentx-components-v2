import { create } from "zustand";
import { mockClient } from "@/lib/api/mock-client";
import type { Source } from "@/lib/mock/generators";
import type { BaseStoreState, BaseStoreActions } from "./types";

type DataSourcesStore = BaseStoreState<Source> & BaseStoreActions<Source>;

const initialState: BaseStoreState<Source> = {
  data: [],
  loading: false,
  error: null,
  selectedItem: null,
  meta: null,
};

export const useDataSourcesStore = create<DataSourcesStore>((set, get) => ({
  ...initialState,

  fetch: async (params) => {
    set({ loading: true, error: null });
    try {
      const res = await mockClient.get<Source[]>("/data/sources", params);
      set({ data: res.data, meta: res.meta ?? null, loading: false });
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  create: async (item) => {
    set({ loading: true, error: null });
    try {
      const res = await mockClient.post<Source>("/data/sources", item);
      if (res.success) set((s) => ({ data: [...s.data, res.data], loading: false }));
      else set({ error: res.message, loading: false });
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  update: async (id, item) => {
    set({ loading: true, error: null });
    try {
      const res = await mockClient.put<Source>(`/data/sources/${id}`, item);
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
    await mockClient.delete(`/data/sources/${id}`);
    set({
      data: data.filter((d) => d.id !== id),
      selectedItem: selectedItem?.id === id ? null : selectedItem,
    });
  },

  setSelected: (item) => set({ selectedItem: item }),

  reset: () => set(initialState),
}));
