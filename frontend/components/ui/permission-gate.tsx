"use client";

import type { Action } from "@/lib/auth/types";
import { usePermission } from "@/hooks/use-permission";

interface PermissionGateProps {
  resource: string;
  action: Action;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

/**
 * Conditionally renders children only if the current user has the
 * specified permission. Renders the optional fallback (e.g. a disabled
 * button) when the permission is denied, or nothing if no fallback is
 * provided.
 */
export function PermissionGate({
  resource,
  action,
  children,
  fallback,
}: PermissionGateProps) {
  const allowed = usePermission(resource, action);
  if (allowed) return <>{children}</>;
  return fallback ? <>{fallback}</> : null;
}
