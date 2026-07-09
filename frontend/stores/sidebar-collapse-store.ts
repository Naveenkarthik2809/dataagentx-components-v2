/**
 * Per-route sidebar collapse state.
 *
 * Each section (pipelines, domain-models, semantic) manages its own
 * collapse state independently. When a user navigates to a section,
 * the sidebar starts expanded. Collapsing on one page does NOT affect
 * another page's sidebar.
 */

import { create } from "zustand";

type SidebarSection = "pipelines" | "domain-models" | "semantic";

interface SidebarCollapseState {
  /** Per-section collapsed state — defaults to expanded (false) */
  collapsedMap: Record<SidebarSection, boolean>;

  /** Get collapsed state for a section */
  isCollapsed: (section: SidebarSection) => boolean;

  /** Toggle collapsed state for a specific section */
  toggle: (section: SidebarSection) => void;

  /** Explicitly set collapsed state for a section */
  setCollapsed: (section: SidebarSection, collapsed: boolean) => void;

  /** Reset a section to expanded (called on route enter) */
  resetSection: (section: SidebarSection) => void;
}

export const useSidebarCollapseStore = create<SidebarCollapseState>((set, get) => ({
  collapsedMap: {
    pipelines: false,
    "domain-models": false,
    semantic: false,
  },

  isCollapsed: (section) => get().collapsedMap[section] ?? false,

  toggle: (section) =>
    set((state) => ({
      collapsedMap: {
        ...state.collapsedMap,
        [section]: !state.collapsedMap[section],
      },
    })),

  setCollapsed: (section, collapsed) =>
    set((state) => ({
      collapsedMap: {
        ...state.collapsedMap,
        [section]: collapsed,
      },
    })),

  resetSection: (section) =>
    set((state) => ({
      collapsedMap: {
        ...state.collapsedMap,
        [section]: false,
      },
    })),
}));
