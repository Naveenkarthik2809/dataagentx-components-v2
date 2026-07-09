"use client";

import { useState } from "react";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import {
  WorkspaceModal,
  ModalCancelButton,
  ModalPrimaryButton,
} from "./workspace-modal";

interface CreatePipelineModalProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Modal for creating a new pipeline within the current project context.
 * Collects pipeline name and type, then calls createPipeline to persist via the API.
 * Falls back to addTab (local-only) if no project context is available.
 */
export function CreatePipelineModal({ isOpen, onClose }: CreatePipelineModalProps) {
  const [name, setName] = useState("Untitled Pipeline");
  const [pipelineType, setPipelineType] = useState<"orchestration" | "transformation">("orchestration");
  const [creating, setCreating] = useState(false);

  const handleConfirm = async () => {
    const projectId = useWorkspaceStore.getState().projectId;

    if (projectId) {
      // API-first: persist the pipeline to the backend with the current project context
      setCreating(true);
      await usePipelineBuilderStore.getState().createPipeline({
        name,
        pipelineType,
        pipelineProjectId: projectId,
      });
      setCreating(false);
    } else {
      // No project context — fall back to local tab creation
      usePipelineBuilderStore.getState().addTab({ name, pipelineType });
    }

    onClose();
    // Reset form state for next open
    setName("Untitled Pipeline");
    setPipelineType("orchestration");
  };

  const handleCancel = () => {
    onClose();
    // Reset form state for next open
    setName("Untitled Pipeline");
    setPipelineType("orchestration");
  };

  return (
    <WorkspaceModal
      open={isOpen}
      onClose={handleCancel}
      title="Create Pipeline"
      icon="add_circle"
      iconColor="text-primary"
      footer={
        <>
          <ModalCancelButton onClick={handleCancel} />
          <ModalPrimaryButton
            onClick={handleConfirm}
            disabled={name.trim().length === 0 || creating}
          >
            {creating ? "Creating…" : "Create"}
          </ModalPrimaryButton>
        </>
      }
    >
      <div className="px-4 py-4 space-y-4">
        {/* Pipeline Name */}
        <div className="space-y-1">
          <label
            htmlFor="pipeline-name"
            className="block text-xs font-medium text-on-surface-variant"
          >
            Pipeline Name
          </label>
          <input
            id="pipeline-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Enter pipeline name"
            className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>

        {/* Pipeline Type */}
        <div className="space-y-1">
          <label
            htmlFor="pipeline-type"
            className="block text-xs font-medium text-on-surface-variant"
          >
            Pipeline Type
          </label>
          <select
            id="pipeline-type"
            value={pipelineType}
            onChange={(e) => setPipelineType(e.target.value as "orchestration" | "transformation")}
            className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="orchestration">Orchestration Pipeline</option>
            <option value="transformation">Transformation Pipeline</option>
          </select>
        </div>
      </div>
    </WorkspaceModal>
  );
}
