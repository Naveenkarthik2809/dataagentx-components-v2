"use client";

import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useSideNavState } from "@/components/layout/app-shell";
import { PipelineSidebar } from "@/components/pipelines/pipeline-sidebar";
import { usePipelineCanvasModeStore } from "@/stores/pipeline-canvas-mode-store";

export default function PipelinesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { setHidden } = useSideNavState();
  const searchParams = useSearchParams();
  const mode = searchParams.get("mode");
  const isCanvasMode = mode === "canvas";
  const setCanvasMode = usePipelineCanvasModeStore((s) => s.setCanvasMode);

  useEffect(() => {
    setHidden(true);
    return () => setHidden(false);
  }, [setHidden]);

  // Sync canvas mode to global store so AppShell can react
  useEffect(() => {
    setCanvasMode(isCanvasMode);
    return () => setCanvasMode(false);
  }, [isCanvasMode, setCanvasMode]);

  return (
    <>
      {!isCanvasMode && (
        <Suspense>
          <PipelineSidebar />
        </Suspense>
      )}
      {children}
    </>
  );
}
