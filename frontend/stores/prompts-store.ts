import { create } from "zustand";
import { mockClient } from "@/lib/api/mock-client";
import { prompts as seedPrompts, type Prompt } from "@/lib/mock/generators";
import type { BaseStoreState, BaseStoreActions } from "./types";

type PromptsStore = BaseStoreState<Prompt> & BaseStoreActions<Prompt>;

const initialState: BaseStoreState<Prompt> = {
  data: [...seedPrompts],
  loading: false,
  error: null,
  selectedItem: null,
  meta: null,
};

export const usePromptsStore = create<PromptsStore>((set, get) => ({
  ...initialState,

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
      if (res.success) set((s) => ({ data: [res.data, ...s.data], loading: false }));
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

  reset: () => set(initialState),
}));
