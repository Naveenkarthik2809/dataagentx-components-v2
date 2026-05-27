"use client";

import React from "react";
import { usePipelineValidationStore } from "@/stores/pipeline-validation-store";

interface NodeValidationBadgeProps {
  nodeId: string;
}

/**
 * Node Validation Badge — small colored dot on canvas node indicating validation status.
 *
 * - Red dot: has errors (blocks execution)
 * - Yellow dot: has warnings
 * - No dot: valid or not yet validated
 *
 * Rendered as an overlay on the node card in the canvas.
 */
export function NodeValidationBadge({ nodeId }: NodeValidationBadgeProps) {
  const badge = usePipelineValidationStore((s) => s.nodeValidationMap[nodeId]);

  if (!badge) return null;
  if (badge.valid && badge.warningCount === 0) return null;

  const color = badge.errorCount > 0 ? "bg-red-500" : "bg-amber-500";
  const count = badge.errorCount || badge.warningCount;

  return (
    <div
      className={`absolute -top-1 -right-1 w-4 h-4 ${color} rounded-full flex items-center justify-center shadow-sm border border-white`}
      title={
        badge.errorCount > 0
          ? `${badge.errorCount} error${badge.errorCount > 1 ? "s" : ""}`
          : `${badge.warningCount} warning${badge.warningCount > 1 ? "s" : ""}`
      }
    >
      {count > 0 && (
        <span className="text-[9px] font-bold text-white leading-none">{count > 9 ? "9+" : count}</span>
      )}
    </div>
  );
}
