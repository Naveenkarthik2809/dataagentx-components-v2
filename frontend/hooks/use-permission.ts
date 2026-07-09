"use client";

import type { Action } from "@/lib/auth/types";
import { useAuth } from "@/components/providers/auth-provider";

/**
 * Returns whether the current user has the specified permission.
 *
 * Delegates to `useAuth().hasPermission()` which checks the Keycloak JWT
 * permissions array (exact match, section wildcard, or superadmin).
 */
export function usePermission(resource: string, action: Action): boolean {
  const { hasPermission } = useAuth();
  return hasPermission(resource, action);
}
