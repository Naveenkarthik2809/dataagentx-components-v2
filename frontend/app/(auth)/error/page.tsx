"use client";

import { useCallback } from "react";
import { Icon } from "@/components/ui/icon";

/**
 * Authentication service unavailable error page.
 *
 * Displayed when Keycloak is unreachable during login or token refresh.
 * Provides a Retry button to attempt reconnection.
 */
export default function AuthErrorPage() {
  const handleRetry = useCallback(() => {
    window.location.href = "/login";
  }, []);

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-surface overflow-hidden p-8">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-48 -right-48 w-[40rem] h-[40rem] rounded-full blur-[80px]" style={{ animation: "floatOrb1 24s ease-in-out infinite", background: "rgba(99,102,241,0.5)" }} />
        <div className="absolute -bottom-32 -left-32 w-[34rem] h-[34rem] rounded-full blur-[80px]" style={{ animation: "floatOrb2 30s ease-in-out infinite", background: "rgba(129,140,248,0.4)" }} />
        <div className="absolute top-[35%] right-[10%] w-[28rem] h-[28rem] rounded-full blur-[80px]" style={{ animation: "floatOrb3 20s ease-in-out infinite", background: "rgba(165,180,252,0.35)" }} />
      </div>
      <div className="relative z-10 flex max-w-md flex-col items-center gap-6 text-center">
        <div className="flex h-16 w-16 items-center justify-center bg-error/10">
          <Icon name="cloud_off" size={32} className="text-on-error-container" />
        </div>

        <h1 className="font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface">
          Authentication Service Unavailable
        </h1>

        <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant">
          Unable to reach the authentication service. This may be a temporary
          issue. Please check your network connection and try again.
        </p>

        <button
          type="button"
          onClick={handleRetry}
          className="flex items-center gap-2 bg-primary px-6 py-3 font-headline text-[length:var(--text-label-md)] text-on-primary rounded-lg shadow-card hover:shadow-lg transition-all"
        >
          <Icon name="refresh" size={18} />
          Retry
        </button>
      </div>
    </div>
  );
}
