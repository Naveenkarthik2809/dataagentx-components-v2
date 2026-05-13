/**
 * Pipeline Components Store — Accumulates node component data locally
 * and batch-syncs to the backend on workspace exit.
 *
 * Data flow:
 *   User edits node code/config → setComponent(nodeId, data) → local accumulation
 *   User exits workspace → syncToBackend(pipelineId) → POST /pipelines/{id}/components/batch
 *   User opens pipeline → loadFromBackend(pipelineId) → GET /pipelines/{id}/components
 *
 * Requirements: 4.1, 4.2
 */

import { create } from "zustand";
import { apiClient } from "@/lib/api/client";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface ComponentData {
  /** The code content for this node (SQL, Python, etc.) */
  code: string | null;
  /** Programming language of the code */
  language: string;
  /** Node-specific configuration */
  config: Record<string, unknown>;
  /** Execution timeout in milliseconds */
  nodeTimeoutMs: number | null;
}

interface PipelineComponentsState {
  /** Accumulated components keyed by node_id */
  components: Record<string, ComponentData>;
  /** Whether local state has unsaved changes */
  dirty: boolean;
  /** Loading state for async operations */
  loading: boolean;
  /** Error message from last failed operation */
  error: string | null;
}

interface PipelineComponentsActions {
  /** Set or update component data for a specific node */
  setComponent: (nodeId: string, data: Partial<ComponentData>) => void;
  /** Remove a component by node ID */
  removeComponent: (nodeId: string) => void;
  /** Batch-sync all accumulated components to the backend */
  syncToBackend: (pipelineId: string) => Promise<void>;
  /** Load components from the backend and populate the store */
  loadFromBackend: (pipelineId: string) => Promise<void>;
  /** Reset store to initial state */
  reset: () => void;
}

type PipelineComponentsStore = PipelineComponentsState & PipelineComponentsActions;

// ─── Initial State ───────────────────────────────────────────────────────────

const initialState: PipelineComponentsState = {
  components: {},
  dirty: false,
  loading: false,
  error: null,
};

// ─── Store ───────────────────────────────────────────────────────────────────

export const usePipelineComponentsStore = create<PipelineComponentsStore>((set, get) => ({
  ...initialState,

  setComponent: (nodeId, data) => {
    set((state) => {
      const existing = state.components[nodeId];
      const merged: ComponentData = {
        code: data.code !== undefined ? data.code : (existing?.code ?? null),
        language: data.language !== undefined ? data.language : (existing?.language ?? "sql"),
        config: data.config !== undefined ? data.config : (existing?.config ?? {}),
        nodeTimeoutMs: data.nodeTimeoutMs !== undefined ? data.nodeTimeoutMs : (existing?.nodeTimeoutMs ?? null),
      };
      return {
        components: { ...state.components, [nodeId]: merged },
        dirty: true,
      };
    });
  },

  removeComponent: (nodeId) => {
    set((state) => {
      const { [nodeId]: _, ...rest } = state.components;
      return {
        components: rest,
        dirty: Object.keys(rest).length > 0 || state.dirty,
      };
    });
  },

  syncToBackend: async (pipelineId) => {
    const { components, dirty } = get();

    // Skip sync if nothing has changed
    if (!dirty) return;

    set({ loading: true, error: null });
    try {
      // Transform local components to the backend batch format
      const batchItems = Object.entries(components).map(([nodeId, data]) => ({
        node_id: nodeId,
        code: data.code,
        language: data.language,
        config: data.config,
        node_timeout_ms: data.nodeTimeoutMs,
      }));

      const res = await apiClient.post(
        `/pipelines/${pipelineId}/components/batch`,
        batchItems,
      );

      if (res.success) {
        set({ dirty: false, loading: false });
      } else {
        set({ error: res.message, loading: false });
      }
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  loadFromBackend: async (pipelineId) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.get<unknown[]>(
        `/pipelines/${pipelineId}/components`,
      );

      if (res.success && Array.isArray(res.data)) {
        const components: Record<string, ComponentData> = {};
        for (const item of res.data) {
          const raw = item as Record<string, unknown>;
          const nodeId = String(raw.node_id ?? "");
          if (nodeId) {
            components[nodeId] = {
              code: raw.code != null ? String(raw.code) : null,
              language: String(raw.language ?? "sql"),
              config: (raw.config as Record<string, unknown>) ?? {},
              nodeTimeoutMs: raw.node_timeout_ms != null ? Number(raw.node_timeout_ms) : null,
            };
          }
        }
        set({ components, dirty: false, loading: false });
      } else {
        set({ error: res.message, loading: false });
      }
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  reset: () => set(initialState),
}));
