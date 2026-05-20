"use client";

import { useMemo, useCallback, useEffect } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { usePipelinesStore } from "@/stores/pipelines-store";
import type { Pipeline } from "@/lib/pipeline-workspace/types";

// ── Props ───────────────────────────────────────────────────────────────────

export interface RunTransformationConfigProps {
  nodeId: string;
}

// ── Filtering Logic ─────────────────────────────────────────────────────────

/**
 * Filters pipelines to return only transformation pipelines belonging to the
 * specified project. Used by the Run Transformation node config panel.
 */
export function filterTransformationPipelines(
  pipelines: Pipeline[],
  currentProjectId: string | undefined,
): Pipeline[] {
  if (!currentProjectId) return [];
  return pipelines.filter(
    (p) => p.pipelineType === "transformation" && p.pipelineProjectId === currentProjectId,
  );
}

// ── Component ───────────────────────────────────────────────────────────────

export function RunTransformationConfig({ nodeId }: RunTransformationConfigProps) {
  const updateNodeConfig = useWorkspaceStore((s) => s.updateNodeConfig);
  const node = useWorkspaceStore((s) => s.nodes.find((n) => n.id === nodeId));

  // Get the current pipeline's project ID from the pipeline builder store
  const currentProjectId = usePipelineBuilderStore((s) => {
    const currentId = s.currentPipelineId;
    const pipeline = s.pipelines.find((p) => p.id === currentId);
    return pipeline?.pipelineProjectId;
  });

  // Fetch pipelines from the pipelines store (global data)
  const allPipelines = usePipelinesStore((s) => s.data);
  const fetchByProject = usePipelinesStore((s) => s.fetchByProject);
  const projectPipelines = usePipelinesStore((s) =>
    currentProjectId ? s.projectPipelines[currentProjectId] ?? null : null,
  );
  const loading = usePipelinesStore((s) => s.loading);

  // Fetch project pipelines on mount if not already cached
  useEffect(() => {
    if (currentProjectId && !projectPipelines) {
      fetchByProject(currentProjectId);
    }
  }, [currentProjectId, projectPipelines, fetchByProject]);

  // Use project-scoped pipelines if available, otherwise filter from global data
  const transformationPipelines = useMemo(() => {
    const source = projectPipelines ?? allPipelines;
    return filterTransformationPipelines(source, currentProjectId);
  }, [projectPipelines, allPipelines, currentProjectId]);

  // Current selected transformation pipeline ID from node config
  const selectedPipelineId =
    (node?.config as Record<string, unknown>)?.transformationPipelineId as string | undefined;

  // Handle pipeline selection
  const handlePipelineChange = useCallback(
    (value: string) => {
      updateNodeConfig(nodeId, { transformationPipelineId: value || undefined });
    },
    [nodeId, updateNodeConfig],
  );

  // ── Render ──────────────────────────────────────────────────────────────

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center gap-2">
        <Icon name="play_circle" className="text-purple-600" size={20} />
        <h3 className="text-sm font-semibold text-gray-900">Run Transformation</h3>
      </div>

      <p className="text-xs text-gray-500">
        Select a transformation pipeline from this project to execute as part of the orchestration flow.
      </p>

      {/* Pipeline Selector */}
      <div className="space-y-1.5">
        <label className="block text-xs font-medium text-gray-700">
          Transformation Pipeline
          <span className="ml-0.5 text-red-500">*</span>
        </label>

        {loading ? (
          <div className="flex items-center gap-2 py-2 text-sm text-gray-500">
            <Icon name="progress_activity" className="animate-spin" size={16} />
            Loading pipelines...
          </div>
        ) : transformationPipelines.length === 0 ? (
          /* Empty state */
          <div className="rounded border border-dashed border-gray-200 bg-gray-50 px-4 py-4 text-center">
            <Icon name="info" className="mx-auto text-gray-300" size={24} />
            <p className="mt-2 text-xs text-gray-500">
              No transformation pipelines available in this project
            </p>
            {!currentProjectId && (
              <p className="mt-1 text-xs text-gray-400">
                This pipeline is not associated with a project.
              </p>
            )}
          </div>
        ) : (
          /* Dropdown with filtered pipelines */
          <select
            value={selectedPipelineId ?? ""}
            onChange={(e) => handlePipelineChange(e.target.value)}
            className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="">Select a transformation pipeline...</option>
            {transformationPipelines.map((pipeline) => (
              <option key={pipeline.id} value={pipeline.id}>
                {pipeline.name}
              </option>
            ))}
          </select>
        )}

        <p className="text-xs text-gray-400">
          Only transformation pipelines from the current project are shown
        </p>
      </div>

      {/* Selected pipeline info */}
      {selectedPipelineId && (
        <div className="rounded border border-gray-200 bg-gray-50 p-3 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs text-gray-500">Selected Pipeline</span>
            <span className="text-xs font-medium text-gray-900">
              {transformationPipelines.find((p) => p.id === selectedPipelineId)?.name ?? "Unknown"}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-gray-500">Status</span>
            <span className="text-xs font-medium text-gray-900">
              {transformationPipelines.find((p) => p.id === selectedPipelineId)?.status ?? "—"}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
