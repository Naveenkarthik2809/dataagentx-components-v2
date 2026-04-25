"use client";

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
import { BuilderLandingPage } from "@/components/pipeline-workspace/builder-landing-page";

/**
 * Pipeline Builder Page — Conditional renderer.
 *
 * If no pipeline is selected → renders BuilderLandingPage (create form + pipeline list).
 * If a pipeline is selected → renders PipelineWorkspacePage (canvas workspace).
 */
export default function PipelineBuilderPage() {
  const currentPipelineId = usePipelineBuilderStore((s) => s.currentPipelineId);

  if (!currentPipelineId) {
    return <BuilderLandingPage />;
  }

  return <PipelineWorkspacePage />;
}

/**
 * Pipeline Workspace — Full-page visual ETL builder.
 *
 * Layout:
 *   WorkspaceTopBar (pipeline name, view toggle, env/branch, run/publish)
 *   └─ Node-type bar (Source, Transform, Model, Test, Snapshot, + Browse)
 *   Main area (Canvas or File Tree + Inspector)
 *   PipelineRunner (bottom split-pane: Task Status sidebar + Live Logs / Payload)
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
        height: "calc(100vh - var(--topbar-height))",
      }}
    >
      {/* Workspace TopBar + Node-type bar */}
      <WorkspaceTopBar />

      {/* Main content area */}
      <div className="flex-1 flex overflow-hidden min-h-0">
        {viewMode === "canvas" ? <PipelineCanvas /> : <FileTreeView />}
        {inspectorOpen && <InspectorPanel />}
        {sidebarOpen && <NodeSidebar />}
      </div>

      {/* Pipeline Runner (bottom split-pane) */}
      <PipelineRunner />

      {/* Modals */}
      <DestinationSelector />
      <ColumnMapper />
      <OnboardingOverlay />
    </div>
  );
}
