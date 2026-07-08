/**
 * Pipeline Components Store — Per-pipeline component data with batch sync.
 *
 * Stores components keyed by pipelineId → nodeId, so each tab/pipeline
 * retains its own node components independently.
 *
 * Data flow:
 *   User edits node code/config → setComponent(pipelineId, nodeId, data) → local accumulation
 *   User switches tab → components for previous tab remain in memory
 *   User exits workspace → saveAll() → syncs all dirty pipelines to backend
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
  /** Whether the user manually edited the code in the Files view */
  codeModified: boolean;
  /** Qualified node type (e.g. "ddl:create-table") used for backend code regeneration */
  nodeType?: string;
}

interface PipelineComponentsState {
  /**
   * Per-pipeline component storage.
   * Key: pipelineId → Record<nodeId, ComponentData>
   */
  componentsMap: Record<string, Record<string, ComponentData>>;
  /** Set of pipeline IDs with unsaved changes */
  dirtyPipelines: Set<string>;
  /** The currently active pipeline ID (for convenience accessors) */
  activePipelineId: string | null;
  /** Loading state for async operations */
  loading: boolean;
  /** Error message from last failed operation */
  error: string | null;
}

interface PipelineComponentsActions {
  /** Set the active pipeline (called on tab switch) */
  setActivePipeline: (pipelineId: string | null) => void;
  /** Get components for the active pipeline (convenience accessor) */
  getActiveComponents: () => Record<string, ComponentData>;
  /** Set or update component data for a specific node in a specific pipeline */
  setComponent: (nodeId: string, data: Partial<ComponentData>, pipelineId?: string) => void;
  /** Remove a component by node ID from the active (or specified) pipeline */
  removeComponent: (nodeId: string, pipelineId?: string) => void;
  /** Batch-sync components for a specific pipeline to the backend */
  syncToBackend: (pipelineId: string) => Promise<void>;
  /** Save ALL dirty pipelines' components to the backend */
  saveAll: () => Promise<void>;
  /** Load components from the backend for a specific pipeline */
  loadFromBackend: (pipelineId: string) => Promise<void>;
  /** Remove all components for a pipeline (e.g., on pipeline delete) */
  removePipeline: (pipelineId: string) => void;
  /** Reset store to initial state */
  reset: () => void;

  // ── Legacy compatibility (delegates to active pipeline) ──────────────────
  /** @deprecated Use getActiveComponents() instead */
  readonly components: Record<string, ComponentData>;
  /** @deprecated Check dirtyPipelines.size > 0 instead */
  readonly dirty: boolean;
}

type PipelineComponentsStore = PipelineComponentsState & PipelineComponentsActions;

// ─── Initial State ───────────────────────────────────────────────────────────

const initialState: PipelineComponentsState = {
  componentsMap: {},
  dirtyPipelines: new Set(),
  activePipelineId: null,
  loading: false,
  error: null,
};

// Flag to skip loadFromBackend after a Git branch switch (prevents DB overriding Git state)
let _skipNextLoadForPipeline: string | null = null;

/** Call this to prevent the next loadFromBackend call for a specific pipeline */
export function skipNextComponentLoad(pipelineId: string) {
  _skipNextLoadForPipeline = pipelineId;
}

// ─── Store ───────────────────────────────────────────────────────────────────

export const usePipelineComponentsStore = create<PipelineComponentsStore>((set, get) => ({
  ...initialState,

  // ── Legacy computed properties ──────────────────────────────────────────
  get components() {
    const { componentsMap, activePipelineId } = get();
    if (!activePipelineId) return {};
    return componentsMap[activePipelineId] ?? {};
  },

  get dirty() {
    return get().dirtyPipelines.size > 0;
  },

  // ── Actions ─────────────────────────────────────────────────────────────

  setActivePipeline: (pipelineId) => {
    set({ activePipelineId: pipelineId });
  },

  getActiveComponents: () => {
    const { componentsMap, activePipelineId } = get();
    if (!activePipelineId) return {};
    return componentsMap[activePipelineId] ?? {};
  },

  setComponent: (nodeId, data, pipelineId?) => {
    const targetId = pipelineId ?? get().activePipelineId;
    if (!targetId) return;

    set((state) => {
      const pipelineComponents = state.componentsMap[targetId] ?? {};
      const existing = pipelineComponents[nodeId];

      // Protect user-modified code from being overwritten by stubs
      // If existing code is user-modified and the new code is a stub, keep the existing code
      const SQL_STUBS = ["SELECT 1", "-- custom node", "-- ddl node", "-- sql node", "-- transform-pipeline node", "-- run-transformation node", "-- rules node"];
      const isNewCodeStub = data.code != null && SQL_STUBS.some((s) => data.code!.includes(s));
      const isExistingUserModified = existing?.codeModified === true && existing.code && existing.code.trim().length > 0;
      const isExplicitlyResettingModified = data.codeModified === false;

      let resolvedCode: string | null;
      if (isExistingUserModified && isNewCodeStub && !isExplicitlyResettingModified) {
        // Don't overwrite real user code with a stub
        resolvedCode = existing.code;
      } else {
        resolvedCode = data.code !== undefined ? data.code : (existing?.code ?? null);
      }

      const merged: ComponentData = {
        code: resolvedCode,
        language: data.language !== undefined ? data.language : (existing?.language ?? "sql"),
        config: data.config !== undefined ? data.config : (existing?.config ?? {}),
        nodeTimeoutMs: data.nodeTimeoutMs !== undefined ? data.nodeTimeoutMs : (existing?.nodeTimeoutMs ?? null),
        codeModified: data.codeModified !== undefined ? data.codeModified : (existing?.codeModified ?? false),
        nodeType: data.nodeType !== undefined ? data.nodeType : existing?.nodeType,
      };

      const newDirty = new Set(state.dirtyPipelines);
      newDirty.add(targetId);

      return {
        componentsMap: {
          ...state.componentsMap,
          [targetId]: { ...pipelineComponents, [nodeId]: merged },
        },
        dirtyPipelines: newDirty,
      };
    });
  },

  removeComponent: (nodeId, pipelineId?) => {
    const targetId = pipelineId ?? get().activePipelineId;
    if (!targetId) return;

    set((state) => {
      const pipelineComponents = state.componentsMap[targetId] ?? {};
      const { [nodeId]: _, ...rest } = pipelineComponents;

      const newDirty = new Set(state.dirtyPipelines);
      newDirty.add(targetId);

      return {
        componentsMap: {
          ...state.componentsMap,
          [targetId]: rest,
        },
        dirtyPipelines: newDirty,
      };
    });
  },

  syncToBackend: async (pipelineId) => {
    const { componentsMap } = get();
    const components = componentsMap[pipelineId];

    if (!components || Object.keys(components).length === 0) {
      return;
    }

    set({ loading: true, error: null });
    try {
      // Transform local components to the backend batch format
      const batchItems = Object.entries(components).map(([nodeId, data]) => ({
        node_id: nodeId,
        node_type: data.nodeType ?? undefined,
        code: data.code,
        language: data.language,
        config: data.config,
        node_timeout_ms: data.nodeTimeoutMs,
        code_modified: data.codeModified,
      }));

      const res = await apiClient.post(
        `/pipelines/${pipelineId}/components/batch`,
        batchItems,
      );

      if (res.success) {
        set((state) => {
          const newDirty = new Set(state.dirtyPipelines);
          newDirty.delete(pipelineId);
          return { dirtyPipelines: newDirty, loading: false };
        });
      } else {
        set({ error: res.message, loading: false });
      }
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  saveAll: async () => {
    const { dirtyPipelines } = get();
    if (dirtyPipelines.size === 0) return;

    set({ loading: true, error: null });

    const errors: string[] = [];

    // Sync each dirty pipeline's components
    for (const pipelineId of Array.from(dirtyPipelines)) {
      try {
        await get().syncToBackend(pipelineId);
      } catch (e) {
        errors.push(`${pipelineId}: ${e instanceof Error ? e.message : "Unknown error"}`);
      }
    }

    if (errors.length > 0) {
      set({ error: `Failed to save some pipelines: ${errors.join("; ")}`, loading: false });
    } else {
      set({ loading: false });
    }
  },

  loadFromBackend: async (pipelineId) => {
    // Skip if this load was triggered right after a Git branch switch
    if (_skipNextLoadForPipeline === pipelineId) {
      _skipNextLoadForPipeline = null;
      return;
    }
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
              codeModified: Boolean(raw.code_modified ?? false),
            };
          }
        }
        set((state) => ({
          componentsMap: {
            ...state.componentsMap,
            [pipelineId]: components,
          },
          loading: false,
        }));
      } else {
        set({ error: res.message, loading: false });
      }
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  removePipeline: (pipelineId) => {
    set((state) => {
      const { [pipelineId]: _, ...restMap } = state.componentsMap;
      const newDirty = new Set(state.dirtyPipelines);
      newDirty.delete(pipelineId);
      return {
        componentsMap: restMap,
        dirtyPipelines: newDirty,
      };
    });
  },

  reset: () => set({ ...initialState, dirtyPipelines: new Set() }),
}));
