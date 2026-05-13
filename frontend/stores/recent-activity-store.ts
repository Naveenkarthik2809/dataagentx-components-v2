import { create } from "zustand";
import { apiClient } from "@/lib/api/client";
import type { StatusType } from "@/components/ui/status-badge";

export interface RecentActivity {
  id: string;
  type: "pipeline" | "semantic-model" | "domain-model";
  title: string;
  description: string;
  icon: string;
  status: StatusType;
  updatedAt: string;
  href: string;
  tag: string;
}

interface RecentActivityState {
  data: RecentActivity[];
  loading: boolean;
  error: string | null;
}

interface RecentActivityActions {
  fetch: () => Promise<void>;
  reset: () => void;
}

const initialState: RecentActivityState = {
  data: [],
  loading: false,
  error: null,
};

export const useRecentActivityStore = create<
  RecentActivityState & RecentActivityActions
>((set) => ({
  ...initialState,

  fetch: async () => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.get<RecentActivity[]>("/recent-activity");
      set({ data: Array.isArray(res.data) ? res.data : [], loading: false });
    } catch (e) {
      set({ error: (e as Error).message, loading: false, data: [] });
    }
  },

  reset: () => set({ ...initialState }),
}));
