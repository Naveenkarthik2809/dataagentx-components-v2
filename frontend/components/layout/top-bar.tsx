"use client";

import { usePathname } from "next/navigation";
import { useSideNavState } from "@/components/layout/app-shell";
import { navigationItems } from "@/lib/navigation";
import { SearchBar } from "@/components/layout/search-bar";
import { WorkspaceSwitcher } from "@/components/layout/workspace-switcher";

export function TopBar() {
  const pathname = usePathname();
  const { collapsed: sideNavCollapsed } = useSideNavState();

  // Find active section label
  const activeSection = navigationItems.find((item) =>
    pathname.startsWith(`/${item.section}`),
  );

  const leftOffset = sideNavCollapsed
    ? "var(--sidenav-collapsed-width)"
    : "var(--sidenav-width)";

  return (
    <header
      className="fixed top-0 right-0 z-30 h-[var(--topbar-height)] flex items-center justify-between px-6 border-b border-outline-variant transition-[left] duration-200"
      style={{
        left: leftOffset,
        backgroundColor: `color-mix(in srgb, var(--color-surface-container-lowest) calc(var(--glass-bg-opacity) * 100%), transparent)`,
        backdropFilter: `blur(var(--glass-blur))`,
        WebkitBackdropFilter: `blur(var(--glass-blur))`,
      }}
    >
      {/* Left: section label */}
      <div className="flex items-center overflow-hidden shrink-0">
        <span className="font-headline font-bold text-on-surface whitespace-nowrap">
          {activeSection?.label ?? "DataAgentX"}
        </span>
      </div>

      {/* Center: search bar */}
      <div className="flex-1 flex justify-center px-4">
        <SearchBar />
      </div>

      {/* Right: workspace switcher */}
      <div className="shrink-0">
        <WorkspaceSwitcher />
      </div>
    </header>
  );
}
