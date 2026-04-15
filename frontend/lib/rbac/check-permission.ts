import type { Action, Resource } from "@/lib/auth/types";

/**
 * Check if a user's permission set grants a specific action on a resource.
 *
 * Supports:
 *   - Exact match: "data.sources:view" matches resource="data.sources", action="view"
 *   - Section wildcard: "data.*:view" matches any resource starting with "data."
 *   - Superadmin wildcard: "*:*" matches everything
 *
 * Deny-by-default: returns false if no matching permission is found.
 */
export function checkPermission(
  permissions: string[],
  resource: Resource,
  action: Action
): boolean {
  const target = `${resource}:${action}`;
  const [section] = resource.split(".");
  const sectionWildcard = `${section}.*:${action}`;
  const superadmin = "*:*";

  return permissions.some(
    (p) => p === target || p === sectionWildcard || p === superadmin
  );
}

/**
 * Check if a user has "view" permission on ANY page within a section.
 * Used by SideNav to decide whether to show/hide an entire section.
 */
export function hasSectionAccess(
  permissions: string[],
  section: string
): boolean {
  const sectionPrefix = `${section}.`;
  const sectionWildcard = `${section}.*:view`;
  return permissions.some(
    (p) =>
      p === "*:*" ||
      p === sectionWildcard ||
      (p.startsWith(sectionPrefix) && p.endsWith(":view"))
  );
}

/**
 * Resolve a URL pathname to a resource identifier.
 * /data/sources → "data.sources"
 * /admin/users → "admin.users"
 * /pipelines/builder → "pipelines.builder"
 */
export function getResourceFromPath(pathname: string): Resource | null {
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length === 0) return null;
  if (segments.length === 1) return `${segments[0]}.*`;
  return `${segments[0]}.${segments[1]}`;
}
