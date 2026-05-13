import { create } from "zustand";
import { apiClient } from "@/lib/api/client";
import type { User } from "@/lib/mock/generators";
import type { BaseStoreState, BaseStoreActions } from "./types";

type AdminStore = BaseStoreState<User> & BaseStoreActions<User>;

const initialState: BaseStoreState<User> = {
  data: [],
  loading: false,
  error: null,
  selectedItem: null,
  meta: null,
};

export const useAdminStore = create<AdminStore>((set, get) => ({
  ...initialState,

  fetch: async (params) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.get<User[]>("/admin/users", params);
      set({ data: res.data ?? [], meta: res.meta ?? null, loading: false });
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  create: async (item) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.post<User>("/admin/users", item);
      if (res.success) set((s) => ({ data: [...s.data, res.data], loading: false }));
      else set({ error: res.message, loading: false });
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  update: async (id, item) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.put<User>(`/admin/users/${id}`, item);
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
      const res = await apiClient.delete(`/admin/users/${id}`);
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
