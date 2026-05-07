"use client";

import { Icon } from "@/components/ui/icon";

interface PipelineTypeIndicatorProps {
  pipelineType: "orchestration" | "transformation";
}

/**
 * PipelineTypeIndicator — Compact icon badge indicating whether a pipeline
 * is an orchestration or transformation type. Designed to sit inside tabs.
 */
export function PipelineTypeIndicator({ pipelineType }: PipelineTypeIndicatorProps) {
  const isOrchestration = pipelineType === "orchestration";

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 ${
        isOrchestration ? "text-primary" : "text-tertiary"
      }`}
      title={isOrchestration ? "Orchestration Pipeline" : "Transformation Pipeline"}
      aria-label={isOrchestration ? "Orchestration Pipeline" : "Transformation Pipeline"}
    >
      <Icon
        name={isOrchestration ? "account_tree" : "swap_horiz"}
        size={14}
        ariaHidden={false}
      />
    </span>
  );
}
