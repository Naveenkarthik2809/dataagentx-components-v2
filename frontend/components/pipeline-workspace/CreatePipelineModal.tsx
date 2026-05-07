"use client";

import { useState } from "react";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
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
 * Modal for creating a new pipeline tab.
 * Collects pipeline name and type, then calls addTab on the builder store.
 */
export function CreatePipelineModal({ isOpen, onClose }: CreatePipelineModalProps) {
  const [name, setName] = useState("Untitled Pipeline");
  const [pipelineType, setPipelineType] = useState<"orchestration" | "transformation">("orchestration");

  const handleConfirm = () => {
    usePipelineBuilderStore.getState().addTab({ name, pipelineType });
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
            disabled={name.trim().length === 0}
          >
            Create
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
