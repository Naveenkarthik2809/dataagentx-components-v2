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
    return "/overview/welcome";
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

  return "/overview/welcome";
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

  useEffect(() => {
    if (isLoading) {
      return;
    }

    const returnUrl = resolveReturnUrl(searchParams.get("returnUrl"));

    if (isAuthenticated && hasAccessTokenCookie()) {
      router.replace(returnUrl);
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
      retryTimerRef.current = setTimeout(() => {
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
    };
  }, [isLoading, isAuthenticated, searchParams, login, router]);

  return (
    <div className="relative flex h-screen items-center justify-center bg-surface overflow-hidden">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-48 -right-48 w-[40rem] h-[40rem] rounded-full blur-[80px]" style={{ animation: "floatOrb1 24s ease-in-out infinite", background: "rgba(99,102,241,0.5)" }} />
        <div className="absolute -bottom-32 -left-32 w-[34rem] h-[34rem] rounded-full blur-[80px]" style={{ animation: "floatOrb2 30s ease-in-out infinite", background: "rgba(129,140,248,0.4)" }} />
        <div className="absolute top-[35%] right-[10%] w-[28rem] h-[28rem] rounded-full blur-[80px]" style={{ animation: "floatOrb3 20s ease-in-out infinite", background: "rgba(165,180,252,0.35)" }} />
      </div>
      <p className="relative z-10 font-label text-[length:var(--text-label-md)] text-on-surface-variant">
        {isLoading ? "Loading..." : "Redirecting to login..."}
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="relative flex h-screen items-center justify-center bg-surface overflow-hidden">
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="absolute -top-48 -right-48 w-[40rem] h-[40rem] rounded-full blur-[80px]" style={{ animation: "floatOrb1 24s ease-in-out infinite", background: "rgba(99,102,241,0.5)" }} />
            <div className="absolute -bottom-32 -left-32 w-[34rem] h-[34rem] rounded-full blur-[80px]" style={{ animation: "floatOrb2 30s ease-in-out infinite", background: "rgba(129,140,248,0.4)" }} />
            <div className="absolute top-[35%] right-[10%] w-[28rem] h-[28rem] rounded-full blur-[80px]" style={{ animation: "floatOrb3 20s ease-in-out infinite", background: "rgba(165,180,252,0.35)" }} />
          </div>
          <p className="relative z-10 font-label text-[length:var(--text-label-md)] text-on-surface-variant">
            Loading...
          </p>
        </div>
      }
    >
      <LoginHandler />
    </Suspense>
  );
}
