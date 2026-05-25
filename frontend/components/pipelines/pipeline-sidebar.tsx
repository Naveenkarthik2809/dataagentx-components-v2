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
      className={`fixed top-0 left-0 bottom-0 z-40 flex flex-col bg-surface-container-lowest border-r border-outline/40 transition-all duration-200 ease-in-out overflow-hidden ${
        collapsed ? "w-[var(--sidenav-collapsed-width)]" : "w-[var(--sidenav-width)]"
      }`}
    >
      {/* Brand header */}
      <div className={`flex items-center h-[var(--topbar-height)] shrink-0 border-b border-outline/40 ${collapsed ? "justify-center px-2" : "px-3 gap-2.5"}`}>
        <button
          type="button"
          onClick={handleMenuToggle}
          className="flex items-center justify-center w-7 h-7 rounded-md text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low transition-colors shrink-0"
          title="Back to main menu"
          aria-label="Back to main menu"
        >
          <Icon name={collapsed ? "menu" : "menu_open"} size={18} />
        </button>
        {!collapsed && (
          <span className="font-headline text-sm font-semibold text-on-surface truncate tracking-tight">
            Pipeline Studio
          </span>
        )}
      </div>

      {/* New Project CTA */}
      <div className={`border-b border-outline/40 ${collapsed ? "px-2 py-3 flex flex-col items-center" : "px-3 py-3"}`}>
        {!collapsed && (
          <button
            type="button"
            onClick={handleNewPipeline}
            className="w-full bg-on-surface text-surface text-xs font-medium py-2 rounded-md hover:bg-on-surface/90 transition-colors flex items-center justify-center gap-1.5"
          >
            <Icon name="add" size={14} />
            New Project
          </button>
        )}
        {collapsed && (
          <button
            type="button"
            onClick={handleNewPipeline}
            className="w-8 h-8 bg-on-surface text-surface flex items-center justify-center rounded-md hover:bg-on-surface/90 transition-colors"
            title="New Project"
          >
            <Icon name="add" size={14} />
          </button>
        )}
      </div>

      {/* Nav items */}
      <nav className="flex-1 flex flex-col gap-0.5 px-2 pt-3" aria-label="Pipelines navigation">
        {navItems.map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              title={collapsed ? item.label : undefined}
              className={`py-2 flex items-center gap-2.5 text-xs font-medium rounded-md transition-colors ${
                collapsed ? "px-2 justify-center" : "px-3"
              } ${
                active
                  ? "bg-surface-container-low text-on-surface font-semibold"
                  : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low/60"
              }`}
            >
              <Icon name={item.icon} size={16} filled={active} />
              {!collapsed && item.label}
            </Link>
          );
        })}
      </nav>

      {/* Collapse toggle */}
      <div className="border-t border-outline/40 p-2">
        <button
          type="button"
          onClick={() => toggleCollapse("pipelines")}
          className="w-full py-1.5 flex items-center justify-center text-on-surface-variant/60 hover:text-on-surface transition-colors rounded"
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
