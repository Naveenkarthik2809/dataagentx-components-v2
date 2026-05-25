"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { Icon } from "@/components/ui/icon";
import { useSidebarCollapseStore } from "@/stores/sidebar-collapse-store";

export function PipelineSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const collapsed = useSidebarCollapseStore((s) => s.isCollapsed("pipelines"));
  const toggleCollapse = useSidebarCollapseStore((s) => s.toggle);
  const resetSection = useSidebarCollapseStore((s) => s.resetSection);

  useEffect(() => {
    resetSection("pipelines");
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const navItems = [
    { label: "Dashboard", icon: "dashboard", href: "/pipelines/dashboard" },
    { label: "Scheduling", icon: "schedule", href: "/pipelines/scheduling" },
    { label: "Run History", icon: "history", href: "/pipelines/run-history" },
  ];

  const isActive = (href: string) => pathname.startsWith(href);

  const handleNewPipeline = () => {
    router.push("/pipelines/builder?mode=onboarding");
  };

  const handleMenuToggle = () => {
    router.push("/overview/dashboard");
  };

  return (
    <aside
      className={`fixed top-0 left-0 bottom-0 z-40 flex flex-col bg-sidenav-bg border-r border-sidenav-border transition-all duration-200 ease-in-out overflow-hidden ${
        collapsed ? "w-[var(--sidenav-collapsed-width)]" : "w-[var(--sidenav-width)]"
      }`}
    >
      {/* Top bar — back button */}
      <div className={`flex items-center h-[var(--topbar-height)] shrink-0 border-b border-sidenav-border ${collapsed ? "justify-center px-2" : "px-4 gap-2"}`}>
        <button
          type="button"
          onClick={handleMenuToggle}
          className="flex items-center gap-2 text-[13px] font-medium text-sidenav-text-muted hover:text-sidenav-text transition-colors"
          title="Back to main menu"
          aria-label="Back to main menu"
        >
          <Icon name={collapsed ? "menu" : "menu_open"} size={18} />
          {!collapsed && <span>Back</span>}
        </button>
      </div>

      {/* Branding block */}
      <div className={`border-b border-sidenav-border ${collapsed ? "px-2 py-4 flex flex-col items-center" : "px-4 pt-5 pb-4"}`}>
        {!collapsed && (
          <>
            <div className="flex items-center gap-3 mb-4">
              <span className="flex items-center justify-center w-9 h-9 bg-sidenav-bg-active/12 text-sidenav-bg-active rounded-lg">
                <Icon name="conversion_path" size={20} />
              </span>
              <div className="min-w-0">
                <h2 className="text-[15px] font-bold font-headline text-sidenav-text tracking-tight leading-snug truncate">
                  Pipeline Studio
                </h2>
                <p className="text-xs text-sidenav-text-muted leading-tight mt-0.5">
                  Data Pipeline Management
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleNewPipeline}
              className="w-full bg-sidenav-bg-active text-white font-label font-medium text-xs rounded-lg py-2 hover:opacity-90 transition-opacity flex items-center justify-center gap-1.5"
            >
              <Icon name="add" size={14} />
              New Project
            </button>
          </>
        )}
        {collapsed && (
          <button
            type="button"
            onClick={handleNewPipeline}
            className="w-8 h-8 bg-sidenav-bg-active text-white flex items-center justify-center rounded-lg hover:opacity-90 transition-opacity"
            title="New Project"
          >
            <Icon name="add" size={14} />
          </button>
        )}
      </div>

      {/* Nav items */}
      <nav className="flex-1 flex flex-col gap-0.5 px-2 pt-2" aria-label="Pipelines navigation">
        {navItems.map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              title={collapsed ? item.label : undefined}
              className={`px-3 py-1.5 flex items-center gap-2.5 text-[13px] font-medium rounded-md transition-colors ${
                collapsed ? "justify-center" : ""
              } ${
                active
                  ? "bg-sidenav-bg-active text-white"
                  : "text-sidenav-text-muted hover:bg-sidenav-bg-hover hover:text-sidenav-text"
              }`}
            >
              <Icon name={item.icon} size={16} filled={active} />
              {!collapsed && item.label}
            </Link>
          );
        })}
      </nav>

      {/* Collapse toggle */}
      <div className="border-t border-sidenav-border p-2">
        <button
          type="button"
          onClick={() => toggleCollapse("pipelines")}
          className="w-full py-1.5 flex items-center justify-center text-sidenav-text-muted hover:text-sidenav-text transition-colors rounded-md"
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          <Icon
            name={collapsed ? "chevron_right" : "chevron_left"}
            size={16}
          />
        </button>
      </div>
    </aside>
  );
}
