"use client";

import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { navigatorPipelines } from "@/lib/mock/generators/project-navigator";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";

const statusMap: Record<string, StatusType> = {
  ACTIVE: "healthy",
  DRAFT: "pending",
  DEPRECATED: "stopped",
};

export function ProjectPipelinesTab() {
  const router = useRouter();
  const openPipeline = usePipelineBuilderStore((s) => s.openPipeline);

  const handleOpenInBuilder = (pipelineId: string) => {
    openPipeline(pipelineId);
    router.push(`/pipelines/builder?id=${pipelineId}`);
  };

  return (
    <div className="flex flex-col gap-3">
      {navigatorPipelines.map((pipeline) => (
        <div
          key={pipeline.id}
          className="bg-surface-container-lowest rounded-lg shadow-card p-5 flex items-center gap-4"
        >
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 mb-1">
              <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">
                {pipeline.name}
              </span>
              <StatusBadge
                status={statusMap[pipeline.status] ?? "pending"}
                label={pipeline.status}
              />
            </div>
            <div className="flex items-center gap-4 text-on-surface-variant">
              <span className="font-label text-[length:var(--text-label-sm)]">
                ETL
              </span>
              <span className="font-label text-[length:var(--text-label-sm)]">
                v1.0
              </span>
              <span className="font-label text-[length:var(--text-label-sm)]">
                {pipeline.childNodes.length} nodes
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleOpenInBuilder(pipeline.id)}
            className="flex items-center gap-2 px-3 py-1.5 bg-primary text-on-primary font-headline text-[length:var(--text-label-sm)] font-medium rounded-full hover:bg-primary/90 transition-colors"
          >
            <Icon name="open_in_new" size={16} />
            Open in Builder
          </button>
        </div>
      ))}
      {navigatorPipelines.length === 0 && (
        <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant text-center py-8">
          No pipelines in this project.
        </p>
      )}
    </div>
  );
}
