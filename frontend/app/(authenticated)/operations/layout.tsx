"use client";

import { Suspense, useEffect } from "react";
import { useSideNavState } from "@/components/layout/app-shell";
import { OperationsSidebar } from "@/components/operations/operations-sidebar";

export default function OperationsLayout({ children }: { children: React.ReactNode }) {
  const { setHidden } = useSideNavState();
  useEffect(() => { setHidden(true); return () => setHidden(false); }, [setHidden]);

  return (<><Suspense><OperationsSidebar /></Suspense>{children}</>);
}
