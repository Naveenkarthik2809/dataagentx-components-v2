/**
 * Create/Edit Project Store — Manages the Project sidebar open/close state
 * and optionally holds a project for editing.
 */

import { create } from "zustand";
import type { Project } from "@/lib/mock/generators";

export interface CreateProjectState {
  isOpen: boolean;
  editingProject: Project | null;
}

export interface CreateProjectActions {
  open: () => void;
  openEdit: (project: Project) => void;
  close: () => void;
  toggle: () => void;
}

export const useCreateProjectStore = create<CreateProjectState & CreateProjectActions>(
  (set) => ({
    isOpen: false,
    editingProject: null,
    open: () => set({ isOpen: true, editingProject: null }),
    openEdit: (project) => set({ isOpen: true, editingProject: project }),
    close: () => set({ isOpen: false, editingProject: null }),
    toggle: () =>
      set((s) => ({
        isOpen: !s.isOpen,
        editingProject: s.isOpen ? null : s.editingProject,
      })),
  })
);
