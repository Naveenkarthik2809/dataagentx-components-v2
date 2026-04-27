"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";

const navItems = [
  { label: "Overview", icon: "dashboard", href: "/models/domain-models", filled: true },
  { label: "Entities", icon: "database", href: "/models/domain-models/entities" },
  { label: "Events", icon: "bolt", href: "/models/domain-models/events" },
  { label: "Actions", icon: "play_circle", href: "/models/domain-models/actions" },
];

const bottomItems = [
  { label: "Versioning", icon: "history_edu", href: "/models/domain-models/versioning" },
  { label: "Documentation", icon: "menu_book", href: "/models/domain-models/docs" },
];

export function DomainModelerSidebar() {
  const pathname = usePathname();
  const router = useRouter();

  const isActive = (href: string) => {
    if (href === "/models/domain-models") {
      return pathname === href;
    }
    return pathname.startsWith(href);
  };

  return (
    <aside
      className="fixed top-0 left-0 bottom-0 z-40 w-[var(--sidenav-width)] flex flex-col bg-surface-container-lowest border-r border-outline-variant shadow-brutalist"
    >
      {/* Back button — top area aligned with topbar height */}
      <div className="h-[var(--topbar-height)] flex items-center px-4 border-b border-outline-variant/30 shrink-0">
        <button
          type="button"
          onClick={() => router.push("/overview/dashboard")}
          className="flex items-center gap-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-primary transition-colors"
        >
          <Icon name="arrow_back" size={18} />
          Back
        </button>
      </div>

      {/* Branding block */}
      <div className="px-6 py-8 border-b border-outline-variant/30 mb-4">
        <div className="w-12 h-12 bg-primary text-on-primary flex items-center justify-center font-headline font-bold text-xl mb-4">
          DM
        </div>
        <h2 className="text-lg font-bold font-headline text-on-surface tracking-tight">
          Domain Modeler
        </h2>
        <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mt-1">
          V2.4.0-Stable
        </p>
        <button
          type="button"
          onClick={() => router.push("/models/domain-models/entities?mode=new")}
          className="mt-6 w-full bg-primary text-on-primary font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest py-3 hover:opacity-90 transition-opacity flex items-center justify-center gap-2"
        >
          <Icon name="add" size={18} />
          New Model
        </button>
      </div>

      {/* Main nav */}
      <nav className="flex-1 flex flex-col gap-1 px-2" aria-label="Domain Modeler navigation">
        {navItems.map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`px-4 py-3 flex items-center gap-3 font-label font-semibold text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
                active
                  ? "bg-surface-container-low text-primary border-l-4 border-primary"
                  : "text-on-surface hover:bg-surface-container-low border-l-4 border-transparent"
              }`}
            >
              <Icon name={item.icon} size={20} filled={active} />
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Bottom links */}
      <div className="mt-auto border-t border-outline-variant/30 p-2">
        {bottomItems.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="text-on-surface px-4 py-3 flex items-center gap-3 font-label font-semibold text-[length:var(--text-label-sm)] uppercase tracking-widest hover:bg-surface-container-low transition-colors"
          >
            <Icon name={item.icon} size={20} />
            {item.label}
          </Link>
        ))}
      </div>
    </aside>
  );
}
