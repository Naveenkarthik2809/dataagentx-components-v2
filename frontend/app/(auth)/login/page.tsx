"use client";

import { useEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useAuth } from "@/components/providers/auth-provider";

/**
 * Login page.
 *
 * If already authenticated, redirects to dashboard.
 * Otherwise auto-redirects to Keycloak authorize endpoint.
 */
export default function LoginPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { login, isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (isLoading) return;

    // Already logged in — go to dashboard instead of looping
    if (isAuthenticated) {
      router.replace("/overview/dashboard");
      return;
    }

    // Not authenticated — redirect to Keycloak
    const returnUrl = searchParams.get("returnUrl") ?? undefined;
    // Prevent loop: don't pass /login or /callback as returnUrl
    const safeReturnUrl =
      returnUrl && !returnUrl.startsWith("/login") && !returnUrl.startsWith("/callback")
        ? returnUrl
        : "/overview/dashboard";
    login(safeReturnUrl);
  }, [isLoading, isAuthenticated, searchParams, login, router]);

  return (
    <div className="flex h-screen items-center justify-center bg-surface">
      <p className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-on-surface-variant">
        {isLoading ? "Loading…" : "Redirecting to login…"}
      </p>
    </div>
  );
}
