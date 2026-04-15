"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { decodeJwt } from "jose";
import type { Action, AuthState, UserContext } from "@/lib/auth/types";
import { keycloakConfig } from "@/lib/auth/keycloak-config";
import { checkPermission } from "@/lib/rbac/check-permission";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Build the Keycloak OpenID Connect base URL for the configured realm. */
function oidcBaseUrl(): string {
  return `${keycloakConfig.serverUrl}/realms/${keycloakConfig.realm}/protocol/openid-connect`;
}

/** Read a cookie value by name from `document.cookie`. */
function getCookie(name: string): string | undefined {
  const match = document.cookie
    .split("; ")
    .find((c) => c.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split("=")[1]) : undefined;
}

/** Delete a cookie by setting it expired. */
function clearCookie(name: string): void {
  document.cookie = `${name}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
}

/**
 * Extract a `UserContext` from the decoded JWT claims.
 *
 * Roles come from `realm_access.roles`.
 * Permissions come from `resource_access.{clientId}.roles`.
 */
function extractUserContext(payload: Record<string, unknown>): UserContext {
  const clientId = keycloakConfig.clientId;

  const realmAccess = (payload.realm_access as { roles?: string[] }) ?? {};
  const resourceAccess =
    (payload.resource_access as Record<string, { roles?: string[] }>) ?? {};

  return {
    userId: (payload.sub as string) ?? "",
    email: (payload.email as string) ?? "",
    name: (payload.name as string) ?? "",
    roles: realmAccess.roles ?? [],
    permissions: resourceAccess[clientId]?.roles ?? [],
    workspaceId: (payload.workspace_id as string) ?? "",
  };
}

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

interface AuthContextValue extends AuthState {
  login: (returnUrl?: string) => void;
  logout: () => void;
  hasRole: (role: string) => boolean;
  hasPermission: (resource: string, action: Action) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

const TOKEN_REFRESH_MARGIN_MS = 60_000; // refresh 60 s before expiry

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserContext | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ---- token helpers ----

  /** Decode the access_token cookie and derive user context + schedule refresh. */
  const loadSession = useCallback(() => {
    const accessToken = getCookie("access_token");
    if (!accessToken) {
      setUser(null);
      setIsLoading(false);
      return;
    }

    try {
      const payload = decodeJwt(accessToken) as Record<string, unknown>;
      const ctx = extractUserContext(payload);
      setUser(ctx);
      scheduleRefresh(payload);
    } catch {
      // Token is malformed — clear and treat as unauthenticated
      clearCookie("access_token");
      clearCookie("refresh_token");
      clearCookie("id_token");
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** Schedule a silent token refresh based on the `exp` claim. */
  const scheduleRefresh = useCallback((payload: Record<string, unknown>) => {
    if (refreshTimerRef.current) {
      clearTimeout(refreshTimerRef.current);
    }

    const exp = payload.exp as number | undefined;
    if (!exp) return;

    const expiresInMs = exp * 1000 - Date.now() - TOKEN_REFRESH_MARGIN_MS;
    if (expiresInMs <= 0) {
      // Already (nearly) expired — try refreshing immediately
      void attemptRefresh();
      return;
    }

    refreshTimerRef.current = setTimeout(() => {
      void attemptRefresh();
    }, expiresInMs);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** Attempt to exchange the refresh_token for a new access_token. */
  const attemptRefresh = useCallback(async () => {
    const refreshToken = getCookie("refresh_token");
    if (!refreshToken) {
      // No refresh token — redirect to login
      redirectToLogin();
      return;
    }

    try {
      const tokenUrl = `${oidcBaseUrl()}/token`;
      const body = new URLSearchParams({
        grant_type: "refresh_token",
        client_id: keycloakConfig.clientId,
        refresh_token: refreshToken,
      });

      const res = await fetch(tokenUrl, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
      });

      if (!res.ok) {
        // Refresh failed — session is over
        redirectToLogin();
        return;
      }

      const data = (await res.json()) as {
        access_token: string;
        refresh_token?: string;
        id_token?: string;
      };

      // Store new tokens in cookies
      document.cookie = `access_token=${data.access_token}; path=/`;
      if (data.refresh_token) {
        document.cookie = `refresh_token=${data.refresh_token}; path=/`;
      }
      if (data.id_token) {
        document.cookie = `id_token=${data.id_token}; path=/`;
      }

      // Re-evaluate user context & permissions from the fresh token
      const payload = decodeJwt(data.access_token) as Record<string, unknown>;
      const ctx = extractUserContext(payload);
      setUser(ctx);
      scheduleRefresh(payload);
    } catch {
      // Network error or Keycloak unreachable
      redirectToLogin();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- lifecycle ----

  useEffect(() => {
    loadSession();
    return () => {
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
      }
    };
  }, [loadSession]);

  // ---- public API ----

  /** Redirect the browser to the Keycloak authorize endpoint. */
  const login = useCallback((returnUrl?: string) => {
    const redirectUri = `${window.location.origin}/callback`;
    const state = returnUrl ?? window.location.pathname;

    const params = new URLSearchParams({
      client_id: keycloakConfig.clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: "openid profile email",
      state,
    });

    window.location.href = `${oidcBaseUrl()}/auth?${params.toString()}`;
  }, []);

  /** End the Keycloak session, clear cookies, and redirect to /login. */
  const logout = useCallback(() => {
    const idToken = getCookie("id_token");

    // Clear all auth cookies
    clearCookie("access_token");
    clearCookie("refresh_token");
    clearCookie("id_token");

    // Clear scheduled refresh
    if (refreshTimerRef.current) {
      clearTimeout(refreshTimerRef.current);
    }

    setUser(null);

    // Call Keycloak end_session_endpoint
    const params = new URLSearchParams({
      post_logout_redirect_uri: `${window.location.origin}/login`,
    });
    if (idToken) {
      params.set("id_token_hint", idToken);
    }

    window.location.href = `${oidcBaseUrl()}/logout?${params.toString()}`;
  }, []);

  const hasRole = useCallback(
    (role: string): boolean => user?.roles.includes(role) ?? false,
    [user],
  );

  const hasPermissionFn = useCallback(
    (resource: string, action: Action): boolean =>
      user ? checkPermission(user.permissions, resource, action) : false,
    [user],
  );

  // ---- context value ----

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: user !== null,
      isLoading,
      login,
      logout,
      hasRole,
      hasPermission: hasPermissionFn,
    }),
    [user, isLoading, login, logout, hasRole, hasPermissionFn],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/**
 * Access the auth context.
 *
 * Must be used within an `<AuthProvider>`.
 */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (ctx === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}

// ---------------------------------------------------------------------------
// Internal redirect helper
// ---------------------------------------------------------------------------

function redirectToLogin(): void {
  const returnUrl = window.location.pathname;
  window.location.href = `/login?returnUrl=${encodeURIComponent(returnUrl)}`;
}
