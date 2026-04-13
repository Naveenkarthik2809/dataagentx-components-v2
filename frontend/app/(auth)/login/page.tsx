"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/components/providers/auth-provider";

/**
 * Keycloak login redirect page.
 *
 * Reads `returnUrl` from query params and immediately redirects
 * to the Keycloak authorize endpoint via `useAuth().login()`.
 */
export default function LoginPage() {
  const searchParams = useSearchParams();
  const { login, isLoading } = useAuth();

  useEffect(() => {
    const returnUrl = searchParams.get("returnUrl") ?? undefined;
    login(returnUrl);
  }, [searchParams, login]);

  return (
    <div className="flex h-screen items-center justify-center bg-surface">
      <p className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-on-surface-variant">
        {isLoading ? "Loading…" : "Redirecting to login…"}
      </p>
    </div>
  );
}
