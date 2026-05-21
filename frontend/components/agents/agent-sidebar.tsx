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
    <aside className="fixed top-0 left-0 bottom-0 z-40 w-[var(--sidenav-width)] flex flex-col bg-surface-container-lowest border-r border-outline-variant/30">
      {/* App brand — matches main sidebar */}
      <div className="flex items-center gap-2 px-4 h-[var(--topbar-height)] shrink-0 border-b border-outline-variant/30">
        <Icon name="hub" className="text-primary" size={24} />
        <span className="font-headline text-[length:var(--text-headline-md)] font-bold text-on-surface truncate">DataAgentX</span>
      </div>
      {/* Back */}
      <div className="px-4 py-2 border-b border-outline-variant/30 shrink-0">
        <button
          type="button"
          onClick={() => router.push("/overview/dashboard")}
          className="flex items-center gap-2 text-sm font-medium text-on-surface-variant hover:text-primary transition-colors"
        >
          <Icon name="arrow_back" size={16} />
          Back
        </button>
      </div>

      {/* Branding block */}
      <div className="px-6 py-6 border-b border-outline-variant/30">
        <h2 className="text-xl font-bold font-headline text-on-surface tracking-tight">
          Agents
        </h2>
        <p className="text-sm font-medium text-on-surface-variant mt-1">
          AI Agent Platform
        </p>
        {currentCreate && (
          <button
            type="button"
            onClick={() => router.push(currentCreate.href)}
            className="mt-6 w-full bg-primary text-on-primary text-sm font-medium py-3 hover:opacity-90 transition-opacity flex items-center justify-center gap-2"
          >
            <Icon name="add" size={18} />
            {currentCreate.label}
          </button>
        )}
      </div>

      {/* Nav items */}
      <nav className="flex-1 flex flex-col gap-1 px-2 pt-4 overflow-y-auto" aria-label="Agents navigation">
        {navItems.map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`px-4 py-3 flex items-center gap-3 text-sm font-medium transition-colors ${
                active
                  ? "text-primary font-semibold"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              <Icon name={item.icon} size={20} filled={active} />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
