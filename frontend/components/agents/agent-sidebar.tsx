"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";

interface CreateAction {
  label: string;
  href: string;
}

const createActions: Record<string, CreateAction> = {
  "/agents/library": { label: "New Agent", href: "/agents/builder" },
  "/agents/prompts": { label: "New Prompt", href: "/agents/prompt-designer" },
  "/agents/tools": { label: "New Tool", href: "/agents/tools/new" },
  "/agents/monitoring": { label: "New Run", href: "/agents/monitoring/new" },
};

export function AgentSidebar() {
  const pathname = usePathname();
  const router = useRouter();

  const navItems = [
    { label: "Library", icon: "smart_toy", href: "/agents/library" },
    { label: "Prompts", icon: "description", href: "/agents/prompts" },
    { label: "RAG", icon: "folder_open", href: "/agents/rag" },
    { label: "Tools", icon: "build", href: "/agents/tools" },
    { label: "Monitoring", icon: "monitoring", href: "/agents/monitoring" },
  ];

  const isActive = (href: string) => pathname.startsWith(href);

  // Find the matching create action for the current route
  const currentCreate = Object.entries(createActions).find(([route]) =>
    pathname.startsWith(route),
  )?.[1];

  return (
    <aside className="fixed top-0 left-0 bottom-0 z-40 w-[var(--sidenav-width)] flex flex-col bg-sidenav-bg border-r border-sidenav-border">
      {/* Top bar — back button */}
      <div className="flex items-center gap-2 px-4 h-[var(--topbar-height)] shrink-0 border-b border-sidenav-border">
        <button
          type="button"
          onClick={() => router.push("/overview/dashboard")}
          className="flex items-center gap-2 text-[13px] font-medium text-sidenav-text-muted hover:text-sidenav-text transition-colors"
          aria-label="Go back"
        >
          <Icon name="menu_open" size={18} />
          <span>Back</span>
        </button>
      </div>

      {/* Branding block */}
      <div className="px-4 pt-5 pb-4 border-b border-sidenav-border">
        <div className="flex items-center gap-3 mb-4">
          <span className="flex items-center justify-center w-9 h-9 bg-sidenav-bg-active/12 text-sidenav-bg-active rounded-lg">
            <Icon name="smart_toy" size={20} />
          </span>
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold font-headline text-sidenav-text tracking-tight leading-snug truncate">
              Agents
            </h2>
            <p className="text-xs text-sidenav-text-muted leading-tight mt-0.5">
              AI Agent Platform
            </p>
          </div>
        </div>
        {currentCreate && (
          <button
            type="button"
            onClick={() => router.push(currentCreate.href)}
            className="w-full bg-sidenav-bg-active text-white font-label font-medium text-xs rounded-lg py-2 hover:opacity-90 transition-opacity flex items-center justify-center gap-1.5"
          >
            <Icon name="add" size={14} />
            {currentCreate.label}
          </button>
        )}
      </div>

      {/* Nav items */}
      <nav className="flex-1 flex flex-col gap-0.5 px-2 pt-2 overflow-y-auto" aria-label="Agents navigation">
        {navItems.map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`px-3 py-1.5 flex items-center gap-2.5 text-[13px] font-medium transition-colors rounded-md ${
                active
                  ? "bg-sidenav-bg-active text-white"
                  : "text-sidenav-text-muted hover:bg-sidenav-bg-hover hover:text-sidenav-text"
              }`}
            >
              <Icon name={item.icon} size={16} filled={active} />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
