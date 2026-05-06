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

  // Reset to expanded when entering the pipelines section
  useEffect(() => {
    resetSection("pipelines");
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const navItems = [
    { label: "Dashboard", icon: "dashboard", href: "/pipelines/dashboard" },
    { label: "Scheduling", icon: "schedule", href: "/pipelines/scheduling" },
  ];

  const isActive = (href: string) => pathname.startsWith(href);

  const handleNewPipeline = () => {
    router.push("/pipelines/builder");
  };

  return (
    <aside
      className={`fixed top-0 left-0 bottom-0 z-40 flex flex-col bg-surface-container-lowest border-r border-outline-variant shadow-brutalist transition-all duration-200 ease-in-out overflow-hidden ${
        collapsed ? "w-[56px]" : "w-[var(--sidenav-width)]"
      }`}
    >
      {/* App brand — matches main sidebar */}
      <div className={`flex items-center gap-2 h-[var(--topbar-height)] shrink-0 border-b border-outline-variant/30 ${collapsed ? "justify-center px-2" : "px-4"}`}>
        <Icon name="hub" className="text-primary shrink-0" size={24} />
        {!collapsed && (
          <span className="font-headline text-[length:var(--text-headline-md)] font-bold text-on-surface truncate">DataAgentX</span>
        )}
      </div>

      {/* Back */}
      <div className={`py-2 border-b border-outline-variant/30 shrink-0 ${collapsed ? "px-2" : "px-4"}`}>
        <button
          type="button"
          onClick={() => router.push("/overview/dashboard")}
          className={`flex items-center gap-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-primary transition-colors ${collapsed ? "justify-center" : ""}`}
          title={collapsed ? "Back" : undefined}
        >
          <Icon name="arrow_back" size={16} />
          {!collapsed && "Back"}
        </button>
      </div>

      {/* Branding block */}
      <div className={`border-b border-outline-variant/30 ${collapsed ? "px-2 py-4 flex flex-col items-center" : "px-6 py-6"}`}>
        <div className={`bg-primary text-on-primary flex items-center justify-center font-headline font-bold ${collapsed ? "w-10 h-10 text-sm" : "w-12 h-12 text-xl mb-4"}`}>
          PL
        </div>
        {!collapsed && (
          <>
            <h2 className="text-lg font-bold font-headline text-on-surface tracking-tight">
              Pipelines
            </h2>
            <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mt-1">
              Data Integration Hub
            </p>
            <button
              type="button"
              onClick={handleNewPipeline}
              className="mt-6 w-full bg-primary text-on-primary font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest py-3 hover:opacity-90 transition-opacity flex items-center justify-center gap-2"
            >
              <Icon name="add" size={18} />
              New Pipeline
            </button>
          </>
        )}
        {collapsed && (
          <button
            type="button"
            onClick={handleNewPipeline}
            className="mt-3 w-10 h-10 bg-primary text-on-primary flex items-center justify-center hover:opacity-90 transition-opacity"
            title="New Pipeline"
          >
            <Icon name="add" size={18} />
          </button>
        )}
      </div>

      {/* Nav items */}
      <nav className="flex-1 flex flex-col gap-1 px-2 pt-4" aria-label="Pipelines navigation">
        {navItems.map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              title={collapsed ? item.label : undefined}
              className={`py-3 flex items-center gap-3 font-label font-semibold text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
                collapsed ? "px-2 justify-center" : "px-4"
              } ${
                active
                  ? "bg-surface-container-low text-primary border-l-4 border-primary"
                  : "text-on-surface hover:bg-surface-container-low border-l-4 border-transparent"
              }`}
            >
              <Icon name={item.icon} size={20} filled={active} />
              {!collapsed && item.label}
            </Link>
          );
        })}
      </nav>

      {/* Bottom links */}
      <div className="mt-auto border-t border-outline-variant/30 p-2">
        <Link
          href="/pipelines/builder"
          title={collapsed ? "Builder" : undefined}
          className={`text-on-surface py-3 flex items-center gap-3 font-label font-semibold text-[length:var(--text-label-sm)] uppercase tracking-widest hover:bg-surface-container-low transition-colors ${
            collapsed ? "px-2 justify-center" : "px-4"
          }`}
        >
          <Icon name="build" size={20} />
          {!collapsed && "Builder"}
        </Link>
      </div>

      <div className="border-t border-outline-variant/30 p-2">
        <button
          type="button"
          onClick={() => toggleCollapse("pipelines")}
          className="w-full py-2 flex items-center justify-center font-label text-[length:var(--text-label-sm)] text-on-surface-variant hover:text-primary transition-colors"
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          <Icon
            name={collapsed ? "chevron_right" : "chevron_left"}
            size={20}
          />
        </button>
      </div>
    </aside>
  );
}
