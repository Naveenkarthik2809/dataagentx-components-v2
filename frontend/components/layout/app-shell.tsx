"use client";

import { createContext, useContext, useCallback, useState } from "react";
import { SideNav } from "@/components/layout/side-nav";
import { TopBar } from "@/components/layout/top-bar";
import { AICopilotDrawer } from "@/components/layout/ai-copilot-drawer";
import { SkipNav } from "@/components/ui/skip-nav";
import { getStorageItem } from "@/lib/storage";
import { z } from "zod";

const COPILOT_STORAGE_KEY = "dataagentx-copilot-collapsed";

type CopilotContextType = {
  collapsed: boolean;
  toggle: () => void;
};

const CopilotContext = createContext<CopilotContextType>({
  collapsed: false,
  toggle: () => {},
});

export const useCopilotState = () => useContext(CopilotContext);

/**
 * Three-column fixed layout shell for all authenticated pages.
 *
 * - SideNav: fixed left (--sidenav-width)
 * - TopBar: fixed top (--topbar-height)
 * - Main content: fluid center with overflow-y-auto
 * - AI Copilot Drawer: fixed right (collapses to 3rem)
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const [copilotCollapsed, setCopilotCollapsed] = useState(() =>
    getStorageItem(COPILOT_STORAGE_KEY, z.boolean(), true),
  );

  const toggleCopilot = useCallback(() => {
    setCopilotCollapsed((prev) => !prev);
  }, []);

  const rightOffset = copilotCollapsed ? "3rem" : "var(--copilot-width)";

  return (
    <CopilotContext.Provider
      value={{ collapsed: copilotCollapsed, toggle: toggleCopilot }}
    >
      <div className="h-screen overflow-hidden bg-surface">
        <SkipNav />
        <SideNav />
        <TopBar />
        <main
          id="main-content"
          className="fixed left-[var(--sidenav-width)] top-[var(--topbar-height)] bottom-0 overflow-y-auto bg-surface p-[var(--content-padding)] transition-[right] duration-200"
          style={{ right: rightOffset }}
        >
          {children}
        </main>
        <AICopilotDrawer />
      </div>
    </CopilotContext.Provider>
  );
}
