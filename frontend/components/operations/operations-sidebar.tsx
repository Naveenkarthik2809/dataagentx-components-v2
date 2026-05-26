"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";

export function OperationsSidebar() {
  const pathname = usePathname();
  const router = useRouter();

  const navItems = [
    { label: "Dashboard", icon: "dashboard", href: "/operations/dashboard" },
    { label: "Agent Runs", icon: "smart_toy", href: "/operations/agent-runs" },
    { label: "Alerts", icon: "notifications_active", href: "/operations/alerts" },
    { label: "Performance", icon: "speed", href: "/operations/performance" },
    { label: "Usage", icon: "data_usage", href: "/operations/usage" },
  ];

  const isActive = (href: string) => pathname.startsWith(href);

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
            <Icon name="monitoring" size={20} />
          </span>
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold font-headline text-sidenav-text tracking-tight leading-snug truncate">
              Operations
            </h2>
            <p className="text-xs text-sidenav-text-muted leading-tight mt-0.5">
              System Monitoring
            </p>
          </div>
        </div>
      </div>

      {/* Nav items */}
      <nav className="flex-1 flex flex-col gap-0.5 px-2 pt-2" aria-label="Operations navigation">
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
