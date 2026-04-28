"use client";

import { Suspense, useEffect } from "react";
import { useSideNavState } from "@/components/layout/app-shell";
import { AgentSidebar } from "@/components/agents/agent-sidebar";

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
        <AgentSidebar />
      </Suspense>
      {children}
    </>
  );
}
