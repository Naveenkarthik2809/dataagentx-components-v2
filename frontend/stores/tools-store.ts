import { create } from "zustand";
import { mockClient } from "@/lib/api/mock-client";
import { agentTools, type AgentTool } from "@/lib/mock/generators";
import type { BaseStoreState, BaseStoreActions } from "./types";

type ToolsStore = BaseStoreState<AgentTool> & BaseStoreActions<AgentTool>;

const initialState: BaseStoreState<AgentTool> = {
  data: [...agentTools],
  loading: false,
  error: null,
  selectedItem: null,
  meta: null,
};

export const useToolsStore = create<ToolsStore>((set, get) => ({
  ...initialState,

  fetch: async (params) => {
    set({ loading: true, error: null });
    try {
      const res = await mockClient.get<AgentTool[]>("/agent-tools", params);
      set({ data: res.data, meta: res.meta ?? null, loading: false });
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  create: async (item) => {
    set({ loading: true, error: null });
    try {
      const res = await mockClient.post<AgentTool>("/agent-tools", item);
      if (res.success) set((s) => ({ data: [res.data, ...s.data], loading: false }));
      else set({ error: res.message, loading: false });
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  update: async (id, item) => {
    set({ loading: true, error: null });
    try {
      const res = await mockClient.put<AgentTool>(`/agent-tools/${id}`, item);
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
    await mockClient.delete(`/agent-tools/${id}`);
    set({
      data: data.filter((d) => d.id !== id),
      selectedItem: selectedItem?.id === id ? null : selectedItem,
    });
  },

  setSelected: (item) => set({ selectedItem: item }),

  reset: () => set(initialState),
}));
