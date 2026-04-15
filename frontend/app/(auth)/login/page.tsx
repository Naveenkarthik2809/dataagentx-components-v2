"use client";

import { Suspense, useEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useAuth } from "@/components/providers/auth-provider";

function LoginHandler() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { login, isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (isLoading) return;

    if (isAuthenticated) {
      router.replace("/overview/dashboard");
      return;
    }

    const returnUrl = searchParams.get("returnUrl") ?? undefined;
    const safeReturnUrl =
      returnUrl && !returnUrl.startsWith("/login") && !returnUrl.startsWith("/callback")
        ? returnUrl
        : "/overview/dashboard";
    login(safeReturnUrl);
  }, [isLoading, isAuthenticated, searchParams, login, router]);

  return (
    <div className="flex h-screen items-center justify-center bg-surface">
      <p className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-on-surface-variant">
        {isLoading ? "Loading..." : "Redirecting to login..."}
      </p>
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
