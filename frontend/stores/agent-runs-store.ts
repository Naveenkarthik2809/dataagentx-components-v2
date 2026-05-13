import { create } from "zustand";
import { apiClient } from "@/lib/api/client";
import type { AgentRun } from "@/lib/mock/generators";
import type { BaseStoreState } from "./types";
import type { PaginationMeta } from "@/lib/api/types";

/**
 * Read-only store state for agent runs.
 * Transfer runs are created exclusively by backend services (agent execution,
 * pipeline execution, sync services) — the frontend only reads and cancels.
 */
export interface AgentRunsState {
  data: AgentRun[];
  loading: boolean;
  error: string | null;
  selectedItem: AgentRun | null;
  meta: PaginationMeta | null;
}

export interface AgentRunsActions {
  fetch: (params?: { status?: string; [key: string]: unknown }) => Promise<void>;
  remove: (id: string) => Promise<void>;
  setSelected: (item: AgentRun | null) => void;
  reset: () => void;
}

type AgentRunsStore = AgentRunsState & AgentRunsActions;

const initialState: AgentRunsState = {
  data: [],
  loading: false,
  error: null,
  selectedItem: null,
  meta: null,
};

export const useAgentRunsStore = create<AgentRunsStore>((set, get) => ({
  ...initialState,

  fetch: async (params) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.get<AgentRun[]>("/transfer-runs", {
        runner_type: "agent",
        ...params,
      });
      set({ data: res.data ?? [], meta: res.meta ?? null, loading: false });
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  remove: async (id) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.delete(`/transfer-runs/${id}`);
      if (res.success) {
        const { data, selectedItem } = get();
        set({
          data: data.filter((d) => d.id !== id),
          selectedItem: selectedItem?.id === id ? null : selectedItem,
          loading: false,
        });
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
