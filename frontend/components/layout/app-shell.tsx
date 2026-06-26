"use client";

import { createContext, useContext, useCallback, useEffect, useMemo, useState } from "react";
import { SideNav } from "@/components/layout/side-nav";
import { TopBar } from "@/components/layout/top-bar";
import { AICopilotDrawer } from "@/components/layout/ai-copilot-drawer";
import { ProjectNavigatorDrawer } from "@/components/project-navigator/project-navigator-drawer";
import { useProjectNavigatorStore } from "@/stores/project-navigator-store";
import { useCreateProjectStore } from "@/stores/create-project-store";
import { CreateProjectSidebar } from "@/components/projects/create-project-sidebar";
import { SkipNav } from "@/components/ui/skip-nav";
import { getStorageItem, setStorageItem } from "@/lib/storage";
import { useSidebarCollapseStore } from "@/stores/sidebar-collapse-store";
import { usePipelineCanvasModeStore } from "@/stores/pipeline-canvas-mode-store";
import { usePathname } from "next/navigation";
import { useWorkspaceSync } from "@/hooks/use-workspace-sync";
import { z } from "zod";

const COPILOT_STORAGE_KEY = "dataagentx-copilot-collapsed";
const SIDENAV_STORAGE_KEY = "dataagentx-sidenav-collapsed";

type CopilotContextType = {
  collapsed: boolean;
  toggle: () => void;
};

const CopilotContext = createContext<CopilotContextType>({
  collapsed: false,
  toggle: () => {},
});

export const useCopilotState = () => useContext(CopilotContext);

type SideNavContextType = {
  collapsed: boolean;
  toggle: () => void;
  hidden: boolean;
  setHidden: (hidden: boolean) => void;
};

const SideNavContext = createContext<SideNavContextType>({
  collapsed: false,
  toggle: () => {},
  hidden: false,
  setHidden: () => {},
});

export const useSideNavState = () => useContext(SideNavContext);

/**
 * Three-column fixed layout shell for all authenticated pages.
 *
 * - SideNav: fixed left (--sidenav-width / --sidenav-collapsed-width)
 * - TopBar: fixed top (--topbar-height)
 * - Main content: fluid center with overflow-y-auto
 * - AI Copilot Drawer: fixed right (collapses to 3rem)
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  // Keep workspace list fresh on tab focus / periodic poll
  useWorkspaceSync();

  const [copilotCollapsed, setCopilotCollapsed] = useState(() =>
    getStorageItem(COPILOT_STORAGE_KEY, z.boolean(), true),
  );

  const [sideNavCollapsed, setSideNavCollapsed] = useState(false);
  const [sideNavHidden, setSideNavHidden] = useState(false);

  // Sync with localStorage / mobile after first mount to avoid hydration mismatch
  useEffect(() => {
    if (window.innerWidth < 768) {
      setSideNavCollapsed(true);
    } else {
      setSideNavCollapsed(getStorageItem(SIDENAV_STORAGE_KEY, z.boolean(), false));
    }
  }, []);

  const navigatorIsOpen = useProjectNavigatorStore((s) => s.isOpen);
  const createProjectIsOpen = useCreateProjectStore((s) => s.isOpen);

  // Mutual exclusivity: when Project Navigator opens, collapse the Copilot and close Create Project sidebar
  useEffect(() => {
    if (navigatorIsOpen) {
      setCopilotCollapsed(true);
      useCreateProjectStore.getState().close();
    }
  }, [navigatorIsOpen]);

  // Mutual exclusivity: when Create Project sidebar opens, collapse the Copilot and close Navigator
  useEffect(() => {
    if (createProjectIsOpen) {
      setCopilotCollapsed(true);
      useProjectNavigatorStore.getState().close();
    }
  }, [createProjectIsOpen]);

  const toggleCopilot = useCallback(() => {
    setCopilotCollapsed((prev) => {
      const willOpen = prev; // prev is collapsed, so if true we're opening
      if (willOpen) {
        useProjectNavigatorStore.getState().close();
        useCreateProjectStore.getState().close();
      }
      return !prev;
    });
  }, []);

  const toggleSideNav = useCallback(() => {
    setSideNavCollapsed((prev) => {
      const next = !prev;
      setStorageItem(SIDENAV_STORAGE_KEY, next);
      return next;
    });
  }, []);

  const isCanvasMode = usePipelineCanvasModeStore((s) => s.isCanvasMode);

  const rightOffset = isCanvasMode ? "0px" : (copilotCollapsed && !navigatorIsOpen && !createProjectIsOpen ? "3rem" : "var(--copilot-width)");
  const pathname = usePathname();
  const activeSidebarSection = pathname.startsWith("/pipelines")
    ? "pipelines"
    : pathname.startsWith("/models/domain-models")
      ? "domain-models"
      : pathname.startsWith("/models/semantic")
        ? "semantic"
        : null;
  const sidebarCollapsed = useSidebarCollapseStore((s) =>
    activeSidebarSection ? s.isCollapsed(activeSidebarSection) : false,
  );
  const leftOffset = isCanvasMode
    ? "0px"
    : sideNavHidden
      ? (sidebarCollapsed ? "56px" : "var(--sidenav-width)")
      : sideNavCollapsed
        ? "var(--sidenav-collapsed-width)"
        : "var(--sidenav-width)";

  const sideNavContextValue = useMemo(
    () => ({ collapsed: sideNavCollapsed, toggle: toggleSideNav, hidden: sideNavHidden, setHidden: setSideNavHidden }),
    [sideNavCollapsed, toggleSideNav, sideNavHidden],
  );

  return (
    <SideNavContext.Provider
      value={sideNavContextValue}
    >
      <CopilotContext.Provider
        value={{ collapsed: copilotCollapsed, toggle: toggleCopilot }}
      >
        <div className="h-screen overflow-hidden bg-surface relative">
          {/* Animated gradient orbs — global app background */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden z-0">
            <div
              className="absolute -top-48 -right-48 w-[36rem] h-[36rem] rounded-full blur-[100px] opacity-50"
              style={{ animation: "floatOrb1 24s ease-in-out infinite", background: "var(--orb-color-1, rgba(99,102,241,0.12))" }}
            />
            <div
              className="absolute -bottom-32 -left-32 w-[30rem] h-[30rem] rounded-full blur-[100px] opacity-50"
              style={{ animation: "floatOrb2 30s ease-in-out infinite", background: "var(--orb-color-2, rgba(129,140,248,0.08))" }}
            />
            <div
              className="absolute top-[35%] right-[10%] w-[24rem] h-[24rem] rounded-full blur-[100px] opacity-50"
              style={{ animation: "floatOrb3 20s ease-in-out infinite", background: "var(--orb-color-3, rgba(165,180,252,0.06))" }}
            />
          </div>
          <SkipNav />
          {!sideNavHidden && !isCanvasMode && <SideNav />}
          {!isCanvasMode && <TopBar />}
          <main
            id="main-content"
            className={`fixed bottom-0 bg-transparent transition-[left,right] duration-200 z-[1] ${
              isCanvasMode
                ? "top-0 overflow-hidden"
                : "top-[var(--topbar-height)] overflow-y-auto px-[var(--content-padding)] pb-[var(--content-padding)]"
            }`}
            style={{ left: leftOffset, right: rightOffset }}
          >
            {children}
          </main>
          {!isCanvasMode && <AICopilotDrawer />}
          {!isCanvasMode && <ProjectNavigatorDrawer />}
          {!isCanvasMode && <CreateProjectSidebar />}
        </div>
      </CopilotContext.Provider>
    </SideNavContext.Provider>
  );
}
