"use client";

import { Suspense, useEffect } from "react";
import { useSideNavState } from "@/components/layout/app-shell";
import { DomainModelerSidebar } from "@/components/domain-modeler/domain-modeler-sidebar";

/**
 * Domain Models layout — hides the main sidebar and shows
 * a dedicated Domain Modeler sidebar instead.
 */
export default function DomainModelsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { setHidden } = useSideNavState();

  useEffect(() => {
    setHidden(true);
    return () => setHidden(false);
  }, [setHidden]);

  return (
    <>
      <Suspense>
        <DomainModelerSidebar />
      </Suspense>
      {children}
    </>
  );
}
