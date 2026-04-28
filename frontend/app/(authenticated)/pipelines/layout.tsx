"use client";

import { Suspense, useEffect } from "react";
import { useSideNavState } from "@/components/layout/app-shell";
import { PipelineSidebar } from "@/components/pipelines/pipeline-sidebar";

export default function PipelinesLayout({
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
        <PipelineSidebar />
      </Suspense>
      {children}
    </>
  );
}
