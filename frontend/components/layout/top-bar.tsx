"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { Icon } from "@/components/ui/icon";
import { useAuth } from "@/components/providers/auth-provider";
import { checkPermission } from "@/lib/rbac/check-permission";
import { navigationItems } from "@/lib/navigation";

export function TopBar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const permissions = user?.permissions ?? [];
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  // Find active section and its sub-tabs
  const activeSection = navigationItems.find((item) =>
    pathname.startsWith(`/${item.section}`),
  );
  const subTabs =
    activeSection?.children?.filter((child) =>
      checkPermission(permissions, child.resource, "view"),
    ) ?? [];

  const toggleTheme = () => setTheme(theme === "dark" ? "light" : "dark");

  const initials = user?.name
    ? user.name
        .split(" ")
        .map((w) => w[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : "??";

  return (
    <header
      className="fixed top-0 left-[var(--sidenav-width)] right-0 z-30 h-[var(--topbar-height)] flex items-center justify-between px-6 border-b border-outline-variant"
      style={{
        backgroundColor: `color-mix(in srgb, var(--color-surface-container-lowest) calc(var(--glass-bg-opacity) * 100%), transparent)`,
        backdropFilter: `blur(var(--glass-blur))`,
        WebkitBackdropFilter: `blur(var(--glass-blur))`,
      }}
    >
      {/* Left: workspace name + sub-tabs */}
      <div className="flex items-center gap-6 overflow-hidden">
        <span className="font-headline font-bold text-on-surface whitespace-nowrap">
          {activeSection?.label ?? "DataAgentX"}
        </span>

        {subTabs.length > 0 && (
          <nav aria-label="Section tabs" className="flex items-center gap-1 overflow-x-auto">
            {subTabs.map((tab) => {
              const isActive = pathname === tab.href;
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  className={`px-3 py-1 text-sm whitespace-nowrap transition-colors ${
                    isActive
                      ? "text-primary border-b-2 border-primary font-medium"
                      : "text-on-surface-variant hover:text-on-surface border-b-2 border-transparent"
                  }`}
                >
                  {tab.label}
                </Link>
              );
            })}
          </nav>
        )}
      </div>

      {/* Right: search + actions */}
      <div className="flex items-center gap-3 shrink-0">
        {/* Search */}
        <div className="relative hidden lg:block">
          <Icon
            name="search"
            size={18}
            className="absolute left-2 top-1/2 -translate-y-1/2 text-on-surface-variant"
          />
          <input
            type="text"
            placeholder="Search…"
            className="pl-8 pr-3 py-1.5 w-48 bg-transparent border-b-2 border-outline text-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none transition-colors"
          />
        </div>

        {/* Theme toggle */}
        <button
          onClick={toggleTheme}
          className="p-1.5 hover:bg-surface-dim transition-colors"
          aria-label="Toggle theme"
        >
          <Icon name={theme === "dark" ? "light_mode" : "dark_mode"} size={20} />
        </button>

        {/* Notifications */}
        <button className="p-1.5 hover:bg-surface-dim transition-colors" aria-label="Notifications">
          <Icon name="notifications" size={20} />
        </button>

        {/* Help */}
        <button className="p-1.5 hover:bg-surface-dim transition-colors" aria-label="Help">
          <Icon name="help" size={20} />
        </button>

        {/* User avatar dropdown */}
        <div className="relative">
          <button
            onClick={() => setUserMenuOpen((prev) => !prev)}
            className="w-8 h-8 bg-primary text-on-primary flex items-center justify-center font-label text-[length:var(--text-label-sm)] font-bold hover:opacity-90 transition-opacity"
            aria-label="User menu"
            aria-expanded={userMenuOpen}
          >
            {initials}
          </button>

          {userMenuOpen && (
            <>
              {/* Backdrop to close menu */}
              <div
                className="fixed inset-0 z-40"
                onClick={() => setUserMenuOpen(false)}
              />
              <div className="absolute right-0 top-full mt-1 z-50 w-48 bg-surface-container border border-outline-variant shadow-brutalist py-1">
                <div className="px-3 py-2 border-b border-outline-variant">
                  <div className="text-sm font-medium text-on-surface truncate">
                    {user?.name ?? "User"}
                  </div>
                  <div className="text-xs text-on-surface-variant truncate">
                    {user?.email ?? ""}
                  </div>
                </div>
                <Link
                  href="/admin/users"
                  className="flex items-center gap-2 px-3 py-2 text-sm text-on-surface hover:bg-surface-dim transition-colors"
                  onClick={() => setUserMenuOpen(false)}
                >
                  <Icon name="person" size={18} />
                  Profile
                </Link>
                <Link
                  href="/admin/security"
                  className="flex items-center gap-2 px-3 py-2 text-sm text-on-surface hover:bg-surface-dim transition-colors"
                  onClick={() => setUserMenuOpen(false)}
                >
                  <Icon name="settings" size={18} />
                  Settings
                </Link>
                <button
                  onClick={() => {
                    setUserMenuOpen(false);
                    logout();
                  }}
                  className="flex items-center gap-2 w-full px-3 py-2 text-sm text-error hover:bg-surface-dim transition-colors"
                >
                  <Icon name="logout" size={18} />
                  Logout
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
