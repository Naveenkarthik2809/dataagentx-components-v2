"use client";

import { Suspense, useEffect } from "react";
import { useSideNavState } from "@/components/layout/app-shell";
import { AIModelsSidebar } from "@/components/ai-models/ai-models-sidebar";

export default function AiModelsLayout({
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
        <AIModelsSidebar />
      </Suspense>
      {children}
    </>
  );
}
