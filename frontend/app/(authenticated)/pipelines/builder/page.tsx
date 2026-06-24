"use client";

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ReactFlowProvider } from "@xyflow/react";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { useAgentChatStore, llmModels } from "@/stores/agent-chat-store";
import { useSidebarCollapseStore } from "@/stores/sidebar-collapse-store";
import { useSchemaDiscoveryStore } from "@/stores/schema-discovery-store";
import { WorkspaceTopBar } from "@/components/pipeline-workspace/workspace-topbar";
import { AddNodeSidebar } from "@/components/pipeline-workspace/add-node-sidebar";
import { ReactFlowCanvas } from "@/components/pipeline-workspace/react-flow-canvas";
import { ContextMenu } from "@/components/pipeline-workspace/context-menu";
import { InspectorPanel } from "@/components/pipeline-workspace/inspector-panel";
import { FileTreeView } from "@/components/pipeline-workspace/file-tree-view";
import { PipelineRunner } from "@/components/pipeline-workspace/pipeline-runner";
import { DestinationSelector } from "@/components/pipeline-workspace/destination-selector";
import { ColumnMapper } from "@/components/pipeline-workspace/column-mapper";
import { OnboardingOverlay } from "@/components/pipeline-workspace/onboarding-overlay";
import { NodeSidebar } from "@/components/pipeline-workspace/node-sidebar";
import { PipelineOnboarding } from "@/components/pipelines/pipeline-onboarding";
import { AgentChatSidebar } from "@/components/pipeline-workspace/agent-chat-sidebar";
import { ResizablePanel } from "@/components/pipeline-workspace/resizable-panel";
import { DynamicConfigSidebar } from "@/components/pipeline-workspace/dynamic-config-sidebar";
import { FilterBuilderPanel } from "@/components/pipeline-workspace/filter-builder-panel";
import { NodeRunDrawer } from "@/components/pipeline-workspace/node-run-drawer";
import { PublishSidebar } from "@/components/pipeline-workspace/publish-sidebar";
import { VariablePanel } from "@/components/pipelines/variable-panel";
import { PANEL_CONSTRAINTS } from "@/lib/pipeline-workspace/types";
import { ValidationConfigSidebar } from "@/components/pipeline-workspace/validation/validation-config-sidebar";
import { ValidationResultsModal } from "@/components/pipeline-workspace/validation/validation-results-modal";
import { DryRunConfigSidebar } from "@/components/pipeline-workspace/dry-run/dry-run-config-sidebar";
import { DryRunResultsModal } from "@/components/pipeline-workspace/dry-run/dry-run-results-modal";
import { NodeHoverPopover } from "@/components/pipeline-workspace/node-hover-popover";
import { Icon } from "@/components/ui/icon";
import { CloudCredentialWizard } from "@/components/pipelines/cloud-credential-wizard";
import { GitToolbar } from "@/components/pipeline-workspace/git-toolbar";
import { DiffPanel } from "@/components/pipeline-workspace/diff-panel";
import { ConflictResolver } from "@/components/pipeline-workspace/conflict-resolver";
import { GitSidebar } from "@/components/pipeline-workspace/git-sidebar";
import { usePipelineGitStore } from "@/stores/pipeline-git-store";
import { useFileSyncStore } from "@/stores/file-sync-store";
import { usePipelineComponentsStore } from "@/stores/pipeline-components-store";
import { initForwardSync } from "@/lib/pipeline-workspace/forward-sync";
import { generateAllLanguages } from "@/lib/pipeline-workspace/config-code-engine";
import { getAgentChatMockResponse } from "@/lib/pipeline-workspace/mock/mock-agent-chat";
import { AGENT_CHAT_MIN_DELAY, AGENT_CHAT_MAX_DELAY } from "@/lib/pipeline-workspace/constants";

/**
 * Pipeline Builder Page — Uses query params to distinguish modes:
 *   ?mode=onboarding  → template picker / creation flow
 *   ?mode=canvas      → full-screen workspace builder (hides app header, copilot, pipeline sidebar)
 *
 * Defaults to onboarding when no pipeline is active, canvas otherwise.
 */
export default function PipelineBuilderPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentPipelineId = usePipelineBuilderStore((s) => s.currentPipelineId);
  const openPipeline = usePipelineBuilderStore((s) => s.openPipeline);
  const setCollapsed = useSidebarCollapseStore((s) => s.setCollapsed);

  const idParam = searchParams.get("id") || searchParams.get("pipelineId");
  const projectIdParam = searchParams.get("projectId");
  const mode = searchParams.get("mode");
  const openProject = usePipelineBuilderStore((s) => s.openProject);

  // If ?id= is present, load that pipeline ONLY on initial mount or when URL changes
  // Do NOT re-trigger when currentPipelineId changes (e.g., from tab switching)
  const idParamRef = useRef<string | null>(null);
  useEffect(() => {
    if (idParam && idParam !== idParamRef.current) {
      idParamRef.current = idParam;
      openPipeline(idParam);
    }
  }, [idParam, openPipeline]);

  // If ?projectId= is present, open the whole project (all its pipelines as tabs)
  const projectIdParamRef = useRef<string | null>(null);
  useEffect(() => {
    if (projectIdParam && projectIdParam !== projectIdParamRef.current) {
      projectIdParamRef.current = projectIdParam;
      openProject(projectIdParam);
    }
  }, [projectIdParam, openProject]);

  // Determine effective mode: ?id= or ?projectId= means canvas, explicit ?mode= is next, else infer from state
  const effectiveMode = idParam || projectIdParam
    ? "canvas"
    : mode === "canvas" || mode === "onboarding"
      ? mode
      : currentPipelineId ? "canvas" : "onboarding";

  // Show loading state when pipeline data is still being fetched from the backend
  // (e.g., right after an import navigates here with ?pipelineId=)
  const pipelineLoading = usePipelineBuilderStore((s) => s.loading);
  const isPipelineNotReady = effectiveMode === "canvas" && (
    pipelineLoading || (idParam && currentPipelineId !== idParam) || (projectIdParam && !currentPipelineId)
  );

  // Auto-collapse the pipeline sidebar when entering the builder
  useEffect(() => {
    setCollapsed("pipelines", true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (effectiveMode === "onboarding") {
    return <PipelineOnboarding />;
  }

  if (isPipelineNotReady) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4">
        <Icon name="progress_activity" size={32} className="text-primary animate-spin" />
        <p className="font-body text-sm text-on-surface-variant">Loading pipeline…</p>
      </div>
    );
  }

  return <PipelineWorkspacePage />;
}

/**
 * Pipeline Workspace — Full-page visual ETL builder.
 *
 * Layout: TopBar → TabBar → [Chat | Canvas + AddNodeSidebar | ConfigSidebar | NodeSidebar | Inspector] → Runner
 * Config Sidebar shows when a node is selected. Add Node Sidebar overlays from the left.
 */
function PipelineWorkspacePage() {
  const { viewMode, inspectorOpen, sidebarOpen, contextMenu, configSidebarOpen, panelSizes, setPanelSize, publishSidebarOpen, setPublishSidebarOpen, variablesPanelOpen, setVariablesPanelOpen } = useWorkspaceStore();
  const agentChatOpen = useAgentChatStore((s) => s.isOpen);
  const projectId = useWorkspaceStore((s) => s.projectId);
  const [saveIndicator, setSaveIndicator] = useState(false);
  const [cloudWizardOpen, setCloudWizardOpen] = useState(false);

  // Git panel state: diff panel (side panel) and conflict resolver (full overlay)
  const diffPanelOpen = usePipelineGitStore((s) => s.diffPanelOpen);
  const conflictResolverOpen = usePipelineGitStore((s) => s.conflictResolverOpen);
  const gitSidebarPanel = usePipelineGitStore((s) => s.sidebarPanel);

  // Ensure agent chat sidebar is open by default when entering the workspace
  useEffect(() => {
    useAgentChatStore.getState().openChat();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Right offset for floating action buttons — shifts left to avoid overlap with open right panels.
  // Config sidebar, variables panel, cloud wizard, and publish sidebar are all absolutely positioned
  // at right-3 (12px), so the buttons must clear their width.
  // NodeSidebar / InspectorPanel are flex siblings so the canvas area shrinks naturally.
  const floatingButtonsRight = useMemo(() => {
    const EDGE = 12;
    const GAP = 8;
    if (configSidebarOpen && !sidebarOpen && !inspectorOpen) {
      return EDGE + panelSizes.configSidebarWidth + GAP;
    }
    if (variablesPanelOpen || cloudWizardOpen) return EDGE + 380 + GAP;
    if (publishSidebarOpen) return EDGE + 320 + GAP;
    return EDGE;
  }, [configSidebarOpen, sidebarOpen, inspectorOpen, panelSizes.configSidebarWidth, variablesPanelOpen, cloudWizardOpen, publishSidebarOpen]);

  // Eager schema fetch: pre-warm schema discovery cache when a pipeline is opened
  const fetchSchemaTree = useSchemaDiscoveryStore((s) => s.fetchSchemaTree);
  const currentPipelineId = usePipelineBuilderStore((s) => s.currentPipelineId);
  const pipelines = usePipelineBuilderStore((s) => s.pipelines);
  const currentPipeline = pipelines.find((p) => p.id === currentPipelineId);

  const effectiveRuntimeId = useMemo(() => {
    let runtimeId = currentPipeline?.systemRuntimeId;
    if (!runtimeId && currentPipeline?.pipelineProjectId) {
      const sibling = pipelines.find(
        (p) => p.pipelineProjectId === currentPipeline.pipelineProjectId && p.systemRuntimeId
      );
      runtimeId = sibling?.systemRuntimeId;
    }
    return runtimeId;
  }, [currentPipeline?.systemRuntimeId, currentPipeline?.pipelineProjectId, pipelines]);

  useEffect(() => {
    if (effectiveRuntimeId) {
      fetchSchemaTree({ runtimeId: effectiveRuntimeId });
    }
  }, [effectiveRuntimeId, fetchSchemaTree]);

  // ── Git integration: Load git config when pipeline opens ────────────────
  const loadGitConfig = usePipelineGitStore((s) => s.loadGitConfig);
  const openPipelineForReload = usePipelineBuilderStore((s) => s.openPipeline);

  useEffect(() => {
    if (currentPipelineId) {
      loadGitConfig(currentPipelineId);
    }
    // Reset git store when pipeline changes or unmounts
    return () => {
      usePipelineGitStore.getState().reset();
    };
  }, [currentPipelineId, loadGitConfig]);

  // ── Git integration: Reload pipeline after branch switch or pull (no conflicts) ──
  // Initialize file sync store when project/pipeline context changes.
  // Re-initializes the virtual file tree whenever the project switches.
  useEffect(() => {
    const { initializeProject } = useFileSyncStore.getState();
    const wsState = useWorkspaceStore.getState();
    const { tabs } = usePipelineBuilderStore.getState();
    const projectName = wsState.projectName || wsState.pipelineName || "My Pipeline Project";

    // Always re-initialize when this effect runs (project/pipeline changed)
    initializeProject(projectName);

    const fsState = useFileSyncStore.getState();
    for (const tab of tabs) {
      fsState.addPipelineFolder(tab.id, tab.label);
    }
    const activeTab = tabs.find((t) => t.isActive);
    if (activeTab) {
      for (const node of wsState.nodes) {
        if (node.type === "start") continue;
        useFileSyncStore.getState().addNodeFile(activeTab.id, node.id, node.label, wsState.templateMode || "sql");
      }

      // Generate code for all existing nodes using local engine on load.
      // API code generation is deferred to when the user opens the Code tab.
      const nodesToCode = wsState.nodes.filter((n) => n.type !== "start");
      const applyUserModifiedCode = () => {
        const loadedComponents = usePipelineComponentsStore.getState().componentsMap[currentPipelineId ?? ""] ?? {};
        const fsState = useFileSyncStore.getState();
        const selectedLang = useWorkspaceStore.getState().selectedCodeLanguage ?? "sql";
        for (const node of nodesToCode) {
          const compData = loadedComponents[node.id];
          if (compData?.codeModified && compData.code) {
            const userCode = compData.code;
            const userLangs = { sql: userCode, python: userCode, yaml: "", json: "", snowsql: userCode };
            fsState.updateNodeFileContent(activeTab.id, node.id, userLangs[selectedLang], userLangs);
          }
        }
      };

      for (const node of nodesToCode) {
        const langs = node.config.generatedCode ?? generateAllLanguages(node);
        const selectedLang = useWorkspaceStore.getState().selectedCodeLanguage ?? "sql";
        useFileSyncStore.getState().updateNodeFileContent(activeTab.id, node.id, langs[selectedLang], langs);
        if (!node.config.generatedCode) {
          useWorkspaceStore.getState().updateNodeConfig(node.id, { generatedCode: langs });
        }
      }

      // Apply user-modified code now (if components are already loaded)
      applyUserModifiedCode();

      // Also subscribe to components store to apply when loadFromBackend completes
      const unsub = usePipelineComponentsStore.subscribe(() => {
        applyUserModifiedCode();
        unsub(); // Only run once
      });
    }
    useFileSyncStore.getState().updateReadme(tabs.map((t) => t.label));
  }, [projectId, currentPipelineId]);

  // Initialize forward sync (canvas → file tree) at page level
  useEffect(() => {
    const unsubscribe = initForwardSync();
    return unsubscribe;
  }, []);

  // Auto-save workspace state to pipeline builder store (debounced 300ms)
  useEffect(() => {
    let timeoutId: NodeJS.Timeout | null = null;

    const unsubscribe = useWorkspaceStore.subscribe((state) => {
      if (timeoutId) clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        const currentPipelineId = usePipelineBuilderStore.getState().currentPipelineId;
        if (!currentPipelineId) return;

        usePipelineBuilderStore.setState((s) => ({
          pipelineCanvasMap: {
            ...s.pipelineCanvasMap,
            [currentPipelineId]: { nodes: state.nodes, connections: state.connections },
          },
          pipelines: s.pipelines.map((p) =>
            p.id === currentPipelineId
              ? { ...p, nodeCount: state.nodes.length, connectionCount: state.connections.length, lastUpdated: "Just now" }
              : p,
          ),
        }));

        // Show "Saved" indicator briefly
        setSaveIndicator(true);
        setTimeout(() => setSaveIndicator(false), 2000);
      }, 300);
    });

    return () => {
      unsubscribe();
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, []);

  // Save all progress to backend when leaving the canvas (unmount or beforeunload)
  useEffect(() => {
    const handleBeforeUnload = () => {
      // Fire-and-forget save on browser close/refresh
      usePipelineBuilderStore.getState().saveAllProgress();
    };

    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      // Save all progress when the workspace component unmounts (navigating away)
      usePipelineBuilderStore.getState().saveAllProgress();
    };
  }, []);

  return (
    <ReactFlowProvider>
      <div
        className="relative flex flex-col overflow-hidden h-full"
      >
        {saveIndicator && (
          <div className="absolute top-2 right-4 z-50 px-2 py-1 text-xs text-on-surface-variant bg-surface-container rounded shadow-sm animate-in fade-in duration-200">
            ✓ Saved
          </div>
        )}
        <div className="flex flex-1 overflow-hidden relative">
          {/* Canvas area — fills full space */}
          <div className="flex-1 flex flex-col overflow-hidden min-w-0 relative">
            {viewMode === "canvas" ? (
              <ReactFlowCanvas />
            ) : (
              <FileTreeView />
            )}

            {/* D.Ai Sidebar — floating panel inside canvas */}
            {agentChatOpen && (
              <div
                className="absolute top-[64px] left-3 bottom-3 z-40 bg-surface-container-lowest/95 backdrop-blur-sm border border-outline/40 rounded-2xl shadow-lg overflow-hidden flex flex-col transition-all duration-200"
                style={{ width: `${panelSizes.aiChatWidth}px`, maxWidth: "50vw" }}
              >
                {/* Resize handle — right edge, visible on hover */}
                <div
                  className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize opacity-0 hover:opacity-100 hover:bg-primary/30 active:opacity-100 active:bg-primary/50 z-10 transition-opacity rounded-r-2xl"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    const startX = e.clientX;
                    const startWidth = panelSizes.aiChatWidth;
                    const handleMouseMove = (ev: MouseEvent) => {
                      const delta = ev.clientX - startX;
                      const newWidth = Math.min(Math.max(startWidth + delta, PANEL_CONSTRAINTS.aiChat.min), window.innerWidth * 0.5);
                      setPanelSize('aiChatWidth', newWidth);
                    };
                    const handleMouseUp = () => {
                      document.removeEventListener('mousemove', handleMouseMove);
                      document.removeEventListener('mouseup', handleMouseUp);
                    };
                    document.addEventListener('mousemove', handleMouseMove);
                    document.addEventListener('mouseup', handleMouseUp);
                  }}
                />
                <AgentChatSidebar />
              </div>
            )}

            {/* Floating workspace topbar — overlays inside the canvas */}
            <div className="absolute top-3 left-3 right-3 z-40">
              <WorkspaceTopBar />
            </div>

            {/* Floating Agent button — left side, only in canvas mode when chat is closed */}
            {viewMode === "canvas" && !agentChatOpen && (
              <button
                type="button"
                onClick={() => useAgentChatStore.getState().toggleChat()}
                className="absolute top-[60px] left-3 z-30 w-10 h-10 flex items-center justify-center bg-primary text-on-primary rounded-xl shadow-brutalist hover:opacity-90 transition-opacity"
                title="Agent"
                aria-label="Open D.Ai"
              >
                <Icon name="smart_toy" size={20} />
              </button>
            )}

            {/* Floating canvas action buttons — only in canvas mode, horizontal row on right edge */}
            {viewMode === "canvas" && (
            <div
              className="absolute top-[60px] z-30 flex flex-row items-center gap-2"
              style={{ right: `${floatingButtonsRight}px`, transition: "right 200ms ease-in-out" }}
            >
              {/* Add Node button */}
              <button
                type="button"
                onClick={() => useWorkspaceStore.getState().toggleAddNodeSidebar()}
                className="w-10 h-10 flex items-center justify-center border border-outline-variant bg-surface-container-lowest/90 rounded-xl shadow-brutalist hover:bg-surface-container-high transition-colors"
                aria-label="Add node"
                title="Add node"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <line x1="12" y1="5" x2="12" y2="19" />
                  <line x1="5" y1="12" x2="19" y2="12" />
                </svg>
              </button>

              {/* Variables button */}
              <button
                type="button"
                onClick={() => setVariablesPanelOpen(!variablesPanelOpen)}
                className={`w-10 h-10 flex items-center justify-center border rounded-xl shadow-brutalist transition-colors ${
                  variablesPanelOpen
                    ? "bg-primary text-on-primary border-primary"
                    : "border-outline-variant bg-surface-container-lowest/90 hover:bg-surface-container-high"
                }`}
                aria-label="Variables"
                title="Variables"
              >
                <Icon name="data_object" size={20} />
              </button>

              {/* Cloud Credentials button */}
              <button
                type="button"
                onClick={() => setCloudWizardOpen(true)}
                className="w-10 h-10 flex items-center justify-center border border-outline-variant bg-surface-container-lowest/90 rounded-xl shadow-brutalist hover:bg-surface-container-high transition-colors"
                aria-label="Cloud Credentials"
                title="Cloud Credentials"
              >
                <Icon name="cloud" size={20} />
              </button>

            </div>
            )}

            {/* Add Node Sidebar — absolutely positioned, overlays the canvas from left */}
            <AddNodeSidebar />

            {/* Floating chat input — centered at bottom of canvas, shown when chat sidebar is closed */}
            {viewMode === "canvas" && (
              <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-30 w-full max-w-2xl px-4">
                <FloatingCanvasChatInput />
              </div>
            )}
          </div>

          {/* Right Panel — mutually exclusive: Config Sidebar OR NodeSidebar OR Inspector */}
          {configSidebarOpen && !sidebarOpen && !inspectorOpen && (
            <div
              className="absolute top-[64px] right-3 bottom-3 z-40 bg-surface-container-lowest/95 backdrop-blur-sm border border-outline/40 rounded-2xl shadow-lg overflow-hidden flex flex-col transition-all duration-200"
              style={{ width: `${panelSizes.configSidebarWidth}px`, maxWidth: "50vw" }}
            >
              {/* Resize handle — left edge, visible on hover */}
              <div
                className="absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize opacity-0 hover:opacity-100 hover:bg-primary/30 active:opacity-100 active:bg-primary/50 z-10 transition-opacity rounded-l-2xl"
                onMouseDown={(e) => {
                  e.preventDefault();
                  const startX = e.clientX;
                  const startWidth = panelSizes.configSidebarWidth;
                  const handleMouseMove = (ev: MouseEvent) => {
                    const delta = startX - ev.clientX;
                    const newWidth = Math.min(Math.max(startWidth + delta, PANEL_CONSTRAINTS.configSidebar.min), window.innerWidth * 0.5);
                    setPanelSize('configSidebarWidth', newWidth);
                  };
                  const handleMouseUp = () => {
                    document.removeEventListener('mousemove', handleMouseMove);
                    document.removeEventListener('mouseup', handleMouseUp);
                  };
                  document.addEventListener('mousemove', handleMouseMove);
                  document.addEventListener('mouseup', handleMouseUp);
                }}
              />
              <DynamicConfigSidebar />
            </div>
          )}
          {sidebarOpen && !configSidebarOpen && (
            <div
              className="absolute top-[64px] right-3 bottom-3 z-40 bg-surface-container-lowest/95 backdrop-blur-sm border border-outline/40 rounded-2xl shadow-lg overflow-hidden flex flex-col transition-all duration-200"
              style={{ width: "480px", maxWidth: "50vw" }}
            >
              {/* Resize handle — left edge, visible on hover */}
              <div
                className="absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize opacity-0 hover:opacity-100 hover:bg-primary/30 active:opacity-100 active:bg-primary/50 z-10 transition-opacity rounded-l-2xl"
                onMouseDown={(e) => {
                  e.preventDefault();
                  const panel = e.currentTarget.parentElement;
                  if (!panel) return;
                  const startX = e.clientX;
                  const startWidth = panel.offsetWidth;
                  const handleMouseMove = (ev: MouseEvent) => {
                    const delta = startX - ev.clientX;
                    const newWidth = Math.min(Math.max(startWidth + delta, 360), window.innerWidth * 0.5);
                    panel.style.width = `${newWidth}px`;
                  };
                  const handleMouseUp = () => {
                    document.removeEventListener('mousemove', handleMouseMove);
                    document.removeEventListener('mouseup', handleMouseUp);
                  };
                  document.addEventListener('mousemove', handleMouseMove);
                  document.addEventListener('mouseup', handleMouseUp);
                }}
              />
              <NodeSidebar />
            </div>
          )}
          {inspectorOpen && !sidebarOpen && !configSidebarOpen && (
            <div
              className="absolute top-[64px] right-3 bottom-3 z-40 bg-surface-container-lowest/95 backdrop-blur-sm border border-outline/40 rounded-2xl shadow-lg overflow-hidden flex flex-col transition-all duration-200"
              style={{ width: "320px", maxWidth: "50vw" }}
            >
              {/* Resize handle — left edge, visible on hover */}
              <div
                className="absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize opacity-0 hover:opacity-100 hover:bg-primary/30 active:opacity-100 active:bg-primary/50 z-10 transition-opacity rounded-l-2xl"
                onMouseDown={(e) => {
                  e.preventDefault();
                  const panel = e.currentTarget.parentElement;
                  if (!panel) return;
                  const startX = e.clientX;
                  const startWidth = panel.offsetWidth;
                  const handleMouseMove = (ev: MouseEvent) => {
                    const delta = startX - ev.clientX;
                    const newWidth = Math.min(Math.max(startWidth + delta, 280), window.innerWidth * 0.5);
                    panel.style.width = `${newWidth}px`;
                  };
                  const handleMouseUp = () => {
                    document.removeEventListener('mousemove', handleMouseMove);
                    document.removeEventListener('mouseup', handleMouseUp);
                  };
                  document.addEventListener('mousemove', handleMouseMove);
                  document.addEventListener('mouseup', handleMouseUp);
                }}
              />
              <InspectorPanel />
            </div>
          )}
        </div>
        <PipelineRunner />
        <NodeRunDrawer />
        <DestinationSelector />
        <ColumnMapper />
        <FilterBuilderPanel />
        <OnboardingOverlay />

        {/* Context menu — rendered when right-click triggers it */}
        {contextMenu && <ContextMenu />}

        {/* Publish Sidebar — sliding right panel driven by publishSidebarOpen state */}
        <PublishSidebar
          isOpen={publishSidebarOpen}
          onClose={() => setPublishSidebarOpen(false)}
        />

        {/* Cloud Credential Wizard — floating right sidebar panel */}
        {cloudWizardOpen && (
          <div className="absolute top-[64px] right-3 bottom-3 z-40 w-[380px] max-w-[50vw] bg-surface-container-lowest/95 backdrop-blur-sm border border-outline/40 rounded-2xl shadow-lg overflow-hidden">
            <CloudCredentialWizard
              open={cloudWizardOpen}
              onClose={() => setCloudWizardOpen(false)}
            />
          </div>
        )}

        {/* Variables Panel — floating right panel for pipeline variable management */}
        {variablesPanelOpen && (
          <div className="absolute top-[64px] right-3 bottom-3 z-40 w-[380px] max-w-[50vw] bg-surface-container-lowest/95 backdrop-blur-sm border border-outline/40 rounded-2xl shadow-lg flex flex-col overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-outline/20 shrink-0">
              <div className="flex items-center gap-2">
                <Icon name="data_object" size={18} className="text-primary" />
                <span className="font-medium text-sm text-on-surface">Variables</span>
              </div>
              <button
                type="button"
                onClick={() => setVariablesPanelOpen(false)}
                className="p-1.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low rounded-lg transition-colors"
                aria-label="Close variables panel"
              >
                <Icon name="close" size={16} />
              </button>
            </div>
            {/* Content */}
            <div className="flex-1 overflow-y-auto p-4">
              <VariablePanel projectId={projectId ?? ""} />
            </div>
          </div>
        )}

        {/* Validation Config Sidebar */}
        <ValidationConfigSidebar />

        {/* Dry Run Config Sidebar */}
        <DryRunConfigSidebar />

        {/* Validation Results Modal */}
        <ValidationResultsModal />

        {/* Dry Run Results Modal */}
        <DryRunResultsModal />

        {/* Node Hover Popover */}
        <NodeHoverPopover />

        {/* Git Sidebar — floating right panel for commit, compare, create-branch, conflicts */}
        {gitSidebarPanel && <GitSidebar panel={gitSidebarPanel} />}

        {/* Diff Panel — side panel sliding from right, driven by usePipelineGitStore.diffPanelOpen */}
        {diffPanelOpen && <DiffPanel />}

        {/* Conflict Resolver — modal overlay when conflicts are detected */}
        {conflictResolverOpen && currentPipelineId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/50 backdrop-blur-sm animate-in fade-in duration-150">
            <div className="relative w-full max-w-5xl h-[85vh] bg-surface rounded-2xl shadow-2xl border border-outline-variant/30 flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
              <ConflictResolver pipelineId={currentPipelineId} />
            </div>
          </div>
        )}
      </div>
    </ReactFlowProvider>
  );
}

/**
 * FloatingCanvasChatInput — Centered floating input on the canvas.
 * Mirrors all behaviors from the old sidebar input: plan mode toggle,
 * model selector, typing simulation with mock responses, shared store state.
 * On submit it opens the AgentChatSidebar and sends the message + simulated response.
 */
function FloatingCanvasChatInput() {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const {
    inputValue,
    activeModelId,
    sendMessage,
    setActiveModel,
    setInputValue,
  } = useAgentChatStore();
  const [planMode, setPlanMode] = useState(false);

  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInputValue(e.target.value);
    const textarea = e.target;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 120)}px`;
  }, [setInputValue]);

  const handleSubmit = useCallback(() => {
    const trimmed = inputValue.trim();
    if (!trimmed) return;

    // Open the chat sidebar
    const chatStore = useAgentChatStore.getState();
    if (!chatStore.isOpen) {
      chatStore.toggleChat();
    }

    // Send user message
    sendMessage(trimmed);

    // Reset textarea height
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }

    // Simulate AI response with typing delay (same as old sidebar)
    useAgentChatStore.getState().setIsTyping(true);
    const delay = AGENT_CHAT_MIN_DELAY + Math.random() * (AGENT_CHAT_MAX_DELAY - AGENT_CHAT_MIN_DELAY);
    setTimeout(() => {
      useAgentChatStore.getState().setIsTyping(false);
      const response = getAgentChatMockResponse(trimmed, planMode);
      useAgentChatStore.setState((state) => ({
        messages: [...state.messages, {
          id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
          role: "assistant" as const,
          content: response,
          timestamp: new Date().toISOString(),
        }],
      }));
    }, delay);
  }, [inputValue, sendMessage, planMode]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  }, [handleSubmit]);

  return (
    <div className="bg-surface-container-lowest border border-outline-variant backdrop-blur-md rounded-2xl shadow-card-hover overflow-hidden">
      {/* Input area */}
      <div className="px-4 pt-4 pb-2">
        <textarea
          ref={textareaRef}
          value={inputValue}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          placeholder={planMode ? "Describe what you want to plan..." : "What would you like to change or create?"}
          rows={1}
          className="w-full bg-transparent text-sm text-on-surface placeholder:text-on-surface-variant/60 border-none resize-none min-h-[28px] max-h-[120px]"
          style={{ height: "auto", outline: "none" }}
        />
      </div>
      {/* Bottom toolbar */}
      <div className="flex items-center justify-between px-4 pb-3 pt-1 border-t border-outline-variant">
        {/* Left actions */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="p-1.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high rounded-md transition-colors"
            title="Add context"
            aria-label="Add context"
          >
            <Icon name="add" size={18} />
          </button>
          <button
            type="button"
            className="p-1.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high rounded-md transition-colors"
            title="Attach file"
            aria-label="Attach file"
          >
            <Icon name="attach_file" size={18} />
          </button>
        </div>
        {/* Right actions */}
        <div className="flex items-center gap-1">
          {/* Plan mode toggle */}
          <button
            type="button"
            onClick={() => setPlanMode(!planMode)}
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs font-label uppercase tracking-widest transition-colors ${
              planMode ? "bg-primary/10 text-primary" : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high"
            }`}
            aria-label="Toggle plan mode"
          >
            <Icon name="psychology" size={16} />
            {planMode && <span>Plan</span>}
          </button>
          {/* Model selector */}
          <select
            value={activeModelId ?? ""}
            onChange={(e) => setActiveModel(e.target.value)}
            className="bg-transparent border-none text-xs font-medium text-on-surface-variant focus:outline-none cursor-pointer px-1 py-1"
            aria-label="Select AI model"
          >
            {llmModels.length === 0 && (
              <option value="" disabled>No models</option>
            )}
            {llmModels.map((model) => (
              <option key={model.id} value={model.id}>
                {model.name}
              </option>
            ))}
          </select>
          {/* Settings */}
          <button
            type="button"
            className="p-1.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high rounded-md transition-colors"
            title="Settings"
            aria-label="Settings"
          >
            <Icon name="tune" size={18} />
          </button>
          {/* Send */}
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!inputValue.trim()}
            className="p-1.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high rounded-md transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            aria-label="Send message"
          >
            <Icon name="arrow_upward" size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}
