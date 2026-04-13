"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { setStorageItem } from "@/lib/storage";

const LAST_SECTION_KEY = "dataagentx-last-section";

/**
 * Authenticated layout — wraps all authenticated routes in the AppShell.
 * Persists the last visited section to localStorage for restore on next load.
 */
export default function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  useEffect(() => {
    if (pathname) {
      setStorageItem(LAST_SECTION_KEY, pathname);
    }
  }, [pathname]);

  return <AppShell>{children}</AppShell>;
}
