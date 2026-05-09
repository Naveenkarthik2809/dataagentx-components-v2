"use client";

import { Suspense, useEffect } from "react";
import { useSideNavState } from "@/components/layout/app-shell";
import { SemanticSidebar } from "@/components/semantic-architect/semantic-sidebar";

export default function SemanticModelsLayout({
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
        <SemanticSidebar />
      </Suspense>
      {children}
    </>
  );
}
