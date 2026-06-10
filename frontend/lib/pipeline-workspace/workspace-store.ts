/**
 * Pipeline Workspace — Zustand store.
 * Single store managing canvas nodes, connections, selection, execution, drafts, and UI state.
 */

import { create } from "zustand";
import type { SupportedLanguage } from "./file-sync-types";
import { usePipelineNodeTypesStore } from "@/stores/pipeline-node-types-store";
import type {
  CanvasNode,
  CanvasConnection,
  NodeType,
  Position,
  PipelineExecution,
  ExecutionPhase,
  ViewMode,
  TemplateMode,
  EnvironmentType,
  LoadType,
  ColumnMapping,
  SidebarTab,
  RuntimeEnvironment,
  LogLine,
  ExecutionMetrics,
  ValidationError,
  NodeConfigSchema,
  NodeCategory,
  NodeRunResult,
  PanelSizes,
  PipelineDraft,
} from "./types";

export type { SupportedLanguage } from "./file-sync-types";
import { PANEL_CONSTRAINTS } from "./types";
import { validateEnvironment } from "./environment-validator";
import {
  mockColumnMappings,
  createMockExecution,
} from "./mock-data";
import { generateLogs, generateMetrics } from "./mock/mock-execution-data";
import {
  createConfigExecution,
  generateConfigLogs,
  generateConfigMetrics,
} from "./mock/config-execution-engine";
import { toast } from "sonner";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { usePipelineProjectsStore } from "@/stores/pipeline-projects-store";
import { isConnectionValid } from "./connection-validation";

// ── Helpers ─────────────────────────────────────────────────────────────────

function genNodeId() {
  return `node-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}
function genConnId() {
  return `conn-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

const NODE_DEFAULT_WIDTH = 180;
const NODE_DEFAULT_HEIGHT = 48;
const NODE_PADDING = 20; // minimum gap between nodes

/**
 * Check if two rectangles overlap (with padding).
 */
function rectsOverlap(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
  padding: number
): boolean {
  return !(
    a.x + a.w + padding <= b.x ||
    b.x + b.w + padding <= a.x ||
    a.y + a.h + padding <= b.y ||
    b.y + b.h + padding <= a.y
  );
}

/**
 * Find a position for a new node that doesn't overlap with existing nodes.
 * Tries the requested position first, then searches nearby positions in a spiral pattern.
 */
function findNonOverlappingPosition(
  requestedPos: Position,
  existingNodes: CanvasNode[],
  nodeWidth = NODE_DEFAULT_WIDTH,
  nodeHeight = NODE_DEFAULT_HEIGHT
): Position {
  if (existingNodes.length === 0) return requestedPos;

  const newRect = { x: requestedPos.x, y: requestedPos.y, w: nodeWidth, h: nodeHeight };

  const hasOverlap = existingNodes.some((node) =>
    rectsOverlap(newRect, { x: node.position.x, y: node.position.y, w: node.width, h: node.height }, NODE_PADDING)
  );

  if (!hasOverlap) return requestedPos;

  // Spiral outward to find an empty spot
  const stepX = nodeWidth + NODE_PADDING;
  const stepY = nodeHeight + NODE_PADDING;

  for (let ring = 1; ring <= 10; ring++) {
    // Try positions below, right, above, left in expanding rings
    const candidates: Position[] = [
      { x: requestedPos.x, y: requestedPos.y + stepY * ring },           // below
      { x: requestedPos.x + stepX * ring, y: requestedPos.y },           // right
      { x: requestedPos.x, y: requestedPos.y - stepY * ring },           // above
      { x: requestedPos.x - stepX * ring, y: requestedPos.y },           // left
      { x: requestedPos.x + stepX * ring, y: requestedPos.y + stepY * ring }, // bottom-right
      { x: requestedPos.x - stepX * ring, y: requestedPos.y + stepY * ring }, // bottom-left
      { x: requestedPos.x + stepX * ring, y: requestedPos.y - stepY * ring }, // top-right
      { x: requestedPos.x - stepX * ring, y: requestedPos.y - stepY * ring }, // top-left
    ];

    for (const candidate of candidates) {
      // Skip negative positions (off-canvas)
      if (candidate.x < 0 || candidate.y < 0) continue;

      const candidateRect = { x: candidate.x, y: candidate.y, w: nodeWidth, h: nodeHeight };
      const overlaps = existingNodes.some((node) =>
        rectsOverlap(candidateRect, { x: node.position.x, y: node.position.y, w: node.width, h: node.height }, NODE_PADDING)
      );

      if (!overlaps) return candidate;
    }
  }

  // Fallback: offset below all existing nodes
  const maxY = Math.max(...existingNodes.map((n) => n.position.y + n.height));
  return { x: requestedPos.x, y: maxY + NODE_PADDING };
}

/**
 * Check if a node is a "Run Transformation" custom node.
 */
function isRunTransformationNode(node: CanvasNode): boolean {
  return (
    node.type === "custom" &&
    (node.config as Record<string, unknown>)?.action === "run-transformation"
  );
}

/**
 * Resolves a "Run Transformation" node into the nodes and connections of the
 * referenced transformation pipeline. Returns the sub-pipeline's nodes and
 * connections if found, otherwise returns the original node in an array.
 */
function resolveTransformationPipelineNodes(node: CanvasNode): {
  nodes: CanvasNode[];
  connections: CanvasConnection[];
} {
  const pipelineId = node.config.transformationPipelineId;
  if (!pipelineId) {
    return { nodes: [node], connections: [] };
  }

  const builderState = usePipelineBuilderStore.getState();
  const canvasState = builderState.pipelineCanvasMap[pipelineId];

  if (!canvasState || canvasState.nodes.length === 0) {
    return { nodes: [node], connections: [] };
  }

  return {
    nodes: canvasState.nodes,
    connections: canvasState.connections,
  };
}

/**
 * Expands the given nodes list by replacing any "Run Transformation" nodes
 * with the nodes from their referenced transformation pipeline.
 * Retrieves pipeline variables from the parent project's settings.parameters.
 * Returns the expanded nodes, combined connections, and pipeline variables for execution.
 *
 * Validates: Requirements 5.1, 5.2, 5.3, 5.4
 */
function expandRunTransformationNodes(
  nodes: CanvasNode[],
  connections: CanvasConnection[],
  projectId: string | null
): { nodes: CanvasNode[]; connections: CanvasConnection[]; pipelineVariables: Record<string, string> } {
  // Retrieve pipeline variables from the project store
  let pipelineVariables: Record<string, string> = {};
  if (projectId) {
    const projectsStore = usePipelineProjectsStore.getState();
    const project = projectsStore.data.find((p) => p.id === projectId);
    if (project?.settings?.parameters) {
      pipelineVariables = project.settings.parameters as Record<string, string>;
    }
  }

  const expandedNodes: CanvasNode[] = [];
  const expandedConnections: CanvasConnection[] = [...connections];

  for (const node of nodes) {
    if (isRunTransformationNode(node)) {
      const resolved = resolveTransformationPipelineNodes(node);

      // Validate: only transform-type and start nodes allowed in transformation pipelines
      const invalidNodes = resolved.nodes.filter(
        (n) => n.type !== "transform" && n.type !== "transform-pipeline" && n.type !== "start"
      );
      if (invalidNodes.length > 0) {
        throw new Error(
          `Transformation pipeline contains invalid node types: ${invalidNodes.map((n) => n.type).join(", ")}. Only transform and start nodes are allowed.`
        );
      }

      expandedNodes.push(...resolved.nodes);
      expandedConnections.push(...resolved.connections);
    } else {
      expandedNodes.push(node);
    }
  }

  return { nodes: expandedNodes, connections: expandedConnections, pipelineVariables };
}

/** Detect if adding an edge would create a cycle. */
function wouldCreateCycle(
  connections: CanvasConnection[],
  sourceId: string,
  targetId: string,
): boolean {
  const adj = new Map<string, string[]>();
  for (const c of connections) {
    if (!adj.has(c.sourceNodeId)) adj.set(c.sourceNodeId, []);
    adj.get(c.sourceNodeId)!.push(c.targetNodeId);
  }
  // Add the proposed edge
  if (!adj.has(sourceId)) adj.set(sourceId, []);
  adj.get(sourceId)!.push(targetId);

  // BFS from targetId to see if we can reach sourceId (which means cycle)
  // Actually we check if from targetId we can reach sourceId via existing edges
  const visited = new Set<string>();
  const queue = [targetId];
  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current === sourceId) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    for (const neighbor of adj.get(current) ?? []) {
      queue.push(neighbor);
    }
  }
  return false;
}

// ── Store Interface ─────────────────────────────────────────────────────────

interface WorkspaceState {
  // Project meta
  projectName: string;
  projectId: string | null;
  // Pipeline meta
  pipelineName: string;
  templateMode: TemplateMode;
  environment: EnvironmentType;
  branch: string;
  isDraft: boolean;

  // Canvas
  nodes: CanvasNode[];
  connections: CanvasConnection[];
  selectedNodeIds: Set<string>;
  canvasOffset: Position;
  canvasZoom: number;

  // UI
  viewMode: ViewMode;
  inspectorOpen: boolean;
  inspectorNodeId: string | null;
  sourceModalOpen: boolean;
  targetModalOpen: boolean;
  transformModalOpen: boolean;
  destinationModalOpen: boolean;
  columnMapperOpen: boolean;
  columnMapperDestinations: Array<{ name: string; type: string }>;
  runnerOpen: boolean;
  runnerMode: "run" | "dry-run" | null;
  runnerCollapsed: boolean;
  runnerHeight: number;
  runnerElapsed: number;
  showOnboarding: boolean;
  showMinimap: boolean;
  sidebarOpen: boolean;
  sidebarTab: SidebarTab | null;

  // File navigation
  pendingFileNavigation: string | null;

  // Execution
  execution: PipelineExecution | null;

  // Column mapping
  columnMappings: ColumnMapping[];
  loadType: LoadType;

  // Dragging state
  draggingNodeId: string | null;
  dragOffset: Position;
  connectingFrom: { nodeId: string; side: "left" | "right" } | null;

  // Runtime environment
  runtimeEnvironment: RuntimeEnvironment;

  // Context menu
  contextMenu: {
    position: { x: number; y: number };
    type: "node" | "canvas";
    nodeId?: string;
  } | null;

  // Pipeline sidebar collapse
  pipelineSidebarCollapsed: boolean;

  // Execution logs & metrics
  executionLogs: LogLine[];
  executionMetrics: ExecutionMetrics | null;
  executionDataPreview: { columns: string[]; rows: Record<string, unknown>[] } | null;
  logFilter: string;

  // Environment validation errors
  validationErrors: ValidationError[];

  // Add Node Sidebar
  addNodeSidebarOpen: boolean;
  addNodeSearchQuery: string;
  nodeConfigSchemas: Map<string, NodeConfigSchema>;
  nodeCategories: NodeCategory[];

  // Node Run Drawer
  nodeRunDrawerOpen: boolean;
  nodeRunDrawerHeight: number;
  nodeRunningNodeId: string | null;
  nodeRunStatus: 'idle' | 'running' | 'success' | 'error';
  nodeRunResult: NodeRunResult | null;

  // Panel Sizes
  panelSizes: PanelSizes;

  // Config Sidebar (derived from selected node)
  configSidebarOpen: boolean;

  // Language selector (persisted preference for code editor)
  selectedCodeLanguage: SupportedLanguage;

  // Publish sidebar visibility
  publishSidebarOpen: boolean;

  // Variables panel visibility
  variablesPanelOpen: boolean;

  // Filter builder panel (Data Source Filter)
  filterBuilderOpen: boolean;

  // User-created tables (synced to schema browser)
  userCreatedTables: Array<{
    database: string;
    schema: string;
    tableName: string;
    columns: Array<{ name: string; type: string; nullable?: boolean }>;
  }>;
}

interface WorkspaceActions {
  // Project meta
  setProjectName: (name: string) => void;
  // Pipeline meta
  setPipelineName: (name: string) => void;
  setTemplateMode: (mode: TemplateMode) => void;
  setEnvironment: (env: EnvironmentType) => void;
  setBranch: (branch: string) => void;

  // Canvas nodes
  addNode: (type: NodeType, position: Position, label: string, config?: CanvasNode["config"]) => string;
  removeNode: (id: string) => void;
  updateNodePosition: (id: string, position: Position) => void;
  updateNodeConfig: (id: string, config: Partial<CanvasNode["config"]>) => void;
  updateNodeLabel: (id: string, label: string) => void;
  selectNode: (id: string, multi?: boolean) => void;
  deselectAll: () => void;

  // Connections
  addConnection: (sourceId: string, targetId: string, sourceHandle?: string, targetHandle?: string) => boolean;
  removeConnection: (id: string) => void;
  removeBranchConnections: (nodeId: string, branchId: string) => void;

  // UI toggles
  setViewMode: (mode: ViewMode) => void;
  toggleInspector: (nodeId?: string) => void;
  setSourceModalOpen: (open: boolean) => void;
  setTargetModalOpen: (open: boolean) => void;
  setTransformModalOpen: (open: boolean) => void;
  setDestinationModalOpen: (open: boolean) => void;
  setColumnMapperOpen: (open: boolean, destinations?: Array<{ name: string; type: string }>) => void;
  setShowMinimap: (show: boolean) => void;
  setShowOnboarding: (show: boolean) => void;
  setSidebarTab: (tab: SidebarTab) => void;
  closeSidebar: () => void;
  navigateToFile: (fileName: string) => void;

  // Canvas navigation
  panCanvas: (dx: number, dy: number) => void;
  zoomCanvas: (delta: number) => void;
  resetView: () => void;

  // Dragging
  startDrag: (nodeId: string, offset: Position) => void;
  endDrag: () => void;
  startConnecting: (nodeId: string, side: "left" | "right") => void;
  endConnecting: () => void;

  // Execution
  startExecution: (mode: "run" | "dry-run") => void;
  startNodeExecution: (nodeId: string) => void;
  advanceExecution: () => void;
  stopExecution: () => void;
  openRunner: (mode: "run" | "dry-run") => void;
  closeRunner: () => void;
  toggleRunnerCollapsed: () => void;
  setRunnerHeight: (height: number) => void;
  tickElapsed: () => void;

  // Column mapping
  setLoadType: (type: LoadType) => void;
  setColumnMappings: (mappings: ColumnMapping[]) => void;
  toggleColumnMapping: (sourceColumn: string) => void;

  // Draft
  saveDraft: () => void;
  publishDraft: () => void;
  setIsDraft: (isDraft: boolean) => void;

  // Runtime environment
  setRuntimeEnvironment: (env: RuntimeEnvironment) => void;

  // Context menu
  openContextMenu: (position: { x: number; y: number }, type: "node" | "canvas", nodeId?: string) => void;
  closeContextMenu: () => void;

  // Node operations
  duplicateNode: (nodeId: string) => string;
  disconnectAllFromNode: (nodeId: string) => void;
  selectAllNodes: () => void;

  // Execution logs
  appendLog: (log: LogLine) => void;
  setLogFilter: (filter: string) => void;
  setExecutionMetrics: (metrics: ExecutionMetrics) => void;

  // Validation
  clearValidationErrors: () => void;

  // Pipeline sidebar collapse
  togglePipelineSidebar: () => void;
  setPipelineSidebarCollapsed: (collapsed: boolean) => void;

  // Add Node Sidebar
  toggleAddNodeSidebar: () => void;
  setAddNodeSearchQuery: (query: string) => void;
  loadNodeConfigData: () => void;

  // Node Run Drawer
  runNode: (nodeId: string) => void;
  openNodeRunDrawer: (nodeId: string) => void;
  closeNodeRunDrawer: () => void;
  setNodeRunDrawerHeight: (height: number) => void;

  // Panel Sizes
  setPanelSize: (panel: keyof PanelSizes, size: number) => void;

  // Config Schema
  getNodeConfigSchema: (nodeType: string) => NodeConfigSchema | undefined;

  // Upstream node lookup
  getUpstreamNodes: (nodeId: string) => CanvasNode[];

  // Language selector
  setSelectedCodeLanguage: (lang: SupportedLanguage) => void;

  // Publish sidebar
  setPublishSidebarOpen: (open: boolean) => void;

  // Variables panel
  setVariablesPanelOpen: (open: boolean) => void;

  // Filter builder panel
  setFilterBuilderOpen: (open: boolean) => void;

  // User-created tables
  addUserCreatedTable: (table: { database: string; schema: string; tableName: string; columns: Array<{ name: string; type: string; nullable?: boolean }> }) => void;

  // Draft restoration
  restoreFromDraft: (draft: PipelineDraft) => void;
}

type WorkspaceStore = WorkspaceState & WorkspaceActions;

// ── Store ───────────────────────────────────────────────────────────────────

export const useWorkspaceStore = create<WorkspaceStore>((set, get) => ({
  // ── Initial State ───────────────────────────────────────────────────────
  projectName: "",
  projectId: null,
  pipelineName: "Customer ETL Pipeline",
  templateMode: "sql",
  environment: "development",
  branch: "main",
  isDraft: true,

  nodes: [],
  connections: [],
  selectedNodeIds: new Set(),
  canvasOffset: { x: 0, y: 0 },
  canvasZoom: 1,

  viewMode: "canvas",
  inspectorOpen: false,
  inspectorNodeId: null,
  sourceModalOpen: false,
  targetModalOpen: false,
  transformModalOpen: false,
  destinationModalOpen: false,
  columnMapperOpen: false,
  columnMapperDestinations: [],
  runnerOpen: false,
  runnerMode: null,
  runnerCollapsed: false,
  runnerHeight: 350,
  runnerElapsed: 0,
  showOnboarding: false,
  showMinimap: true,
  sidebarOpen: false,
  sidebarTab: null,
  pendingFileNavigation: null,
  execution: null,

  columnMappings: mockColumnMappings,
  loadType: "overwrite",

  draggingNodeId: null,
  dragOffset: { x: 0, y: 0 },
  connectingFrom: null,

  // Runtime environment
  runtimeEnvironment: "dataagentx-runtime",

  // Context menu
  contextMenu: null,

  // Pipeline sidebar collapse
  pipelineSidebarCollapsed: typeof window !== "undefined"
    ? localStorage.getItem("pipeline-sidebar-collapsed") === "true"
    : false,

  // Execution logs & metrics
  executionLogs: [],
  executionMetrics: null,
  executionDataPreview: null,
  logFilter: "",

  // Environment validation errors
  validationErrors: [],

  // Add Node Sidebar
  addNodeSidebarOpen: false,
  addNodeSearchQuery: "",
  nodeConfigSchemas: new Map<string, NodeConfigSchema>(),
  nodeCategories: [],

  // Node Run Drawer
  nodeRunDrawerOpen: false,
  nodeRunDrawerHeight: PANEL_CONSTRAINTS.nodeRunDrawer.min,
  nodeRunningNodeId: null,
  nodeRunStatus: 'idle',
  nodeRunResult: null,

  // Panel Sizes
  panelSizes: {
    aiChatWidth: 320,
    configSidebarWidth: 360,
    nodeRunDrawerHeight: PANEL_CONSTRAINTS.nodeRunDrawer.min,
  },

  // Config Sidebar (derived from selected node)
  configSidebarOpen: false,

  // Language selector (persisted preference for code editor)
  selectedCodeLanguage: "sql",

  // Publish sidebar visibility
  publishSidebarOpen: false,

  // Variables panel visibility
  variablesPanelOpen: false,
  filterBuilderOpen: false,

  // User-created tables
  userCreatedTables: [],

  // ── Actions ─────────────────────────────────────────────────────────────

  setProjectName: (name) => {
    if (!name.trim()) return;
    set({ projectName: name });
    // Sync project name to the backend via pipeline-projects store (debounced)
    const { projectId } = get();
    if (projectId) {
      try {
        const projectsModule = require("@/stores/pipeline-projects-store");
        const projectsStore = projectsModule.usePipelineProjectsStore.getState();
        projectsStore.updateProject(projectId, { name });
      } catch { /* pipeline-projects-store not available yet */ }
    }
  },

  setPipelineName: (name) => {
    if (!name.trim()) return;
    set({ pipelineName: name, isDraft: true });
    // Sync name ONLY to the current pipeline in the builder store (not project)
    const builderState = usePipelineBuilderStore.getState();
    const currentId = builderState.currentPipelineId;
    if (currentId) {
      // Update pipeline list item name in builder store
      usePipelineBuilderStore.setState((s) => ({
        pipelines: s.pipelines.map((p) =>
          p.id === currentId ? { ...p, name } : p
        ),
        tabs: s.tabs.map((t) =>
          t.pipelineId === currentId ? { ...t, label: name, isDirty: true } : t
        ),
      }));
      // Debounced API call to rename pipeline on backend
      // (uses pipelines-store directly to avoid circular workspace setState)
      try {
        const pipelinesModule = require("@/stores/pipelines-store");
        pipelinesModule.usePipelinesStore.getState().update(currentId, { name });
      } catch { /* pipelines-store not available yet */ }
    }
  },
  setTemplateMode: (mode) => set({ templateMode: mode }),
  setEnvironment: (env) => set({ environment: env }),
  setBranch: (branch) => set({ branch }),

  addNode: (type, position, label, config = {}) => {
    const id = genNodeId();
    const { nodes } = get();
    const safePosition = findNonOverlappingPosition(position, nodes);
    const node: CanvasNode = {
      id,
      type,
      label,
      position: safePosition,
      width: 180,
      height: 48,
      selected: false,
      config,
    };
    set((s) => ({ nodes: [...s.nodes, node], isDraft: true }));

    // Auto-generate and persist SQL code for transform/SQL nodes so the FILES
    // view shows code immediately and the backend always has it for execution.
    const SKIP_TYPES = new Set([
      "start", "table-input", "multi-table-input",
      "table-output", "rewrite-table", "table-update",
      "mapping", "source", "source-table",
    ]);
    if (!SKIP_TYPES.has(type)) {
      import("@/lib/pipeline-workspace/config-code-engine").then(({ generateCode }) => {
        import("@/stores/pipeline-components-store").then(({ usePipelineComponentsStore }) => {
          import("@/stores/pipeline-builder-store").then(({ usePipelineBuilderStore }) => {
            const pipelineId = usePipelineBuilderStore.getState().currentPipelineId;
            if (!pipelineId) return;
            try {
              const result = generateCode(node, "sql");
              const sql = (result.code || "").trim();
              if (sql && !sql.includes("{{") && !sql.includes("SELECT 1")) {
                usePipelineComponentsStore.getState().setComponent(id, {
                  code: sql,
                  language: "sql",
                  config: config as Record<string, unknown>,
                  nodeTimeoutMs: null,
                }, pipelineId);
              }
            } catch {
              // Code generation failed — not fatal, backend fallback handles it
            }
          });
        });
      });
    }

    return id;
  },

  removeNode: (id) =>
    set((s) => {
      const nextSelected = new Set(s.selectedNodeIds);
      nextSelected.delete(id);
      return {
        nodes: s.nodes.filter((n) => n.id !== id),
        connections: s.connections.filter((c) => c.sourceNodeId !== id && c.targetNodeId !== id),
        selectedNodeIds: nextSelected,
        configSidebarOpen: nextSelected.size > 0 ? s.configSidebarOpen : false,
        inspectorNodeId: s.inspectorNodeId === id ? null : s.inspectorNodeId,
        inspectorOpen: s.inspectorNodeId === id ? false : s.inspectorOpen,
        isDraft: true,
      };
    }),

  updateNodePosition: (id, position) =>
    set((s) => ({
      nodes: s.nodes.map((n) => (n.id === id ? { ...n, position } : n)),
    })),

  updateNodeConfig: (id, config) =>
    set((s) => ({
      nodes: s.nodes.map((n) =>
        n.id === id ? { ...n, config: { ...n.config, ...config } } : n,
      ),
      isDraft: true,
    })),

  updateNodeLabel: (id, label) =>
    set((s) => ({
      nodes: s.nodes.map((n) => (n.id === id ? { ...n, label } : n)),
      isDraft: true,
    })),

  selectNode: (id, multi = false) =>
    set((s) => {
      const next = multi ? new Set(s.selectedNodeIds) : new Set<string>();
      if (next.has(id)) next.delete(id);
      else next.add(id);
      const hasSelection = next.size > 0;
      return {
        selectedNodeIds: next,
        nodes: s.nodes.map((n) => ({ ...n, selected: next.has(n.id) })),
        configSidebarOpen: hasSelection,
        // Close conflicting right-side panels when config sidebar opens
        ...(hasSelection ? { sidebarOpen: false, sidebarTab: null, inspectorOpen: false, inspectorNodeId: null, addNodeSidebarOpen: false } : {}),
      };
    }),

  deselectAll: () =>
    set((s) => ({
      selectedNodeIds: new Set(),
      nodes: s.nodes.map((n) => ({ ...n, selected: false })),
      configSidebarOpen: false,
    })),

  addConnection: (sourceId, targetId, sourceHandle?, targetHandle?) => {
    const { connections, nodes } = get();
    if (sourceId === targetId) return false;
    const exists = connections.some(
      (c) => c.sourceNodeId === sourceId && c.targetNodeId === targetId &&
             c.sourceHandle === (sourceHandle ?? "right"),
    );
    if (exists) return false;
    if (wouldCreateCycle(connections, sourceId, targetId)) return false;

    // Connection type validation
    const sourceNode = nodes.find((n) => n.id === sourceId);
    const targetNode = nodes.find((n) => n.id === targetId);
    if (sourceNode && targetNode) {
      if (!isConnectionValid(sourceNode.type, targetNode.type)) {
        toast.error(`Cannot connect ${sourceNode.type} to ${targetNode.type}`);
        return false;
      }
    }

    // Enforce node mode constraints
    if (sourceNode) {
      const srcMode = sourceNode.config.nodeMode
        ?? (sourceNode.type === "start" ? "output-only"
          : sourceNode.type === "model" ? "input-only" : "input-output");
      if (srcMode === "input-only") return false; // can't output from input-only
    }
    if (targetNode) {
      // DDL nodes always accept incoming connections regardless of their stored nodeMode
      const tgtMode = targetNode.type === "ddl"
        ? "input-output"
        : (targetNode.config.nodeMode
          ?? (targetNode.type === "start" ? "output-only"
            : targetNode.type === "model" ? "input-only" : "input-output"));
      if (tgtMode === "output-only") return false; // can't input to output-only
    }

    const conn: CanvasConnection = {
      id: genConnId(),
      sourceNodeId: sourceId,
      targetNodeId: targetId,
      sourceHandle: sourceHandle ?? "right",
      targetHandle: targetHandle ?? "left",
    };
    set((s) => ({ connections: [...s.connections, conn], isDraft: true }));
    return true;
  },

  removeConnection: (id) =>
    set((s) => ({
      connections: s.connections.filter((c) => c.id !== id),
      isDraft: true,
    })),

  removeBranchConnections: (nodeId, branchId) =>
    set((s) => ({
      connections: s.connections.filter(
        (c) => !(c.sourceNodeId === nodeId && c.sourceHandle === branchId),
      ),
      isDraft: true,
    })),

  setViewMode: (mode) => set({ viewMode: mode }),

  toggleInspector: (nodeId) =>
    set((s) => {
      // No nodeId means close
      if (!nodeId) {
        return { inspectorOpen: false, inspectorNodeId: null };
      }
      if (s.inspectorNodeId === nodeId && s.inspectorOpen) {
        return { inspectorOpen: false, inspectorNodeId: null };
      }
      return {
        inspectorOpen: true,
        inspectorNodeId: nodeId,
        sidebarOpen: false,
        sidebarTab: null,
        // Close config sidebar and deselect nodes
        configSidebarOpen: false,
        selectedNodeIds: new Set(),
        nodes: s.nodes.map((n) => ({ ...n, selected: false })),
      };
    }),

  setSourceModalOpen: (open) => set({ sourceModalOpen: open }),
  setTargetModalOpen: (open) => set({ targetModalOpen: open }),
  setTransformModalOpen: (open) => set({ transformModalOpen: open }),
  setDestinationModalOpen: (open) => set({ destinationModalOpen: open }),
  setColumnMapperOpen: (open, destinations) => set({ columnMapperOpen: open, ...(destinations ? { columnMapperDestinations: destinations } : {}) }),
  setShowMinimap: (show) => set({ showMinimap: show }),
  setShowOnboarding: (show) => set({ showOnboarding: show }),
  setSidebarTab: (tab) =>
    set((s) => {
      if (s.sidebarTab === tab && s.sidebarOpen) {
        return { sidebarOpen: false, sidebarTab: null };
      }
      return {
        sidebarOpen: true,
        sidebarTab: tab,
        inspectorOpen: false,
        inspectorNodeId: null,
        // Close config sidebar and deselect nodes
        configSidebarOpen: false,
        selectedNodeIds: new Set(),
        nodes: s.nodes.map((n) => ({ ...n, selected: false })),
      };
    }),
  closeSidebar: () => set({ sidebarOpen: false, sidebarTab: null }),
  navigateToFile: (fileName) => set({ viewMode: "file-tree", pendingFileNavigation: fileName, inspectorOpen: false, inspectorNodeId: null }),

  panCanvas: (dx, dy) =>
    set((s) => ({
      canvasOffset: { x: s.canvasOffset.x + dx, y: s.canvasOffset.y + dy },
    })),

  zoomCanvas: (delta) =>
    set((s) => ({
      canvasZoom: Math.max(0.25, Math.min(2, s.canvasZoom + delta)),
    })),

  resetView: () => set({ canvasOffset: { x: 0, y: 0 }, canvasZoom: 1 }),

  startDrag: (nodeId, offset) => set({ draggingNodeId: nodeId, dragOffset: offset }),
  endDrag: () => set({ draggingNodeId: null }),
  startConnecting: (nodeId, side) => set({ connectingFrom: { nodeId, side } }),
  endConnecting: () => set({ connectingFrom: null }),

  startExecution: (mode) => {
    const { nodes, connections, runtimeEnvironment, projectId } = get();

    // Validate environment compatibility before execution
    const validationResult = validateEnvironment(nodes, runtimeEnvironment);
    if (!validationResult.valid) {
      set({ validationErrors: validationResult.errors });
      return;
    }

    // Clear any previous validation errors
    set({ validationErrors: [] });

    // Expand any "Run Transformation" nodes into their sub-pipeline nodes
    // and retrieve pipeline variables from the parent project
    let expanded: { nodes: CanvasNode[]; connections: CanvasConnection[]; pipelineVariables: Record<string, string> };
    try {
      expanded = expandRunTransformationNodes(nodes, connections, projectId);
    } catch (err) {
      // Transformation pipeline validation failed (e.g. contains source/destination nodes)
      const message = err instanceof Error ? err.message : "Transformation pipeline validation failed";
      set({ validationErrors: [{ nodeId: "", nodeName: "", message }] });
      return;
    }

    // Create execution from expanded nodes and connections
    const execution = createConfigExecution(mode, expanded.nodes, expanded.connections);
    set({ execution, runnerOpen: true, runnerMode: mode, runnerCollapsed: false, runnerHeight: 350, runnerElapsed: 0, executionLogs: [], executionMetrics: null, executionDataPreview: null });

    // Generate logs and metrics from expanded pipeline configuration
    const logs = generateConfigLogs(expanded.nodes, expanded.connections);
    const metrics = generateConfigMetrics(expanded.nodes, expanded.connections);

    // Simulate logs arriving over time
    logs.forEach((log, index) => {
      setTimeout(() => {
        get().appendLog(log);
      }, (index + 1) * 150);
    });

    // Set metrics after logs are mostly done
    setTimeout(() => {
      get().setExecutionMetrics(metrics);
    }, logs.length * 150 + 200);

    // Generate data preview from the last executable node's config
    setTimeout(() => {
      const executableNodes = expanded.nodes.filter((n) => n.type !== "start");
      const lastNode = executableNodes[executableNodes.length - 1];
      if (lastNode) {
        const config = lastNode.config;
        let previewColumns: string[] = ["id", "name", "value"];

        if (config.createTableColumns && Array.isArray(config.createTableColumns) && config.createTableColumns.length > 0) {
          previewColumns = (config.createTableColumns as Array<{ name: string }>).map((c) => c.name);
        } else if (config.columns && Array.isArray(config.columns) && config.columns.length > 0) {
          previewColumns = (config.columns as Array<{ name: string }>).map((c) => c.name);
        } else if (config.selectedColumns) {
          const allCols = Object.values(config.selectedColumns as Record<string, string[]>).flat();
          if (allCols.length > 0) previewColumns = allCols.slice(0, 10);
        } else if (config.table) {
          previewColumns = ["id", config.table + "_name", "status", "created_at"];
        }

        const rowCount = Math.floor(Math.random() * 12) + 5;
        const rows: Record<string, unknown>[] = [];
        for (let i = 0; i < rowCount; i++) {
          const row: Record<string, unknown> = {};
          for (const col of previewColumns) {
            const colLower = col.toLowerCase();
            if (colLower.includes("id")) row[col] = i + 1;
            else if (colLower.includes("date") || colLower.includes("time") || colLower.includes("_at")) row[col] = new Date(Date.now() - Math.random() * 86400000 * 30).toISOString().slice(0, 19);
            else if (colLower.includes("amount") || colLower.includes("price") || colLower.includes("total") || colLower.includes("value") || colLower.includes("revenue")) row[col] = Math.round(Math.random() * 10000) / 100;
            else if (colLower.includes("count") || colLower.includes("qty")) row[col] = Math.floor(Math.random() * 500);
            else if (colLower.includes("status")) row[col] = ["ACTIVE", "PENDING", "COMPLETED", "FAILED"][Math.floor(Math.random() * 4)];
            else if (colLower.includes("email")) row[col] = `user${i + 1}@example.com`;
            else if (colLower.includes("name")) row[col] = ["Alice", "Bob", "Charlie", "Diana", "Eve", "Frank", "Grace", "Henry"][i % 8];
            else if (colLower.includes("bool") || colLower.includes("flag") || colLower.includes("is_")) row[col] = Math.random() > 0.5;
            else if (colLower.includes("type") || colLower.includes("category")) row[col] = ["TypeA", "TypeB", "TypeC"][Math.floor(Math.random() * 3)];
            else row[col] = `val_${i + 1}`;
          }
          rows.push(row);
        }
        set({ executionDataPreview: { columns: previewColumns, rows } });
      }
    }, logs.length * 150 + 400);

    // Start elapsed timer
    const timerInterval = setInterval(() => {
      const state = get();
      if (!state.execution || state.execution.phase === "completed" || state.execution.phase === "failed") {
        clearInterval(timerInterval);
        return;
      }
      get().tickElapsed();
    }, 1000);
    // Simulate progression
    setTimeout(() => get().advanceExecution(), 800);
  },

  startNodeExecution: (nodeId) => {
    const { nodes, connections } = get();
    const node = nodes.find((n) => n.id === nodeId);
    if (!node) return;

    // If this is a "Run Transformation" node, expand it to execute all nodes
    // from the referenced transformation pipeline
    let executionNodes: CanvasNode[];
    let executionConnections: CanvasConnection[];

    if (isRunTransformationNode(node)) {
      const resolved = resolveTransformationPipelineNodes(node);

      // Validate: only transform-type and start nodes allowed in transformation pipelines
      const invalidNodes = resolved.nodes.filter(
        (n) => n.type !== "transform" && n.type !== "transform-pipeline" && n.type !== "start"
      );
      if (invalidNodes.length > 0) {
        set({ validationErrors: [{ nodeId: node.id, nodeName: node.label ?? "", message: `Transformation pipeline contains invalid node types: ${invalidNodes.map((n) => n.type).join(", ")}. Only transform and start nodes are allowed.` }] });
        return;
      }

      executionNodes = resolved.nodes;
      executionConnections = resolved.connections;
    } else {
      executionNodes = [node];
      executionConnections = [];
    }

    // Create execution tasks from the resolved nodes (excluding start nodes)
    const executableNodes = executionNodes.filter((n) => n.type !== "start");
    const tasks = executableNodes.length > 0
      ? executableNodes.map((n) => ({ id: `task-${n.id}`, name: n.label, status: "pending" as const }))
      : [{ id: `task-${node.id}`, name: node.label, status: "pending" as const }];

    const execution: PipelineExecution = {
      id: `exec-node-${Date.now()}`,
      phase: "initialization",
      mode: "run",
      tasks,
      startedAt: new Date().toISOString(),
    };

    set({
      execution,
      runnerOpen: true,
      runnerMode: "run",
      runnerCollapsed: false,
      runnerHeight: 350,
      runnerElapsed: 0,
      executionLogs: [],
      executionMetrics: null,
      executionDataPreview: null,
    });

    // Generate logs for the resolved nodes
    const logs = generateConfigLogs(executionNodes, executionConnections);
    const metrics = generateConfigMetrics(executionNodes, executionConnections);

    // Simulate logs arriving
    logs.forEach((log, index) => {
      setTimeout(() => {
        get().appendLog(log);
      }, (index + 1) * 150);
    });

    // Set metrics
    setTimeout(() => {
      get().setExecutionMetrics(metrics);
    }, logs.length * 150 + 200);

    // Generate data preview based on the last executable node's config
    setTimeout(() => {
      const lastExecNode = executableNodes[executableNodes.length - 1] ?? node;
      const config = lastExecNode.config;
      let previewColumns: string[] = ["id", "name", "value"];

      if (config.createTableColumns && Array.isArray(config.createTableColumns) && config.createTableColumns.length > 0) {
        previewColumns = (config.createTableColumns as Array<{ name: string }>).map((c) => c.name);
      } else if (config.columns && Array.isArray(config.columns) && config.columns.length > 0) {
        previewColumns = (config.columns as Array<{ name: string }>).map((c) => c.name);
      } else if (config.selectedColumns) {
        const allCols = Object.values(config.selectedColumns as Record<string, string[]>).flat();
        if (allCols.length > 0) previewColumns = allCols.slice(0, 10);
      } else if (config.table) {
        previewColumns = ["id", config.table + "_name", "status", "created_at"];
      }

      const rowCount = Math.floor(Math.random() * 12) + 5;
      const rows: Record<string, unknown>[] = [];
      for (let i = 0; i < rowCount; i++) {
        const row: Record<string, unknown> = {};
        for (const col of previewColumns) {
          const colLower = col.toLowerCase();
          if (colLower.includes("id")) {
            row[col] = i + 1;
          } else if (colLower.includes("date") || colLower.includes("time") || colLower.includes("_at")) {
            row[col] = new Date(Date.now() - Math.random() * 86400000 * 30).toISOString().slice(0, 19);
          } else if (colLower.includes("amount") || colLower.includes("price") || colLower.includes("total") || colLower.includes("value") || colLower.includes("revenue")) {
            row[col] = Math.round(Math.random() * 10000) / 100;
          } else if (colLower.includes("count") || colLower.includes("qty") || colLower.includes("quantity")) {
            row[col] = Math.floor(Math.random() * 500);
          } else if (colLower.includes("status")) {
            row[col] = ["ACTIVE", "PENDING", "COMPLETED", "FAILED"][Math.floor(Math.random() * 4)];
          } else if (colLower.includes("email")) {
            row[col] = `user${i + 1}@example.com`;
          } else if (colLower.includes("name")) {
            row[col] = ["Alice", "Bob", "Charlie", "Diana", "Eve", "Frank", "Grace", "Henry"][i % 8];
          } else if (colLower.includes("bool") || colLower.includes("flag") || colLower.includes("is_")) {
            row[col] = Math.random() > 0.5;
          } else if (colLower.includes("type") || colLower.includes("category")) {
            row[col] = ["TypeA", "TypeB", "TypeC"][Math.floor(Math.random() * 3)];
          } else {
            row[col] = `val_${i + 1}`;
          }
        }
        rows.push(row);
      }

      set({ executionDataPreview: { columns: previewColumns, rows } });
    }, logs.length * 150 + 400);

    // Start elapsed timer
    const timerInterval = setInterval(() => {
      const state = get();
      if (!state.execution || state.execution.phase === "completed" || state.execution.phase === "failed") {
        clearInterval(timerInterval);
        return;
      }
      get().tickElapsed();
    }, 1000);
    // Simulate progression
    setTimeout(() => get().advanceExecution(), 800);
  },

  advanceExecution: () =>
    set((s) => {
      if (!s.execution) return {};
      const phases: ExecutionPhase[] = [
        "initialization", "configuration", "preparing", "setting-up", "starting", "running", "completed",
      ];
      const currentIdx = phases.indexOf(s.execution.phase);

      if (s.execution.phase === "running") {
        // Advance tasks
        const tasks = [...s.execution.tasks];
        const pendingIdx = tasks.findIndex((t) => t.status === "pending");
        const runningIdx = tasks.findIndex((t) => t.status === "running");

        if (runningIdx >= 0) {
          tasks[runningIdx] = { ...tasks[runningIdx], status: "success", duration: `${(Math.random() * 3 + 0.5).toFixed(1)}s` };
        }
        if (pendingIdx >= 0 && (runningIdx < 0 || runningIdx < pendingIdx)) {
          const nextPending = tasks.findIndex((t) => t.status === "pending");
          if (nextPending >= 0) {
            tasks[nextPending] = { ...tasks[nextPending], status: "running", startedAt: new Date().toISOString() };
          }
        }

        const allDone = tasks.every((t) => t.status === "success" || t.status === "failed");
        if (allDone) {
          return {
            execution: { ...s.execution, tasks, phase: "completed", completedAt: new Date().toISOString() },
          };
        }

        setTimeout(() => get().advanceExecution(), 1200);
        return { execution: { ...s.execution, tasks } };
      }

      if (currentIdx < phases.length - 1) {
        const nextPhase = phases[currentIdx + 1];
        if (nextPhase === "running") {
          // Start first task
          const tasks = [...s.execution.tasks];
          tasks[0] = { ...tasks[0], status: "running", startedAt: new Date().toISOString() };
          setTimeout(() => get().advanceExecution(), 1200);
          return { execution: { ...s.execution, phase: nextPhase, tasks } };
        }
        setTimeout(() => get().advanceExecution(), 600);
        return { execution: { ...s.execution, phase: nextPhase } };
      }

      return {};
    }),

  closeRunner: () => set({ runnerOpen: false, runnerMode: null }),

  openRunner: (mode) => set({
    runnerOpen: true,
    runnerMode: mode,
    runnerCollapsed: false,
    runnerHeight: 350,
  }),

  toggleRunnerCollapsed: () => set((s) => ({ runnerCollapsed: !s.runnerCollapsed })),

  setRunnerHeight: (height) => set({ runnerHeight: Math.max(150, Math.min(height, window.innerHeight * 0.85)) }),

  tickElapsed: () => set((s) => ({ runnerElapsed: s.runnerElapsed + 1 })),

  stopExecution: () =>
    set((s) => {
      if (!s.execution) return {};
      const tasks = s.execution.tasks.map((t) =>
        t.status === "running" ? { ...t, status: "failed" as const, duration: "—" } :
        t.status === "pending" ? { ...t, status: "skipped" as const } : t
      );
      return {
        execution: { ...s.execution, tasks, phase: "failed", error: "Stopped by user", completedAt: new Date().toISOString() },
      };
    }),

  setLoadType: (type) => set({ loadType: type }),

  setColumnMappings: (mappings: ColumnMapping[]) => set({ columnMappings: mappings, isDraft: true }),

  toggleColumnMapping: (sourceColumn) =>
    set((s) => ({
      columnMappings: s.columnMappings.map((m) =>
        m.sourceColumn === sourceColumn ? { ...m, mapped: !m.mapped } : m,
      ),
      isDraft: true,
    })),

  saveDraft: () => set({ isDraft: true }),
  publishDraft: () => set({ isDraft: false }),
  setIsDraft: (isDraft) => {
    set({ isDraft });
    // When publishing (isDraft = false), update pipeline status to ACTIVE in builder store
    if (!isDraft) {
      const builderState = usePipelineBuilderStore.getState();
      const currentId = builderState.currentPipelineId;
      if (currentId) {
        usePipelineBuilderStore.setState({
          pipelines: builderState.pipelines.map((p) =>
            p.id === currentId ? { ...p, status: "ACTIVE" as const } : p
          ),
        });
      }
    }
  },

  // ── Runtime Environment ───────────────────────────────────────────────────

  setRuntimeEnvironment: (env) => set({ runtimeEnvironment: env }),

  // ── Context Menu ──────────────────────────────────────────────────────────

  openContextMenu: (position, type, nodeId) =>
    set({ contextMenu: { position, type, nodeId } }),

  closeContextMenu: () => set({ contextMenu: null }),

  // ── Node Operations ───────────────────────────────────────────────────────

  duplicateNode: (nodeId) => {
    const { nodes } = get();
    const sourceNode = nodes.find((n) => n.id === nodeId);
    if (!sourceNode) return "";
    const newId = genNodeId();
    const duplicated: CanvasNode = {
      ...sourceNode,
      id: newId,
      position: { x: sourceNode.position.x + 40, y: sourceNode.position.y + 40 },
      selected: false,
      config: { ...sourceNode.config },
    };
    set((s) => ({ nodes: [...s.nodes, duplicated], isDraft: true }));
    return newId;
  },

  disconnectAllFromNode: (nodeId) =>
    set((s) => ({
      connections: s.connections.filter(
        (c) => c.sourceNodeId !== nodeId && c.targetNodeId !== nodeId,
      ),
      isDraft: true,
    })),

  selectAllNodes: () =>
    set((s) => ({
      selectedNodeIds: new Set(s.nodes.map((n) => n.id)),
      nodes: s.nodes.map((n) => ({ ...n, selected: true })),
    })),

  // ── Execution Logs ────────────────────────────────────────────────────────

  appendLog: (log) =>
    set((s) => ({ executionLogs: [...s.executionLogs, log] })),

  setLogFilter: (filter) => set({ logFilter: filter }),

  setExecutionMetrics: (metrics) => set({ executionMetrics: metrics }),

  // ── Validation ────────────────────────────────────────────────────────────

  clearValidationErrors: () => set({ validationErrors: [] }),

  // ── Pipeline Sidebar Collapse ──────────────────────────────────────────────
  togglePipelineSidebar: () => set((state) => {
    const newValue = !state.pipelineSidebarCollapsed;
    if (typeof window !== "undefined") {
      localStorage.setItem("pipeline-sidebar-collapsed", String(newValue));
    }
    return { pipelineSidebarCollapsed: newValue };
  }),

  setPipelineSidebarCollapsed: (collapsed: boolean) => {
    if (typeof window !== "undefined") {
      localStorage.setItem("pipeline-sidebar-collapsed", String(collapsed));
    }
    set({ pipelineSidebarCollapsed: collapsed });
  },

  // ── Add Node Sidebar ──────────────────────────────────────────────────────

  toggleAddNodeSidebar: () => set((s) => {
    const willOpen = !s.addNodeSidebarOpen;
    return {
      addNodeSidebarOpen: willOpen,
      // Close conflicting right panels when opening
      ...(willOpen ? { configSidebarOpen: false, sidebarOpen: false, sidebarTab: null, inspectorOpen: false, inspectorNodeId: null, selectedNodeIds: new Set(), nodes: s.nodes.map((n) => ({ ...n, selected: false })) } : {}),
    };
  }),

  setAddNodeSearchQuery: (query) => set({ addNodeSearchQuery: query }),

  loadNodeConfigData: () => {
    // Config schemas are now fetched on-demand from the backend via
    // usePipelineNodeTypesStore.getConfigSchema(). Categories are derived
    // from the fetched node types. No mock data needed.
    const schemaMap = new Map<string, NodeConfigSchema>();
    set({ nodeConfigSchemas: schemaMap, nodeCategories: [] });
  },

  // ── Node Run Drawer ───────────────────────────────────────────────────────

  runNode: (nodeId) => {
    set({
      nodeRunDrawerOpen: true,
      nodeRunningNodeId: nodeId,
      nodeRunStatus: 'running',
      nodeRunResult: null,
    });

    // Simulate execution completion after a timeout (mock)
    setTimeout(() => {
      const state = get();
      if (state.nodeRunningNodeId === nodeId && state.nodeRunStatus === 'running') {
        // Use node config to generate realistic mock results
        const node = state.nodes.find((n) => n.id === nodeId);
        if (!node) return;

        // If this is a "Run Transformation" node, resolve to sub-pipeline nodes
        let resolvedNodes: CanvasNode[];
        if (isRunTransformationNode(node)) {
          const resolved = resolveTransformationPipelineNodes(node);
          resolvedNodes = resolved.nodes.filter((n) => n.type !== "start");
        } else {
          resolvedNodes = [node];
        }

        // Use the last resolved node's config for data preview
        const lastNode = resolvedNodes[resolvedNodes.length - 1] ?? node;
        const config = lastNode.config ?? {};

        // Determine columns from node config
        let resultColumns: string[] = ["id", "name", "value"];
        if (config.createTableColumns && Array.isArray(config.createTableColumns) && config.createTableColumns.length > 0) {
          resultColumns = (config.createTableColumns as Array<{ name: string }>).map((c) => c.name);
        } else if (config.columns && Array.isArray(config.columns) && config.columns.length > 0) {
          resultColumns = (config.columns as Array<{ name: string }>).map((c) => c.name);
        }

        // Generate mock rows using the config columns
        const mockRowCount = Math.floor(Math.random() * 8) + 3;
        const rows: Record<string, unknown>[] = [];
        for (let i = 0; i < mockRowCount; i++) {
          const row: Record<string, unknown> = {};
          for (const col of resultColumns) {
            const colLower = col.toLowerCase();
            if (colLower.includes("id")) {
              row[col] = i + 1;
            } else if (colLower.includes("date") || colLower.includes("time") || colLower.includes("at")) {
              row[col] = new Date(Date.now() - Math.random() * 86400000 * 30).toISOString().slice(0, 19);
            } else if (colLower.includes("amount") || colLower.includes("price") || colLower.includes("total") || colLower.includes("value") || colLower.includes("revenue")) {
              row[col] = Math.round(Math.random() * 10000) / 100;
            } else if (colLower.includes("count") || colLower.includes("qty") || colLower.includes("quantity")) {
              row[col] = Math.floor(Math.random() * 500);
            } else if (colLower.includes("status")) {
              row[col] = ["ACTIVE", "PENDING", "COMPLETED", "FAILED"][Math.floor(Math.random() * 4)];
            } else if (colLower.includes("email")) {
              row[col] = `user${i + 1}@example.com`;
            } else if (colLower.includes("name")) {
              row[col] = ["Alice", "Bob", "Charlie", "Diana", "Eve", "Frank"][i % 6];
            } else if (colLower.includes("bool") || colLower.includes("flag") || colLower.includes("is_")) {
              row[col] = Math.random() > 0.5;
            } else {
              row[col] = `val_${i + 1}_${col.slice(0, 3)}`;
            }
          }
          rows.push(row);
        }

        set({
          nodeRunStatus: 'success',
          nodeRunResult: {
            columns: resultColumns,
            rows,
            rowCount: mockRowCount,
            executionTimeMs: Math.floor(Math.random() * 2000) + 500 + (resolvedNodes.length > 1 ? resolvedNodes.length * 300 : 0),
          },
        });
      }
    }, 2000);
  },

  closeNodeRunDrawer: () => set({
    nodeRunDrawerOpen: false,
    nodeRunningNodeId: null,
    nodeRunStatus: 'idle',
    nodeRunResult: null,
  }),

  openNodeRunDrawer: (nodeId) => set({
    nodeRunDrawerOpen: true,
    nodeRunningNodeId: nodeId,
    nodeRunStatus: 'running',
    nodeRunResult: null,
  }),

  setNodeRunDrawerHeight: (height) => {
    const clamped = Math.max(
      PANEL_CONSTRAINTS.nodeRunDrawer.min,
      Math.min(height, PANEL_CONSTRAINTS.nodeRunDrawer.max),
    );
    set((s) => ({
      nodeRunDrawerHeight: clamped,
      panelSizes: { ...s.panelSizes, nodeRunDrawerHeight: clamped },
    }));
  },

  // ── Panel Sizes ───────────────────────────────────────────────────────────

  setPanelSize: (panel, size) => {
    const constraints = {
      aiChatWidth: PANEL_CONSTRAINTS.aiChat,
      configSidebarWidth: PANEL_CONSTRAINTS.configSidebar,
      nodeRunDrawerHeight: PANEL_CONSTRAINTS.nodeRunDrawer,
    };
    const constraint = constraints[panel];
    if (!constraint) return;
    const clamped = Math.max(constraint.min, Math.min(size, constraint.max));
    set((s) => ({
      panelSizes: { ...s.panelSizes, [panel]: clamped },
    }));
  },

  // ── Config Schema ─────────────────────────────────────────────────────────

  getNodeConfigSchema: (nodeType) => {
    // Check local cache first
    const cached = get().nodeConfigSchemas.get(nodeType);
    if (cached) return cached;

    // Try to get from the backend-backed pipeline node types store
    const { configSchemas } = usePipelineNodeTypesStore.getState();
    const backendSchema = configSchemas[nodeType];
    if (backendSchema) {
      // Derive a human-friendly label from the nodeType (e.g. "transform-pipeline:filter" → "Filter")
      const rawLabel = nodeType.includes(":") ? nodeType.split(":").slice(1).join(":") : nodeType;
      const friendlyLabel = rawLabel
        .split("-")
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ");
      // Map to workspace NodeConfigSchema format
      return {
        nodeType: backendSchema.nodeType,
        label: friendlyLabel,
        fields: backendSchema.fields as any[],
      };
    }

    return undefined;
  },

  // ── Upstream Node Lookup ──────────────────────────────────────────────────

  getUpstreamNodes: (nodeId) => {
    const { connections, nodes } = get();
    const upstreamIds = connections
      .filter((c) => c.targetNodeId === nodeId)
      .map((c) => c.sourceNodeId);
    return nodes.filter((n) => upstreamIds.includes(n.id));
  },

  // ── Language Selector ─────────────────────────────────────────────────────

  setSelectedCodeLanguage: (lang) => set({ selectedCodeLanguage: lang }),

  // ── Publish Sidebar ───────────────────────────────────────────────────────

  setPublishSidebarOpen: (open) => set({ publishSidebarOpen: open }),

  setVariablesPanelOpen: (open) => set({ variablesPanelOpen: open }),
  setFilterBuilderOpen: (open) => set({ filterBuilderOpen: open }),

  // ── User-Created Tables ───────────────────────────────────────────────────

  addUserCreatedTable: (table) => {
    set((s) => ({
      userCreatedTables: [...s.userCreatedTables, table],
    }));
  },

  // ── Draft Restoration ─────────────────────────────────────────────────────

  restoreFromDraft: (draft) => {
    set({
      nodes: draft.nodes,
      connections: draft.connections,
      isDraft: false,
      // Reset selection state when restoring
      selectedNodeIds: new Set<string>(),
      configSidebarOpen: false,
    });
  },
}));

// ── Store Initialization ────────────────────────────────────────────────────
// Load node config data (schemas and categories) on store creation
useWorkspaceStore.getState().loadNodeConfigData();
