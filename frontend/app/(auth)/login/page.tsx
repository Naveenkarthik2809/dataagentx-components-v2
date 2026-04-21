"use client";

import { Suspense, useEffect, useRef } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useAuth } from "@/components/providers/auth-provider";

/**
 * Resolves a safe return URL from the query string.
 * Prevents redirect loops by rejecting /login and /callback paths.
 */
function resolveReturnUrl(raw: string | null): string {
  if (!raw) {
    return "/overview/dashboard";
  }

  try {
    const decoded = decodeURIComponent(raw);
    const isSafePath =
      decoded.startsWith("/") &&
      !decoded.startsWith("/login") &&
      !decoded.startsWith("/callback") &&
      !decoded.startsWith("/error");

    if (isSafePath) {
      return decoded;
    }
  } catch {
    // Ignore malformed returnUrl values and fall back to dashboard
  }

  return "/overview/dashboard";
}

function hasAccessTokenCookie(): boolean {
  return document.cookie
    .split("; ")
    .some((cookie) => cookie.startsWith("access_token="));
}

function LoginHandler() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { login, isAuthenticated, isLoading } = useAuth();
  const loginAttemptedRef = useRef(false);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loggedOut = searchParams.get("loggedOut") === "1";

  useEffect(() => {
    if (isLoading) {
      return;
    }

    const returnUrl = resolveReturnUrl(searchParams.get("returnUrl"));

    if (isAuthenticated && hasAccessTokenCookie()) {
      router.replace(returnUrl);
      return;
    }

    if (loggedOut) {
      return;
    }

    if (loginAttemptedRef.current) {
      return;
    }

    // Initiate Keycloak redirect
    loginAttemptedRef.current = true;
    try {
      login(returnUrl);

      // If navigation did not happen (e.g. blocked popup/policy), retry once.
      retryTimerRef.current = window.setTimeout(() => {
        if (window.location.pathname === "/login") {
          login(returnUrl);
        }
      }, 1200);
    } catch {
      loginAttemptedRef.current = false;
    }

    return () => {
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    }
  }, [
    isLoading,
    isAuthenticated,
    loggedOut,
    searchParams,
    login,
    router,
  ]);

  return (
    <div className="flex h-screen items-center justify-center bg-surface">
      {loggedOut && !isLoading && !isAuthenticated ? (
        <div className="flex flex-col items-center gap-4">
          <p className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-on-surface-variant">
            You have been logged out.
          </p>
          <button
            className="px-4 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest bg-primary text-on-primary hover:opacity-90 transition-opacity"
            onClick={() => {
              const returnUrl = resolveReturnUrl(searchParams.get("returnUrl"));
              login(returnUrl);
            }}
          >
            Sign in again
          </button>
        </div>
      ) : (
        <p className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-on-surface-variant">
          {isLoading ? "Loading..." : "Redirecting to login..."}
        </p>
      )}
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center bg-surface">
          <p className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-on-surface-variant">
            Loading...
          </p>
        </div>
      }
    >
      <LoginHandler />
    </Suspense>
  );
}
