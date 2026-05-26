"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { useAuth } from "@/components/providers/auth-provider";
import { hasSectionAccess, checkPermission } from "@/lib/rbac/check-permission";
import { useSideNavState } from "@/components/layout/app-shell";
import {
  navigationItems,
  SYSTEM_DIVIDER_INDEX,
  type NavItem,
} from "@/lib/navigation";

export function SideNav() {
  const pathname = usePathname();
  const { user } = useAuth();
  const permissions = user?.permissions ?? [];

  const { collapsed, toggle } = useSideNavState();

  const isActive = (item: NavItem) => {
    // For items whose children span multiple route prefixes (e.g. Agents includes /ai-models/*)
    if (item.children?.some((c) => pathname.startsWith(c.href))) return true;
    // Default: match on the item's own href prefix
    return pathname.startsWith(item.href);
  };

  // Filter sections by RBAC
  const visibleItems = navigationItems.filter((item) =>
    hasSectionAccess(permissions, item.section),
  );

  // Determine which items are "system" items
  const mainItems = visibleItems.filter(
    (item) => {
      const idx = navigationItems.indexOf(item);
      return idx < SYSTEM_DIVIDER_INDEX;
    },
  );
  const systemItems = visibleItems.filter(
    (item) => {
      const idx = navigationItems.indexOf(item);
      return idx >= SYSTEM_DIVIDER_INDEX;
    },
  );

  const initials = user?.name
    ? user.name
        .split(" ")
        .map((w) => w[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : "??";

  return (
    <aside
      className={`fixed top-0 left-0 bottom-0 z-40 flex flex-col bg-sidenav-bg backdrop-blur-xl border-r border-sidenav-border transition-[width] duration-200 ${
        collapsed ? "w-[var(--sidenav-collapsed-width)]" : "w-[var(--sidenav-width)]"
      }`}
    >
      {/* Brand */}
      <div className="flex items-center gap-2 px-4 h-[var(--topbar-height)] shrink-0">
        <Icon name="hub" className="text-sidenav-icon" size={24} />
        {!collapsed && (
          <span className="font-headline text-[length:var(--text-headline-md)] font-bold text-sidenav-text truncate">
            DataAgentX
          </span>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-2 py-2" aria-label="Main navigation">
        <ul className="space-y-0.5">
          {mainItems.map((item) => (
            <NavItemRow
              key={item.href}
              item={item}
              active={isActive(item)}
              collapsed={collapsed}
              pathname={pathname}
              permissions={permissions}
            />
          ))}
        </ul>

        {systemItems.length > 0 && (
          <>
            {!collapsed ? (
              <div className="px-3 pt-4 pb-1 text-sm font-medium text-sidenav-text-heading">
                System
              </div>
            ) : (
              <div className="my-2 mx-2 border-t border-sidenav-border" />
            )}
            <ul className="space-y-0.5">
              {systemItems.map((item) => (
                <NavItemRow
                  key={item.href}
                  item={item}
                  active={isActive(item)}
                  collapsed={collapsed}
                  pathname={pathname}
                  permissions={permissions}
                />
              ))}
            </ul>
          </>
        )}
      </nav>

      {/* Collapse toggle */}
      <button
        onClick={toggle}
        className="flex items-center justify-center h-10 mx-2 mb-2 text-sidenav-text-muted hover:bg-sidenav-bg-hover transition-colors"
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
      >
        <Icon name={collapsed ? "chevron_right" : "chevron_left"} size={20} />
      </button>

      {/* User profile card */}
      <Link
        href="/profile"
        className="border-t border-sidenav-border px-3 py-3 flex items-center gap-3 hover:bg-sidenav-bg-hover transition-colors"
        title={collapsed ? user?.name ?? "Profile" : undefined}
      >
        <div className="w-8 h-8 bg-brand-light text-white flex items-center justify-center text-sm font-medium shrink-0 rounded-full">
          {initials}
        </div>
        {!collapsed && (
          <div className="truncate">
            <div className="text-sm font-medium text-sidenav-text truncate">
              {user?.name ?? "User"}
            </div>
            <div className="text-xs text-sidenav-text-muted truncate">
              {user?.email ?? ""}
            </div>
          </div>
        )}
      </Link>
    </aside>
  );
}

// ── Nav item row ──

/**
 * Maps creation/detail routes to their parent nav child href
 * so the correct sidebar item highlights.
 */
const routeParentMap: Record<string, string> = {
  "/agents/builder": "/agents/library",
  "/agents/prompt-designer": "/agents/prompts",
};

function NavItemRow({
  item,
  active,
  collapsed,
  pathname,
  permissions,
}: {
  item: NavItem;
  active: boolean;
  collapsed: boolean;
  pathname: string;
  permissions: string[];
}) {
  const resolvedPathname = routeParentMap[pathname] ?? pathname;

  return (
    <li>
      <Link
        href={item.href}
        title={collapsed ? item.label : undefined}
        className={`flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${
          active
            ? "bg-sidenav-bg-active text-white font-semibold"
            : "text-sidenav-text-muted hover:bg-sidenav-bg-hover hover:text-sidenav-text"
        }`}
      >
        <Icon name={item.icon} size={20} filled={active} />
        {!collapsed && (
          <span className="text-sm font-medium truncate">{item.label}</span>
        )}
      </Link>

      {/* Sub-items — only when expanded and section is active */}
      {active && !collapsed && item.children && (
        <ul className="ml-10 mt-0.5 space-y-0.5">
          {item.children
            .filter((child) => checkPermission(permissions, child.resource, "view"))
            .map((child) => {
              const childActive = resolvedPathname === child.href || resolvedPathname.startsWith(child.href + "/");
              return (
                <li key={child.href}>
                  <Link
                    href={child.href}
                    className={`block px-3 py-1.5 text-sm rounded transition-colors ${
                      childActive
                        ? "text-sidenav-text-heading font-medium"
                        : "text-sidenav-text-muted hover:text-sidenav-text"
                    }`}
                  >
                    {child.label}
                  </Link>
                </li>
              );
            })}
        </ul>
      )}
    </li>
  );
}
