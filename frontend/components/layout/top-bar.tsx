"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { useSideNavState } from "@/components/layout/app-shell";
import { navigationItems } from "@/lib/navigation";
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

  // Find active section and page from navigation config
  const segments = pathname.split("/").filter(Boolean);
  const activeSection = navigationItems.find((item) => item.section === segments[0]);
  const activePage = activeSection?.children?.find((child) => child.href === pathname);

  const leftOffset = sideNavHidden
    ? (sidebarCollapsed ? "56px" : "var(--sidenav-width)")
    : sideNavCollapsed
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
      {/* Left: breadcrumb + page title */}
      <div className="flex items-center gap-4 overflow-hidden shrink-0">
        <div className="flex flex-col justify-center">
          {/* Breadcrumb trail */}
          {activeSection && (
            <nav aria-label="Breadcrumb">
              <ol className="flex items-center gap-1 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant leading-tight">
                <li>
                  <Link href={activeSection.href} className="hover:text-primary transition-colors">
                    {activeSection.label}
                  </Link>
                </li>
                {activePage && (
                  <>
                    <li aria-hidden="true" className="select-none">/</li>
                    <li className="text-on-surface">{activePage.label}</li>
                  </>
                )}
              </ol>
            </nav>
          )}
          {/* Page title */}
          <span className="font-headline font-bold text-on-surface whitespace-nowrap text-[length:var(--text-title-lg)] leading-tight">
            {activePage?.label ?? activeSection?.label ?? "DataAgentX"}
          </span>
        </div>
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
