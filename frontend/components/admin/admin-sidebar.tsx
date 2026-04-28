"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";

export function AdminSidebar() {
  const pathname = usePathname();
  const router = useRouter();

  const navItems = [
    { label: "Users", icon: "group", href: "/admin/users" },
    { label: "Workspaces", icon: "workspaces", href: "/admin/workspaces" },
    { label: "Audit", icon: "history", href: "/admin/audit" },
    { label: "Security", icon: "security", href: "/admin/security" },
    { label: "Billing", icon: "credit_card", href: "/admin/billing" },
  ];

  const isActive = (href: string) => pathname.startsWith(href);

  return (
    <aside className="fixed top-0 left-0 bottom-0 z-40 w-[var(--sidenav-width)] flex flex-col bg-surface-container-lowest border-r border-outline-variant shadow-brutalist">
      {/* App brand — matches main sidebar */}
      <div className="flex items-center gap-2 px-4 h-[var(--topbar-height)] shrink-0 border-b border-outline-variant/30">
        <Icon name="hub" className="text-primary" size={24} />
        <span className="font-headline text-[length:var(--text-headline-md)] font-bold text-on-surface truncate">DataAgentX</span>
      </div>
      {/* Back */}
      <div className="px-4 py-2 border-b border-outline-variant/30 shrink-0">
        <button type="button" onClick={() => router.push("/overview/dashboard")} className="flex items-center gap-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-primary transition-colors">
          <Icon name="arrow_back" size={16} />Back
        </button>
      </div>

      <div className="px-6 py-6 border-b border-outline-variant/30">
        <div className="w-12 h-12 bg-primary text-on-primary flex items-center justify-center font-headline font-bold text-xl mb-4">AD</div>
        <h2 className="text-lg font-bold font-headline text-on-surface tracking-tight">Admin</h2>
        <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mt-1">System Administration</p>
      </div>

      <nav className="flex-1 flex flex-col gap-1 px-2 pt-4" aria-label="Admin navigation">
        {navItems.map((item) => {
          const active = isActive(item.href);
          return (
            <Link key={item.href} href={item.href} className={`px-4 py-3 flex items-center gap-3 font-label font-semibold text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${active ? "bg-surface-container-low text-primary border-l-4 border-primary" : "text-on-surface hover:bg-surface-container-low border-l-4 border-transparent"}`}>
              <Icon name={item.icon} size={20} filled={active} />{item.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
