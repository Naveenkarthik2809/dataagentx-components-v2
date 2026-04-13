"use client";

import { SideNav } from "@/components/layout/side-nav";
import { TopBar } from "@/components/layout/top-bar";
import { AICopilotDrawer } from "@/components/layout/ai-copilot-drawer";
import { SkipNav } from "@/components/ui/skip-nav";

/**
 * Three-column fixed layout shell for all authenticated pages.
 *
 * - SideNav: fixed left (--sidenav-width)
 * - TopBar: fixed top (--topbar-height)
 * - Main content: fluid center with overflow-y-auto
 * - AI Copilot Drawer: fixed right (--copilot-width)
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="h-screen overflow-hidden bg-surface">
      <SkipNav />
      <SideNav />
      <TopBar />
      <main
        id="main-content"
        className="fixed left-[var(--sidenav-width)] right-[var(--copilot-width)] top-[var(--topbar-height)] bottom-0 overflow-y-auto bg-surface p-[var(--content-padding)]"
      >
        {children}
      </main>
      <AICopilotDrawer />
    </div>
  );
}
