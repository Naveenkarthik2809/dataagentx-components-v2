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
    <div className="flex min-h-screen items-center justify-center bg-surface p-8">
      <div className="flex max-w-md flex-col items-center gap-6 text-center">
        <div className="flex h-16 w-16 items-center justify-center bg-error-container">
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
          className="flex items-center gap-2 bg-primary px-6 py-3 font-headline text-[length:var(--text-label-md)] uppercase tracking-widest text-on-primary shadow-brutalist transition-transform hover:-translate-y-0.5 hover:translate-x-0.5"
        >
          <Icon name="refresh" size={18} />
          Retry
        </button>
      </div>
    </div>
  );
}
