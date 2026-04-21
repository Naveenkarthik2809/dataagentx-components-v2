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

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-surface">
        <p className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-on-surface-variant">
          Loading...
        </p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="flex h-screen items-center justify-center bg-surface">
        <p className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-on-surface-variant">
          Redirecting to login...
        </p>
      </div>
    );
  }

  return <AppShell>{children}</AppShell>;
}
