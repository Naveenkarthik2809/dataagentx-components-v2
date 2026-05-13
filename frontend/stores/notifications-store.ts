/**
 * Notifications Store — CRUD operations for user notifications.
 */

import { create } from "zustand";
import { apiClient } from "@/lib/api/client";
import type { BaseStoreState, BaseStoreActions } from "./types";

export interface Notification {
  id: string;
  title: string;
  message: string;
  type: "info" | "warning" | "error" | "success";
  read: boolean;
  createdAt: string;
  [key: string]: unknown;
}

export interface NotificationsActions extends BaseStoreActions<Notification> {
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
}

const initialState: BaseStoreState<Notification> = {
  data: [],
  loading: false,
  error: null,
  selectedItem: null,
  meta: null,
};

export const useNotificationsStore = create<BaseStoreState<Notification> & NotificationsActions>(
  (set, get) => ({
    ...initialState,

    fetch: async (params) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.get<Notification[]>("/notifications", params);
        set({ data: res.data ?? [], meta: res.meta ?? null, loading: false });
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    create: async (item) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.post<Notification>("/notifications", item);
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
        const res = await apiClient.put<Notification>(`/notifications/${id}`, item);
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
        const res = await apiClient.delete(`/notifications/${id}`);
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

    markRead: async (id) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.put<Notification>(`/notifications/${id}/mark-read`, {});
        if (res.success) {
          set((s) => ({
            data: s.data.map((d) => (d.id === id ? { ...d, read: true } : d)),
            loading: false,
          }));
        } else {
          set({ error: res.message, loading: false });
        }
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    markAllRead: async () => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.put("/notifications/mark-all-read", {});
        if (res.success) {
          set((s) => ({
            data: s.data.map((d) => ({ ...d, read: true })),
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
