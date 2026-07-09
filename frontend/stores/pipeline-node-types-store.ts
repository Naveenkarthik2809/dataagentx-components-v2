/**
 * Pipeline Node Types Store — Fetches and caches node type definitions
 * and config schemas from the backend.
 *
 * Data flow:
 *   UI → this store → apiClient → GET /node-types, GET /node-types/{node_type}/config-schema
 *
 * Caching strategy:
 * - Node types are fetched once and cached (loaded flag prevents re-fetch)
 * - Config schemas are fetched on-demand per node_type and cached in a map
 */

import { create } from "zustand";
import { apiClient } from "@/lib/api/client";

// ── Types ───────────────────────────────────────────────────────────────────

export interface NodeTypeDefinition {
  nodeType: string;
  label: string;
  description: string | null;
  icon: string | null;
  category: string;
  defaultConfig: Record<string, unknown>;
  supportedPipelineTypes: string[];
  // Legacy fields — optional for backward compatibility
  id?: string;
  baseType?: string;
  isActive?: boolean;
  sortOrder?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface NodeConfigSchema {
  nodeType: string;
  fields: unknown[];
  // Legacy fields — optional for backward compatibility
  id?: string;
  createdAt?: string;
  updatedAt?: string;
}

interface PipelineNodeTypesState {
  nodeTypes: NodeTypeDefinition[];
  configSchemas: Record<string, NodeConfigSchema>;
  loaded: boolean;
  loading: boolean;
  error: string | null;
}

interface PipelineNodeTypesActions {
  /** Fetch all active node type definitions. Skips if already loaded. */
  fetchNodeTypes: (params?: Record<string, unknown>) => Promise<void>;
  /** Fetch config schema for a specific node type. Caches result. */
  getConfigSchema: (nodeType: string) => Promise<NodeConfigSchema | null>;
  /** Force re-fetch of node types (ignores loaded flag) */
  refetch: (params?: Record<string, unknown>) => Promise<void>;
  /** Reset store to initial state */
  reset: () => void;
}

// ── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Maps a backend NodeTypeDefinitionResponse (snake_case) to the frontend
 * NodeTypeDefinition interface (camelCase).
 */
function mapNodeType(raw: Record<string, unknown>): NodeTypeDefinition {
  return {
    nodeType: String(raw.node_type ?? ""),
    label: String(raw.label ?? ""),
    description: raw.description != null ? String(raw.description) : null,
    icon: raw.icon != null ? String(raw.icon) : null,
    category: String(raw.category ?? ""),
    defaultConfig: (raw.default_config as Record<string, unknown>) ?? {},
    supportedPipelineTypes: Array.isArray(raw.supported_pipeline_types)
      ? (raw.supported_pipeline_types as string[])
      : [],
    id: raw.id != null ? String(raw.id) : undefined,
    baseType: raw.base_type != null ? String(raw.base_type) : undefined,
    isActive: raw.is_active != null ? Boolean(raw.is_active) : undefined,
    sortOrder: raw.sort_order != null ? Number(raw.sort_order) : undefined,
    createdAt: raw.created_at != null ? String(raw.created_at) : undefined,
    updatedAt: raw.updated_at != null ? String(raw.updated_at) : undefined,
  };
}

/**
 * Maps a backend NodeConfigSchemaResponse (snake_case) to the frontend
 * NodeConfigSchema interface (camelCase).
 */
function mapConfigSchema(raw: Record<string, unknown>): NodeConfigSchema {
  return {
    nodeType: String(raw.node_type ?? ""),
    fields: Array.isArray(raw.fields) ? raw.fields : [],
    id: raw.id != null ? String(raw.id) : undefined,
    createdAt: raw.created_at != null ? String(raw.created_at) : undefined,
    updatedAt: raw.updated_at != null ? String(raw.updated_at) : undefined,
  };
}

// ── Initial State ───────────────────────────────────────────────────────────

const initialState: PipelineNodeTypesState = {
  nodeTypes: [],
  configSchemas: {},
  loaded: false,
  loading: false,
  error: null,
};

// ── Store ───────────────────────────────────────────────────────────────────

export const usePipelineNodeTypesStore = create<
  PipelineNodeTypesState & PipelineNodeTypesActions
>((set, get) => ({
  ...initialState,

  fetchNodeTypes: async (params) => {
    // Skip if already loaded (use refetch to force)
    if (get().loaded) return;

    set({ loading: true, error: null });
    try {
      const res = await apiClient.get<unknown[]>("/node-types", params);
      const nodeTypes = (Array.isArray(res.data) ? res.data : []).map((item) =>
        mapNodeType(item as Record<string, unknown>),
      );
      set({ nodeTypes, loaded: true, loading: false });
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  getConfigSchema: async (nodeType) => {
    // Return cached schema if available
    const cached = get().configSchemas[nodeType];
    if (cached) return cached;

    try {
      const res = await apiClient.get<unknown>(
        `/node-types/${encodeURIComponent(nodeType)}/config-schema`,
      );
      if (res.success && res.data) {
        const schema = mapConfigSchema(res.data as Record<string, unknown>);
        set((s) => ({
          configSchemas: { ...s.configSchemas, [nodeType]: schema },
        }));
        return schema;
      }
      return null;
    } catch {
      return null;
    }
  },

  refetch: async (params) => {
    set({ loading: true, error: null, loaded: false });
    try {
      const res = await apiClient.get<unknown[]>("/node-types", params);
      const nodeTypes = (Array.isArray(res.data) ? res.data : []).map((item) =>
        mapNodeType(item as Record<string, unknown>),
      );
      set({ nodeTypes, loaded: true, loading: false });
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  reset: () => set({ ...initialState }),
}));
