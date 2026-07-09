"use client";

import React, { useEffect, useRef } from "react";
import { Icon } from "@/components/ui/icon";
import { usePipelineValidationStore } from "@/stores/pipeline-validation-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";

/**
 * Node Hover Popover — appears when hovering over a node on the canvas.
 * Provides quick actions: Run Node, Validate Node, Configure.
 */
export function NodeHoverPopover() {
  const {
    nodePopoverOpen,
    nodePopoverNodeId,
    nodePopoverPosition,
    closeNodePopover,
    runNodeDryRun,
    runNodeValidation,
  } = usePipelineValidationStore();

  const currentPipelineId = usePipelineBuilderStore((s) => s.currentPipelineId);
  const popoverRef = useRef<HTMLDivElement>(null);

  // Close on click outside
  useEffect(() => {
    if (!nodePopoverOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        closeNodePopover();
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [nodePopoverOpen, closeNodePopover]);

  if (!nodePopoverOpen || !nodePopoverNodeId || !nodePopoverPosition) return null;

  const handleRunNode = () => {
    if (!currentPipelineId || !nodePopoverNodeId) return;
    runNodeDryRun(currentPipelineId, nodePopoverNodeId);
    closeNodePopover();
  };

  const handleValidateNode = () => {
    if (!currentPipelineId || !nodePopoverNodeId) return;
    runNodeValidation(currentPipelineId, nodePopoverNodeId);
    closeNodePopover();
  };

  return (
    <div
      ref={popoverRef}
      className="fixed z-50 bg-surface-container-lowest border border-outline-variant/50 rounded-xl shadow-lg overflow-hidden min-w-[160px]"
      style={{
        left: `${nodePopoverPosition.x}px`,
        top: `${nodePopoverPosition.y}px`,
      }}
    >
      <div className="py-1">
        <button
          type="button"
          onClick={handleRunNode}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-on-surface hover:bg-surface-container-high transition-colors"
        >
          <Icon name="play_arrow" size={16} className="text-teal-600" />
          Run Node
        </button>
        <button
          type="button"
          onClick={handleValidateNode}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-on-surface hover:bg-surface-container-high transition-colors"
        >
          <Icon name="verified" size={16} className="text-primary" />
          Validate Node
        </button>
      </div>
    </div>
  );
}
