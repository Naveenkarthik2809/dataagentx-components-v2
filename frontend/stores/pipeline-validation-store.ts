/**
 * Pipeline Validation & Dry-Run Store
 *
 * Manages state for:
 * - Static validation (per-node and per-pipeline)
 * - Dry-run execution (compile/validate/sample modes)
 * - Node hover popover actions
 * - Results modals
 *
 * API Integration:
 *   POST /pipelines/{id}/validate         → full pipeline validation
 *   POST /pipelines/{id}/validate/node    → single node validation
 *   POST /pipelines/{id}/dry-run          → full pipeline dry-run
 *   POST /pipelines/{id}/dry-run/node     → single node dry-run
 */

import { create } from "zustand";
import { apiClient } from "@/lib/api/client";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";

// ── Types ────────────────────────────────────────────────────────────────────

export type DryRunMode = "compile" | "validate" | "sample";
export type ValidationScope = "pipeline" | "node";
export type Severity = "error" | "warning" | "info";

export interface ValidationResultItem {
  passed: boolean;
  rule_id: string;
  severity: Severity;
  message: string;
  node_id: string | null;
  node_name: string | null;
  node_type: string | null;
  details: Record<string, unknown>;
}

export interface ValidationReport {
  valid: boolean;
  error_count: number;
  warning_count: number;
  info_count: number;
  nodes_validated: number;
  results: ValidationResultItem[];
}

export interface DryRunNodeResult {
  node_id: string;
  node_name: string;
  node_type: string;
  status: "success" | "failed" | "skipped";
  generated_sql: string;
  row_count: number;
  preview: {
    columns: string[];
    column_types: string[];
    rows: unknown[][];
  } | null;
  issues: ValidationResultItem[];
  duration_ms: number;
  error?: string;
}

export interface DryRunResponse {
  mode: DryRunMode;
  valid: boolean;
  duration_ms: number;
  nodes: DryRunNodeResult[];
  validation: ValidationReport;
}

export interface NodeValidationBadge {
  valid: boolean;
  errorCount: number;
  warningCount: number;
}

// ── Store State ──────────────────────────────────────────────────────────────

interface PipelineValidationState {
  // Validation sidebar
  validationSidebarOpen: boolean;
  validationScope: ValidationScope;
  validationSelectedNodeId: string | null;
  validationRules: string[];
  validationSeverityFilter: Severity[];
  validationLoading: boolean;
  validationResults: ValidationReport | null;
  validationModalOpen: boolean;

  // Per-node validation badges
  nodeValidationMap: Record<string, NodeValidationBadge>;

  // Dry-run sidebar
  dryRunSidebarOpen: boolean;
  dryRunMode: DryRunMode;
  dryRunRowLimit: number;
  dryRunScope: ValidationScope;
  dryRunSelectedNodeId: string | null;
  dryRunLoading: boolean;
  dryRunResults: DryRunResponse | null;
  dryRunModalOpen: boolean;

  // Node hover popover
  nodePopoverOpen: boolean;
  nodePopoverNodeId: string | null;
  nodePopoverPosition: { x: number; y: number } | null;
}

interface PipelineValidationActions {
  // Validation sidebar
  openValidationSidebar: () => void;
  closeValidationSidebar: () => void;
  setValidationScope: (scope: ValidationScope) => void;
  setValidationSelectedNodeId: (nodeId: string | null) => void;
  setValidationRules: (rules: string[]) => void;
  setValidationSeverityFilter: (filter: Severity[]) => void;

  // Validation execution
  runValidation: (pipelineId: string) => Promise<void>;
  runNodeValidation: (pipelineId: string, nodeId: string) => Promise<void>;
  openValidationModal: () => void;
  closeValidationModal: () => void;
  clearValidationResults: () => void;

  // Dry-run sidebar
  openDryRunSidebar: () => void;
  closeDryRunSidebar: () => void;
  setDryRunMode: (mode: DryRunMode) => void;
  setDryRunRowLimit: (limit: number) => void;
  setDryRunScope: (scope: ValidationScope) => void;
  setDryRunSelectedNodeId: (nodeId: string | null) => void;

  // Dry-run execution
  runDryRun: (pipelineId: string) => Promise<void>;
  runNodeDryRun: (pipelineId: string, nodeId: string) => Promise<void>;
  openDryRunModal: () => void;
  closeDryRunModal: () => void;
  clearDryRunResults: () => void;

  // Node hover popover
  openNodePopover: (nodeId: string, position: { x: number; y: number }) => void;
  closeNodePopover: () => void;

  // Background node validation
  validateNodeBackground: (pipelineId: string, nodeId: string) => Promise<void>;
}

// ── Default Values ───────────────────────────────────────────────────────────

const DEFAULT_RULES = [
  "config_complete",
  "sql_syntax",
  "sql_dangerous_operations",
  "graph_no_cycles",
  "graph_connected",
  "graph_has_output",
  "connection_exists",
  "node_label",
];

const DEFAULT_SEVERITY_FILTER: Severity[] = ["error", "warning"];

// ── Store ────────────────────────────────────────────────────────────────────

export const usePipelineValidationStore = create<
  PipelineValidationState & PipelineValidationActions
>((set, get) => ({
  // ── Initial State ──────────────────────────────────────────────────────

  // Validation
  validationSidebarOpen: false,
  validationScope: "pipeline",
  validationSelectedNodeId: null,
  validationRules: DEFAULT_RULES,
  validationSeverityFilter: DEFAULT_SEVERITY_FILTER,
  validationLoading: false,
  validationResults: null,
  validationModalOpen: false,

  // Per-node badges
  nodeValidationMap: {},

  // Dry-run
  dryRunSidebarOpen: false,
  dryRunMode: "sample",
  dryRunRowLimit: 10,
  dryRunScope: "pipeline",
  dryRunSelectedNodeId: null,
  dryRunLoading: false,
  dryRunResults: null,
  dryRunModalOpen: false,

  // Node popover
  nodePopoverOpen: false,
  nodePopoverNodeId: null,
  nodePopoverPosition: null,

  // ── Validation Sidebar Actions ─────────────────────────────────────────

  openValidationSidebar: () => set({
    validationSidebarOpen: true,
    dryRunSidebarOpen: false,  // close other sidebar
  }),

  closeValidationSidebar: () => set({ validationSidebarOpen: false }),

  setValidationScope: (scope) => set({ validationScope: scope }),
  setValidationSelectedNodeId: (nodeId) => set({ validationSelectedNodeId: nodeId }),
  setValidationRules: (rules) => set({ validationRules: rules }),
  setValidationSeverityFilter: (filter) => set({ validationSeverityFilter: filter }),

  // ── Validation Execution ───────────────────────────────────────────────

  runValidation: async (pipelineId: string) => {
    set({ validationLoading: true });
    try {
      // Save all progress (drafts + components) before validation
      await usePipelineBuilderStore.getState().saveAllProgress();

      const { validationScope, validationSelectedNodeId, validationRules, validationSeverityFilter } = get();

      if (validationScope === "node" && validationSelectedNodeId) {
        // Single node validation
        const res = await apiClient.post<ValidationReport>(
          `/pipelines/${pipelineId}/validate/node`,
          {
            node_id: validationSelectedNodeId,
            rules: validationRules,
            severity_filter: validationSeverityFilter,
          }
        );
        set({
          validationResults: res.data,
          validationModalOpen: true,
          validationSidebarOpen: false,
        });
      } else {
        // Full pipeline validation
        const res = await apiClient.post<ValidationReport>(
          `/pipelines/${pipelineId}/validate`,
          {
            rules: validationRules,
            severity_filter: validationSeverityFilter,
          }
        );
        set({
          validationResults: res.data,
          validationModalOpen: true,
          validationSidebarOpen: false,
        });
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Validation failed";
      set({
        validationResults: {
          valid: false,
          error_count: 1,
          warning_count: 0,
          info_count: 0,
          nodes_validated: 0,
          results: [{
            passed: false,
            rule_id: "api_error",
            severity: "error",
            message,
            node_id: null,
            node_name: null,
            node_type: null,
            details: {},
          }],
        },
        validationModalOpen: true,
        validationSidebarOpen: false,
      });
    } finally {
      set({ validationLoading: false });
    }
  },

  runNodeValidation: async (pipelineId: string, nodeId: string) => {
    set({ validationLoading: true });
    try {
      await usePipelineBuilderStore.getState().saveAllProgress();

      const res = await apiClient.post<ValidationReport>(
        `/pipelines/${pipelineId}/validate/node`,
        { node_id: nodeId }
      );
      set({
        validationResults: res.data,
        validationModalOpen: true,
      });
    } catch {
      // Silent fail for node validation
    } finally {
      set({ validationLoading: false });
    }
  },

  openValidationModal: () => set({ validationModalOpen: true }),
  closeValidationModal: () => set({ validationModalOpen: false }),
  clearValidationResults: () => set({ validationResults: null }),

  // ── Dry-Run Sidebar Actions ────────────────────────────────────────────

  openDryRunSidebar: () => set({
    dryRunSidebarOpen: true,
    validationSidebarOpen: false,  // close other sidebar
  }),

  closeDryRunSidebar: () => set({ dryRunSidebarOpen: false }),

  setDryRunMode: (mode) => set({ dryRunMode: mode }),
  setDryRunRowLimit: (limit) => set({ dryRunRowLimit: limit }),
  setDryRunScope: (scope) => set({ dryRunScope: scope }),
  setDryRunSelectedNodeId: (nodeId) => set({ dryRunSelectedNodeId: nodeId }),

  // ── Dry-Run Execution ──────────────────────────────────────────────────

  runDryRun: async (pipelineId: string) => {
    set({ dryRunLoading: true });
    try {
      // Save all progress (drafts + components) before dry-run
      await usePipelineBuilderStore.getState().saveAllProgress();

      const { dryRunMode, dryRunRowLimit, dryRunScope, dryRunSelectedNodeId } = get();

      if (dryRunScope === "node" && dryRunSelectedNodeId) {
        // Single node dry-run
        const res = await apiClient.post<DryRunResponse>(
          `/pipelines/${pipelineId}/dry-run/node`,
          {
            node_id: dryRunSelectedNodeId,
            mode: dryRunMode,
            row_limit: dryRunRowLimit,
          }
        );
        set({
          dryRunResults: res.data,
          dryRunModalOpen: true,
          dryRunSidebarOpen: false,
        });
      } else {
        // Full pipeline dry-run
        const res = await apiClient.post<DryRunResponse & { run_id?: string; dry_run?: boolean }>(
          `/pipelines/${pipelineId}/dry-run`,
          {
            mode: dryRunMode,
            row_limit: dryRunRowLimit,
          }
        );

        // For sample mode, the backend starts a Temporal workflow
        // and returns {run_id, dry_run: true}. Open the runner and start SSE streaming.
        if (res.data.run_id && res.data.dry_run) {
          const { useWorkspaceStore } = await import("@/lib/pipeline-workspace/workspace-store");
          const { usePipelineExecutionStore } = await import("@/stores/pipeline-execution-store");

          // Attach to the already-started run (sets state + starts SSE)
          usePipelineExecutionStore.getState().attachToRun(pipelineId, res.data.run_id, "dry-run");

          // Open the runner panel
          useWorkspaceStore.getState().openRunner("dry-run");

          set({ dryRunSidebarOpen: false, dryRunLoading: false });
          return;
        }

        // For compile mode, results come inline — show modal
        set({
          dryRunResults: res.data,
          dryRunModalOpen: true,
          dryRunSidebarOpen: false,
        });
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Dry run failed";
      set({
        dryRunResults: {
          mode: get().dryRunMode,
          valid: false,
          duration_ms: 0,
          nodes: [],
          validation: {
            valid: false,
            error_count: 1,
            warning_count: 0,
            info_count: 0,
            nodes_validated: 0,
            results: [{
              passed: false,
              rule_id: "api_error",
              severity: "error",
              message,
              node_id: null,
              node_name: null,
              node_type: null,
              details: {},
            }],
          },
        },
        dryRunModalOpen: true,
        dryRunSidebarOpen: false,
      });
    } finally {
      set({ dryRunLoading: false });
    }
  },

  runNodeDryRun: async (pipelineId: string, nodeId: string) => {
    set({ dryRunLoading: true });
    try {
      await usePipelineBuilderStore.getState().saveAllProgress();

      const { dryRunMode, dryRunRowLimit } = get();
      const res = await apiClient.post<DryRunResponse>(
        `/pipelines/${pipelineId}/dry-run/node`,
        {
          node_id: nodeId,
          mode: dryRunMode,
          row_limit: dryRunRowLimit,
        }
      );
      set({
        dryRunResults: res.data,
        dryRunModalOpen: true,
      });
    } catch {
      // Silent fail
    } finally {
      set({ dryRunLoading: false });
    }
  },

  openDryRunModal: () => set({ dryRunModalOpen: true }),
  closeDryRunModal: () => set({ dryRunModalOpen: false }),
  clearDryRunResults: () => set({ dryRunResults: null }),

  // ── Node Hover Popover ─────────────────────────────────────────────────

  openNodePopover: (nodeId, position) => set({
    nodePopoverOpen: true,
    nodePopoverNodeId: nodeId,
    nodePopoverPosition: position,
  }),

  closeNodePopover: () => set({
    nodePopoverOpen: false,
    nodePopoverNodeId: null,
    nodePopoverPosition: null,
  }),

  // ── Background Node Validation ─────────────────────────────────────────

  validateNodeBackground: async (pipelineId: string, nodeId: string) => {
    try {
      const res = await apiClient.post<ValidationReport>(
        `/pipelines/${pipelineId}/validate/node`,
        { node_id: nodeId }
      );
      const report = res.data;
      set((state) => ({
        nodeValidationMap: {
          ...state.nodeValidationMap,
          [nodeId]: {
            valid: report.valid,
            errorCount: report.error_count,
            warningCount: report.warning_count,
          },
        },
      }));
    } catch {
      // Silent fail for background validation
    }
  },
}));
