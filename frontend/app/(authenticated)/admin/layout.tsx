"use client";

import { Suspense, useEffect } from "react";
import { useSideNavState } from "@/components/layout/app-shell";
import { AdminSidebar } from "@/components/admin/admin-sidebar";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { setHidden } = useSideNavState();
  useEffect(() => { setHidden(true); return () => setHidden(false); }, [setHidden]);

  return (<><Suspense><AdminSidebar /></Suspense>{children}</>);
}
