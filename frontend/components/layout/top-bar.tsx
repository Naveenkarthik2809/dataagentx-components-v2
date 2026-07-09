"use client";

import { usePathname } from "next/navigation";
import { useSideNavState } from "@/components/layout/app-shell";
import { SearchBar } from "@/components/layout/search-bar";
import { WorkspaceSwitcher } from "@/components/layout/workspace-switcher";
import { useSidebarCollapseStore } from "@/stores/sidebar-collapse-store";

export function TopBar() {
  const pathname = usePathname();
  const { collapsed: sideNavCollapsed, hidden: sideNavHidden } = useSideNavState();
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

  const leftOffset = sideNavHidden
    ? (sidebarCollapsed ? "56px" : "var(--sidenav-width)")
    : sideNavCollapsed
      ? "var(--sidenav-collapsed-width)"
      : "var(--sidenav-width)";

  return (
    <header
      className="fixed top-0 right-0 z-30 h-[var(--topbar-height)] flex items-center px-5 bg-surface-container-lowest/80 backdrop-blur-[12px] border-b border-outline/40 transition-[left] duration-200"
      style={{
        left: leftOffset,
      }}
    >
      {/* Spacer left */}
      <div className="flex-1" />

      {/* Center: search bar */}
      <div className="flex-1 flex justify-center max-w-md">
        <SearchBar />
      </div>

      {/* Right: workspace switcher */}
      <div className="flex-1 flex justify-end">
        <WorkspaceSwitcher />
      </div>
    </header>
  );
}
