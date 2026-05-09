/**
 * Projects Store — Manages the Projects list page state including
 * project data, filters, search, pagination, active tab, and resource drawer.
 */

import { create } from "zustand";
import { mockClient } from "@/lib/api/mock-client";
import {
  projects as seedProjects,
  type Project,
  type ProjectDetailTab,
  type ResourceDrawerItem,
} from "@/lib/mock/generators";
import type { BaseStoreState, BaseStoreActions } from "./types";

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface ProjectsState extends BaseStoreState<Project> {
  filters: {
    status: string;
    owner: string;
    environment: string;
  };
  searchQuery: string;
  sortBy: "lastUpdated" | "nameAsc" | "nameDesc" | "mostResources";
  page: number;
  pageSize: number;
  activeTab: ProjectDetailTab;
  drawerItem: ResourceDrawerItem | null;
}

export interface ProjectsActions extends BaseStoreActions<Project> {
  setFilter: (key: keyof ProjectsState["filters"], value: string) => void;
  setSearchQuery: (query: string) => void;
  setSortBy: (sort: ProjectsState["sortBy"]) => void;
  setPage: (page: number) => void;
  setPageSize: (size: number) => void;
  setActiveTab: (tab: ProjectDetailTab) => void;
  openDrawer: (item: ResourceDrawerItem) => void;
  closeDrawer: () => void;
  archiveProject: (id: string) => Promise<void>;
}

// ── Initial State ───────────────────────────────────────────────────────────

const initialState: ProjectsState = {
  data: [...seedProjects],
  loading: false,
  error: null,
  selectedItem: null,
  meta: null,
  filters: {
    status: "all",
    owner: "all",
    environment: "all",
  },
  searchQuery: "",
  sortBy: "lastUpdated",
  page: 1,
  pageSize: 10,
  activeTab: "overview",
  drawerItem: null,
};

// ── Store ───────────────────────────────────────────────────────────────────

export const useProjectsStore = create<ProjectsState & ProjectsActions>(
  (set, get) => ({
    ...initialState,

    // ── BaseStoreActions ──────────────────────────────────────────────────

    fetch: async (params) => {
      set({ loading: true, error: null });
      try {
        const res = await mockClient.get<Project[]>("/projects", params);
        set({ data: res.data, meta: res.meta ?? null, loading: false });
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    create: async (item) => {
      set({ loading: true, error: null });
      try {
        const res = await mockClient.post<Project>("/projects", item);
        if (res.success)
          set((s) => ({ data: [...s.data, res.data], loading: false }));
        else set({ error: res.message, loading: false });
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    update: async (id, item) => {
      set({ loading: true, error: null });
      try {
        const res = await mockClient.put<Project>(`/projects/${id}`, item);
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
      await mockClient.delete(`/projects/${id}`);
      set({
        data: data.filter((d) => d.id !== id),
        selectedItem: selectedItem?.id === id ? null : selectedItem,
      });
    },

    setSelected: (item) => set({ selectedItem: item }),

    reset: () => set({ ...initialState, data: [...seedProjects] }),

    // ── ProjectsActions ──────────────────────────────────────────────────

    setFilter: (key, value) =>
      set((s) => ({
        filters: { ...s.filters, [key]: value },
        page: 1,
      })),

    setSearchQuery: (query) => set({ searchQuery: query, page: 1 }),

    setSortBy: (sort) => set({ sortBy: sort }),

    setPage: (page) => set({ page }),

    setPageSize: (size) => set({ pageSize: size, page: 1 }),

    setActiveTab: (tab) => set({ activeTab: tab }),

    openDrawer: (item) => set({ drawerItem: item }),

    closeDrawer: () => set({ drawerItem: null }),

    archiveProject: async (id) => {
      set({ loading: true, error: null });
      try {
        await mockClient.put<Project>(`/projects/${id}`, { status: "Archived" });
        set((s) => ({
          data: s.data.map((d) =>
            d.id === id ? { ...d, status: "Archived" as const } : d
          ),
          loading: false,
        }));
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },
  })
);
