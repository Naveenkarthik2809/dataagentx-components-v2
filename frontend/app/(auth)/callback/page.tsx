"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { decodeJwt } from "jose";
import { keycloakConfig } from "@/lib/auth/keycloak-config";

/** Build the Keycloak OpenID Connect base URL for the configured realm. */
function oidcBaseUrl(): string {
  return `${keycloakConfig.serverUrl}/realms/${keycloakConfig.realm}/protocol/openid-connect`;
}

function CallbackHandler() {
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const exchangedRef = useRef(false);

  useEffect(() => {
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

      document.cookie = `access_token=${data.access_token}; path=/`;
      if (data.refresh_token) {
        document.cookie = `refresh_token=${data.refresh_token}; path=/`;
      }
      if (data.id_token) {
        document.cookie = `id_token=${data.id_token}; path=/`;
      }

      decodeJwt(data.access_token);

      const isSafe =
        state &&
        state !== "/" &&
        !state.startsWith("/login") &&
        !state.startsWith("/callback");
      window.location.href = isSafe ? state : "/overview/welcome";
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Token exchange failed.",
      );
    }
  }

  const orbBackground = (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <div
        className="absolute -top-48 -right-48 w-[40rem] h-[40rem] rounded-full blur-[80px]"
        style={{ animation: "floatOrb1 24s ease-in-out infinite", background: "rgba(99,102,241,0.5)" }}
      />
      <div
        className="absolute -bottom-32 -left-32 w-[34rem] h-[34rem] rounded-full blur-[80px]"
        style={{ animation: "floatOrb2 30s ease-in-out infinite", background: "rgba(129,140,248,0.4)" }}
      />
      <div
        className="absolute top-[35%] right-[10%] w-[28rem] h-[28rem] rounded-full blur-[80px]"
        style={{ animation: "floatOrb3 20s ease-in-out infinite", background: "rgba(165,180,252,0.35)" }}
      />
    </div>
  );

  if (error) {
    return (
      <div className="relative flex h-screen flex-col items-center justify-center gap-4 bg-surface overflow-hidden">
        {orbBackground}
        <p className="relative z-10 font-label text-[length:var(--text-label-md)] text-error">
          Authentication Error
        </p>
        <p className="relative z-10 max-w-md text-center font-body text-[length:var(--text-body-md)] text-on-surface-variant">
          {error}
        </p>
        <a
          href="/login"
          className="relative z-10 font-label text-[length:var(--text-label-md)] text-primary underline"
        >
          Try again
        </a>
      </div>
    );
  }

  return (
    <div className="relative flex h-screen items-center justify-center bg-surface overflow-hidden">
      {orbBackground}
      <p className="relative z-10 font-label text-[length:var(--text-label-md)] text-on-surface-variant">
        Completing authentication...
      </p>
    </div>
  );
}

export default function CallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="relative flex h-screen items-center justify-center bg-surface overflow-hidden">
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <div
              className="absolute -top-48 -right-48 w-[40rem] h-[40rem] rounded-full blur-[80px]"
              style={{ animation: "floatOrb1 24s ease-in-out infinite", background: "rgba(99,102,241,0.5)" }}
            />
            <div
              className="absolute -bottom-32 -left-32 w-[34rem] h-[34rem] rounded-full blur-[80px]"
              style={{ animation: "floatOrb2 30s ease-in-out infinite", background: "rgba(129,140,248,0.4)" }}
            />
            <div
              className="absolute top-[35%] right-[10%] w-[28rem] h-[28rem] rounded-full blur-[80px]"
              style={{ animation: "floatOrb3 20s ease-in-out infinite", background: "rgba(165,180,252,0.35)" }}
            />
          </div>
          <p className="relative z-10 font-label text-[length:var(--text-label-md)] text-on-surface-variant">
            Loading...
          </p>
        </div>
      }
    >
      <CallbackHandler />
    </Suspense>
  );
}
