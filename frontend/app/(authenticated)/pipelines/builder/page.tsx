"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ReactFlowProvider } from "@xyflow/react";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { useAgentChatStore, llmModels } from "@/stores/agent-chat-store";
import { useSidebarCollapseStore } from "@/stores/sidebar-collapse-store";
import { useSchemaDiscoveryStore } from "@/stores/schema-discovery-store";
import { WorkspaceTopBar } from "@/components/pipeline-workspace/workspace-topbar";
import { PipelineTabBar } from "@/components/pipeline-workspace/pipeline-tab-bar";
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
import { NodeRunDrawer } from "@/components/pipeline-workspace/node-run-drawer";
import { PublishSidebar } from "@/components/pipeline-workspace/publish-sidebar";
import { PANEL_CONSTRAINTS } from "@/lib/pipeline-workspace/types";
import { Icon } from "@/components/ui/icon";
import { useFileSyncStore } from "@/stores/file-sync-store";
import { initForwardSync } from "@/lib/pipeline-workspace/forward-sync";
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

  const idParam = searchParams.get("id");
  const mode = searchParams.get("mode");

  // If ?id= is present with mode=canvas, treat id as a project ID and open the project
  // Otherwise treat it as a pipeline ID for backward compatibility
  const openProject = usePipelineBuilderStore((s) => s.openProject);

  useEffect(() => {
    if (idParam) {
      if (mode === "canvas") {
        // id is a project ID — open all its pipelines as tabs
        openProject(idParam);
      } else if (idParam !== currentPipelineId) {
        // id is a pipeline ID (legacy/direct link)
        openPipeline(idParam);
      }
    }
  }, [idParam, mode, currentPipelineId, openPipeline, openProject]);

  // Determine effective mode: ?id= means canvas, explicit ?mode= is next, else infer from state
  const effectiveMode = idParam
    ? "canvas"
    : mode === "canvas" || mode === "onboarding"
      ? mode
      : currentPipelineId ? "canvas" : "onboarding";

  // Auto-collapse the pipeline sidebar when entering the builder
  useEffect(() => {
    setCollapsed("pipelines", true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (effectiveMode === "onboarding") {
    return <PipelineOnboarding />;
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
  const { viewMode, inspectorOpen, sidebarOpen, contextMenu, configSidebarOpen, panelSizes, setPanelSize, publishSidebarOpen, setPublishSidebarOpen } = useWorkspaceStore();
  const agentChatOpen = useAgentChatStore((s) => s.isOpen);
  const [saveIndicator, setSaveIndicator] = useState(false);

  // Eager schema fetch: pre-warm schema discovery cache when a pipeline is opened
  const fetchSchemaTree = useSchemaDiscoveryStore((s) => s.fetchSchemaTree);
  const currentPipelineId = usePipelineBuilderStore((s) => s.currentPipelineId);
  const pipelines = usePipelineBuilderStore((s) => s.pipelines);
  const currentPipeline = pipelines.find((p) => p.id === currentPipelineId);

  useEffect(() => {
    if (currentPipeline?.systemRuntimeId) {
      fetchSchemaTree({ runtimeId: currentPipeline.systemRuntimeId });
    }
  }, [currentPipeline?.systemRuntimeId, fetchSchemaTree]);

  // Initialize file sync store and forward sync at page level (not just in FileTreeView)
  useEffect(() => {
    const { fileTree, initializeProject } = useFileSyncStore.getState();
    const pipelineName = useWorkspaceStore.getState().pipelineName;
    if (fileTree.name === "") {
      initializeProject(pipelineName || "My Pipeline Project");
      const { tabs } = usePipelineBuilderStore.getState();
      const fsState = useFileSyncStore.getState();
      const wsState = useWorkspaceStore.getState();
      for (const tab of tabs) {
        fsState.addPipelineFolder(tab.id, tab.label);
      }
      const activeTab = tabs.find((t) => t.isActive);
      if (activeTab) {
        for (const node of wsState.nodes) {
          if (node.type === "start") continue;
          useFileSyncStore.getState().addNodeFile(activeTab.id, node.id, node.label, wsState.templateMode || "sql");
        }
      }
      useFileSyncStore.getState().updateReadme(tabs.map((t) => t.label));
    }
  }, []);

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
        className="relative overflow-hidden h-full"
      >
        {/* Canvas area — full screen behind everything */}
        <div className="absolute inset-0 flex">
          {/* D.Ai Chat Sidebar — floating left */}
          {agentChatOpen && (
            <div className="absolute top-[120px] left-3 bottom-3 z-30" style={{ width: `${panelSizes.aiChatWidth}px` }}>
              <div className="relative h-full bg-surface border border-outline/40 rounded-xl shadow-sm overflow-hidden flex flex-col">
                {/* Resize handle — right edge */}
                <div className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize z-10 rounded-r-xl hover:bg-primary/20 active:bg-primary/30 transition-colors" onMouseDown={(e) => {
                  e.preventDefault();
                  const startX = e.clientX;
                  const startWidth = panelSizes.aiChatWidth;
                  const handleMouseMove = (ev: MouseEvent) => {
                    const delta = ev.clientX - startX;
                    const newWidth = Math.min(PANEL_CONSTRAINTS.aiChat.max, Math.max(PANEL_CONSTRAINTS.aiChat.min, startWidth + delta));
                    setPanelSize('aiChatWidth', newWidth);
                  };
                  const handleMouseUp = () => {
                    document.removeEventListener("mousemove", handleMouseMove);
                    document.removeEventListener("mouseup", handleMouseUp);
                    document.body.style.cursor = "";
                  };
                  document.body.style.cursor = "col-resize";
                  document.addEventListener("mousemove", handleMouseMove);
                  document.addEventListener("mouseup", handleMouseUp);
                }} />
                <AgentChatSidebar />
              </div>
            </div>
          )}

          {/* Canvas center */}
          <div className="flex-1 flex flex-col overflow-hidden min-w-0 relative">
            {viewMode === "canvas" ? (
              <ReactFlowCanvas />
            ) : (
              <div className="absolute inset-0 pt-[120px] flex flex-col">
                <div className="flex-1 min-h-0">
                  <div className="h-full">
                    <FileTreeView />
                  </div>
                </div>
              </div>
            )}

            {/* Add Node Sidebar — overlays canvas from left */}
            <AddNodeSidebar />
          </div>

          {/* Right Panel — floating, with resize handle on left edge */}
          {configSidebarOpen && !sidebarOpen && !inspectorOpen && (
            <div className="absolute top-[120px] right-3 bottom-3 z-30" style={{ width: `${panelSizes.configSidebarWidth}px` }}>
              <div className="relative h-full bg-surface border border-outline/40 rounded-xl shadow-sm overflow-hidden flex flex-col">
                <div className="absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize z-10 rounded-l-xl hover:bg-primary/20 active:bg-primary/30 transition-colors" onMouseDown={(e) => {
                  e.preventDefault();
                  const startX = e.clientX;
                  const startWidth = panelSizes.configSidebarWidth;
                  const handleMouseMove = (ev: MouseEvent) => {
                    const delta = startX - ev.clientX;
                    const newWidth = Math.min(PANEL_CONSTRAINTS.configSidebar.max, Math.max(PANEL_CONSTRAINTS.configSidebar.min, startWidth + delta));
                    setPanelSize('configSidebarWidth', newWidth);
                  };
                  const handleMouseUp = () => {
                    document.removeEventListener("mousemove", handleMouseMove);
                    document.removeEventListener("mouseup", handleMouseUp);
                    document.body.style.cursor = "";
                  };
                  document.body.style.cursor = "col-resize";
                  document.addEventListener("mousemove", handleMouseMove);
                  document.addEventListener("mouseup", handleMouseUp);
                }} />
                <DynamicConfigSidebar />
              </div>
            </div>
          )}
          {sidebarOpen && !configSidebarOpen && (
            <div className="absolute top-[120px] right-3 bottom-3 z-30 w-[320px]">
              <div className="relative h-full bg-surface border border-outline/40 rounded-xl shadow-sm overflow-hidden flex flex-col">
                <div className="absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize z-10 rounded-l-xl hover:bg-primary/20 active:bg-primary/30 transition-colors" />
                <NodeSidebar />
              </div>
            </div>
          )}
          {inspectorOpen && !sidebarOpen && !configSidebarOpen && (
            <div className="absolute top-[120px] right-3 bottom-3 z-30 w-[320px]">
              <div className="relative h-full bg-surface border border-outline/40 rounded-xl shadow-sm overflow-hidden flex flex-col">
                <div className="absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize z-10 rounded-l-xl hover:bg-primary/20 active:bg-primary/30 transition-colors" />
                <InspectorPanel />
              </div>
            </div>
          )}
        </div>

        {/* Floating elements — stacked vertically with gap */}
        <div className="absolute top-3 left-3 right-3 z-40 flex flex-col gap-2.5 pointer-events-none">
          {/* Row 1: TopBar — left name pill + right actions pill */}
          <div className="pointer-events-auto">
            <WorkspaceTopBar />
          </div>

          {/* Row 2: Tabs (left) + View switcher (right end) */}
          <div className="pointer-events-auto flex items-center gap-2 w-full">
            <PipelineTabBar />
          </div>
        </div>

        {/* Add node button — floats at same level as chat sidebar top */}
        {viewMode === "canvas" && (
          <div className="absolute z-30 flex items-center gap-1.5" style={{ top: "120px", left: agentChatOpen ? `${panelSizes.aiChatWidth + 24}px` : "15px" }}>
            {!agentChatOpen && (
              <button
                type="button"
                onClick={() => useAgentChatStore.getState().toggleChat()}
                className="w-9 h-9 flex items-center justify-center bg-surface-container-lowest border border-outline/50 rounded-xl shadow-sm hover:bg-surface-container-low transition-colors"
                title="Open D.Ai"
                aria-label="Open D.Ai"
              >
                <Icon name="smart_toy" size={18} className="text-on-surface" />
              </button>
            )}
            <button
              type="button"
              onClick={() => useWorkspaceStore.getState().toggleAddNodeSidebar()}
              className="w-9 h-9 flex items-center justify-center bg-surface-container-lowest border border-outline/50 rounded-xl shadow-sm hover:bg-surface-container-low transition-colors"
              aria-label="Add node"
              title="Add node"
            >
              <Icon name="add" size={18} className="text-on-surface" />
            </button>
          </div>
        )}

        {/* Floating chat input — bottom center */}
        {viewMode === "canvas" && !agentChatOpen && (
          <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-30 w-full max-w-xl px-4">
            <FloatingCanvasChatInput />
          </div>
        )}

        {/* Save indicator */}
        {saveIndicator && (
          <div className="absolute top-3 right-4 z-50 px-2.5 py-1 text-xs text-on-surface-variant bg-surface-container-lowest border border-outline/40 rounded-lg shadow-sm">
            ✓ Saved
          </div>
        )}
        <PipelineRunner />
        <NodeRunDrawer />
        <DestinationSelector />
        <ColumnMapper />
        <OnboardingOverlay />

        {/* Context menu — rendered when right-click triggers it */}
        {contextMenu && <ContextMenu />}

        {/* Publish Sidebar — sliding right panel driven by publishSidebarOpen state */}
        <PublishSidebar
          isOpen={publishSidebarOpen}
          onClose={() => setPublishSidebarOpen(false)}
        />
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
    <div className="bg-surface-container-lowest border border-outline/50 rounded-xl shadow-lg overflow-hidden">
      {/* Input area */}
      <div className="px-4 pt-3.5 pb-1.5">
        <textarea
          ref={textareaRef}
          value={inputValue}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          placeholder={planMode ? "Describe what you want to plan..." : "What would you like to change or create?"}
          rows={1}
          className="w-full bg-transparent text-sm text-on-surface placeholder:text-on-surface-variant/50 border-none resize-none min-h-[24px] max-h-[120px]"
          style={{ height: "auto", outline: "none" }}
        />
      </div>
      {/* Bottom toolbar */}
      <div className="flex items-center justify-between px-3 pb-2.5 pt-0.5">
        {/* Left actions */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            className="p-1.5 text-on-surface-variant/60 hover:text-on-surface rounded-md transition-colors"
            title="Add context"
            aria-label="Add context"
          >
            <Icon name="add" size={16} />
          </button>
          <button
            type="button"
            className="p-1.5 text-on-surface-variant/60 hover:text-on-surface rounded-md transition-colors"
            title="Attach file"
            aria-label="Attach file"
          >
            <Icon name="attach_file" size={16} />
          </button>
        </div>
        {/* Right actions */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => setPlanMode(!planMode)}
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition-colors ${
              planMode ? "bg-primary/10 text-primary" : "text-on-surface-variant/60 hover:text-on-surface"
            }`}
            aria-label="Toggle plan mode"
          >
            <Icon name="psychology" size={14} />
            {planMode && <span>Plan</span>}
          </button>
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
          <button
            type="button"
            className="p-1.5 text-on-surface-variant/60 hover:text-on-surface rounded-md transition-colors"
            title="Settings"
            aria-label="Settings"
          >
            <Icon name="tune" size={16} />
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!inputValue.trim()}
            className="p-1.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low rounded-md transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
            aria-label="Send message"
          >
            <Icon name="arrow_upward" size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
