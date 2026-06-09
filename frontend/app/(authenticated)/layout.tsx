"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/components/providers/auth-provider";
import { setStorageItem } from "@/lib/storage";

const LAST_SECTION_KEY = "dataagentx-last-section";

/**
 * Authenticated layout — wraps all authenticated routes in the AppShell.
 *
 * The Next.js middleware (proxy.ts) handles the primary server-side auth
 * redirect. This layout acts as a client-side safety net for cases where
 * the session is lost after the page has already loaded (e.g. cookies
 * cleared via DevTools, token expiry between navigations).
 */
export default function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { isAuthenticated, isLoading } = useAuth();
  const [redirecting, setRedirecting] = useState(false);

  // Persist last visited section for restore on next login
  useEffect(() => {
    if (pathname) {
      setStorageItem(LAST_SECTION_KEY, pathname);
    }
  }, [pathname]);

  // Client-side auth guard — redirect to login if session is lost
  useEffect(() => {
    if (!isLoading && !isAuthenticated && !redirecting) {
      setRedirecting(true);
      const returnUrl = encodeURIComponent(pathname ?? "/");
      window.location.replace(`/login?returnUrl=${returnUrl}`);
    }
  }, [isLoading, isAuthenticated, pathname, redirecting]);

  const orbBackground = (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute -top-48 -right-48 w-[40rem] h-[40rem] rounded-full blur-[80px]" style={{ animation: "floatOrb1 24s ease-in-out infinite", background: "rgba(99,102,241,0.5)" }} />
      <div className="absolute -bottom-32 -left-32 w-[34rem] h-[34rem] rounded-full blur-[80px]" style={{ animation: "floatOrb2 30s ease-in-out infinite", background: "rgba(129,140,248,0.4)" }} />
      <div className="absolute top-[35%] right-[10%] w-[28rem] h-[28rem] rounded-full blur-[80px]" style={{ animation: "floatOrb3 20s ease-in-out infinite", background: "rgba(165,180,252,0.35)" }} />
    </div>
  );

  if (isLoading) {
    return (
      <div className="relative flex h-screen items-center justify-center bg-surface overflow-hidden">
        {orbBackground}
        <p className="relative z-10 font-label text-[length:var(--text-label-md)] text-on-surface-variant">
          Loading...
        </p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="relative flex h-screen items-center justify-center bg-surface overflow-hidden">
        {orbBackground}
        <p className="relative z-10 font-label text-[length:var(--text-label-md)] text-on-surface-variant">
          Redirecting to login...
        </p>
      </div>
    );
  }

  return <AppShell>{children}</AppShell>;
}
