/**
 * Create Project Store — Manages the Create Project sidebar open/close state.
 */

import { create } from "zustand";

export interface CreateProjectState {
  isOpen: boolean;
}

export interface CreateProjectActions {
  open: () => void;
  close: () => void;
  toggle: () => void;
}

export const useCreateProjectStore = create<CreateProjectState & CreateProjectActions>(
  (set) => ({
    isOpen: false,
    open: () => set({ isOpen: true }),
    close: () => set({ isOpen: false }),
    toggle: () => set((s) => ({ isOpen: !s.isOpen })),
  })
);
