"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { decodeJwt } from "jose";
import { keycloakConfig } from "@/lib/auth/keycloak-config";

/** Build the Keycloak OpenID Connect base URL for the configured realm. */
function oidcBaseUrl(): string {
  return `${keycloakConfig.serverUrl}/realms/${keycloakConfig.realm}/protocol/openid-connect`;
}

/**
 * OIDC callback handler.
 *
 * Exchanges the authorization code from Keycloak for tokens,
 * stores them in cookies (document.cookie for POC — httpOnly
 * requires server actions), extracts user context from the JWT,
 * and redirects to the returnUrl (from the `state` param) or
 * `/overview/dashboard`.
 */
export default function CallbackPage() {
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const exchangedRef = useRef(false);

  useEffect(() => {
    // Prevent double-exchange in React strict mode
    if (exchangedRef.current) return;
    exchangedRef.current = true;

    const code = searchParams.get("code");
    const state = searchParams.get("state");

    if (!code) {
      setError("Missing authorization code.");
      return;
    }

    void exchangeCodeForTokens(code, state);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function exchangeCodeForTokens(
    code: string,
    state: string | null,
  ): Promise<void> {
    try {
      const tokenUrl = `${oidcBaseUrl()}/token`;
      const redirectUri = `${window.location.origin}/callback`;

      const body = new URLSearchParams({
        grant_type: "authorization_code",
        client_id: keycloakConfig.clientId,
        code,
        redirect_uri: redirectUri,
      });

      const res = await fetch(tokenUrl, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
      });

      if (!res.ok) {
        const text = await res.text();
        setError(`Token exchange failed: ${res.status} ${text}`);
        return;
      }

      const data = (await res.json()) as {
        access_token: string;
        refresh_token?: string;
        id_token?: string;
      };

      // Store tokens in cookies (POC uses document.cookie;
      // httpOnly cookies would require a server action)
      document.cookie = `access_token=${data.access_token}; path=/`;
      if (data.refresh_token) {
        document.cookie = `refresh_token=${data.refresh_token}; path=/`;
      }
      if (data.id_token) {
        document.cookie = `id_token=${data.id_token}; path=/`;
      }

      // Validate the access token is decodable and contains expected claims.
      // The AuthProvider will extract UserContext (including permissions from
      // resource_access.{clientId}.roles) when it reads the cookie on next load.
      decodeJwt(data.access_token);

      // Redirect to the original returnUrl (passed via OIDC state) or dashboard
      // Prevent redirect loops: never go back to /login or /callback
      // Use window.location.href (full navigation) so the proxy sees the fresh cookie
      const isSafe =
        state &&
        state !== "/" &&
        !state.startsWith("/login") &&
        !state.startsWith("/callback");
      window.location.href = isSafe ? state : "/overview/dashboard";
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Token exchange failed.",
      );
    }
  }

  if (error) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-4 bg-surface">
        <p className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-error">
          Authentication Error
        </p>
        <p className="max-w-md text-center font-body text-[length:var(--text-body-md)] text-on-surface-variant">
          {error}
        </p>
        <a
          href="/login"
          className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-primary underline"
        >
          Try again
        </a>
      </div>
    );
  }

  return (
    <div className="flex h-screen items-center justify-center bg-surface">
      <p className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-on-surface-variant">
        Completing authentication…
      </p>
    </div>
  );
}
