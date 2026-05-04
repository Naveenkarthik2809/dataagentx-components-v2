"use client";

import { useState } from "react";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { WorkspaceTopBar } from "@/components/pipeline-workspace/workspace-topbar";
import { PipelineCanvas } from "@/components/pipeline-workspace/pipeline-canvas";
import { InspectorPanel } from "@/components/pipeline-workspace/inspector-panel";
import { FileTreeView } from "@/components/pipeline-workspace/file-tree-view";
import { PipelineRunner } from "@/components/pipeline-workspace/pipeline-runner";
import { DestinationSelector } from "@/components/pipeline-workspace/destination-selector";
import { ColumnMapper } from "@/components/pipeline-workspace/column-mapper";
import { OnboardingOverlay } from "@/components/pipeline-workspace/onboarding-overlay";
import { NodeSidebar } from "@/components/pipeline-workspace/node-sidebar";
import { PipelineOnboarding } from "@/components/pipelines/pipeline-onboarding";

/**
 * Pipeline Builder Page — Shows onboarding template picker first,
 * then transitions to the full workspace builder.
 */
export default function PipelineBuilderPage() {
  const currentPipelineId = usePipelineBuilderStore((s) => s.currentPipelineId);
  const [showOnboarding, setShowOnboarding] = useState(!currentPipelineId);

  const handleTemplateSelect = (templateId: string, runtime: string) => {
    const name =
      templateId === "etl-standard"
        ? "New ETL Pipeline"
        : "New Streaming Pipeline";
    usePipelineBuilderStore.getState().createPipeline({
      project: "Healthcare Analytics",
      name,
      type: templateId === "etl-standard" ? "ETL" : "Streaming",
      version: "1.0",
      environment: runtime === "databricks" ? "Databricks" : "Snowflake",
    });
    setShowOnboarding(false);
  };

  const handleBlank = (runtime: string) => {
    usePipelineBuilderStore.getState().createPipeline({
      project: "Healthcare Analytics",
      name: "Untitled Pipeline",
      type: "ETL",
      version: "1.0",
      environment: runtime === "databricks" ? "Databricks" : "Snowflake",
    });
    setShowOnboarding(false);
  };

  if (showOnboarding && !currentPipelineId) {
    return <PipelineOnboarding onSelect={handleTemplateSelect} onBlank={handleBlank} />;
  }

  return <PipelineWorkspacePage />;
}

/**
 * Pipeline Workspace — Full-page visual ETL builder.
 */
function PipelineWorkspacePage() {
  const { viewMode, inspectorOpen, sidebarOpen } = useWorkspaceStore();

  return (
    <div
      className="flex flex-col overflow-hidden"
      style={{
        marginLeft: "calc(-1 * var(--content-padding))",
        marginRight: "calc(-1 * var(--content-padding))",
        marginBottom: "calc(-1 * var(--content-padding))",
        marginTop: "calc(-1 * var(--content-padding))",
        height: "calc(100vh - var(--topbar-height))",
      }}
    >
      <WorkspaceTopBar />
      <NodeSidebar />
      <div className="flex flex-1 overflow-hidden relative">
        {viewMode === "canvas" ? (
          <PipelineCanvas />
        ) : (
          <FileTreeView />
        )}
        {inspectorOpen && <InspectorPanel />}
      </div>
      <PipelineRunner />
      <DestinationSelector />
      <ColumnMapper />
      <OnboardingOverlay />
    </div>
  );
}
