/**
 * Project Navigator Store — Manages the Project Navigator drawer state
 * including open/closed, search, group expansion, and item highlighting.
 */

import { create } from "zustand";

// ── Constants ───────────────────────────────────────────────────────────────

const DEFAULT_EXPANDED_GROUPS = new Set([
  "nav-proj-healthcare",
  "nav-proj-finance",
  "nav-proj-supply",
  "nav-proj-cdp",
  "nav-proj-secops",
]);

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface ProjectNavigatorState {
  isOpen: boolean;
  searchQuery: string;
  expandedGroups: Set<string>;
  highlightedItemId: string | null;
  expandedPipelineId: string | null;
}

export interface ProjectNavigatorActions {
  open: () => void;
  close: () => void;
  toggle: () => void;
  setSearchQuery: (query: string) => void;
  toggleGroup: (groupId: string) => void;
  setHighlightedItem: (itemId: string | null) => void;
  setExpandedPipeline: (pipelineId: string | null) => void;
  reset: () => void;
}

// ── Initial State ───────────────────────────────────────────────────────────

const initialState: ProjectNavigatorState = {
  isOpen: false,
  searchQuery: "",
  expandedGroups: new Set(DEFAULT_EXPANDED_GROUPS),
  highlightedItemId: null,
  expandedPipelineId: null,
};

// ── Store ───────────────────────────────────────────────────────────────────

export const useProjectNavigatorStore = create<
  ProjectNavigatorState & ProjectNavigatorActions
>((set) => ({
  ...initialState,

  open: () => set({ isOpen: true }),

  close: () => set({ isOpen: false }),

  toggle: () => set((s) => ({ isOpen: !s.isOpen })),

  setSearchQuery: (query) => set({ searchQuery: query }),

  toggleGroup: (groupId) =>
    set((s) => {
      const next = new Set(s.expandedGroups);
      if (next.has(groupId)) {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }
      return { expandedGroups: next };
    }),

  setHighlightedItem: (itemId) => set({ highlightedItemId: itemId }),

  setExpandedPipeline: (pipelineId) => set({ expandedPipelineId: pipelineId }),

  reset: () => set({ ...initialState, expandedGroups: new Set(DEFAULT_EXPANDED_GROUPS) }),
}));
