/**
 * Schema Discovery Store — Generic runtime-agnostic schema discovery.
 *
 * Dynamically resolves the correct runtime (Snowflake, Databricks, etc.)
 * based on the pipeline's system runtime ID or workspace service config,
 * then performs schema discovery via the generic /schema-discovery API.
 *
 * Data flow:
 *   UI (Schema Browser) → this store → POST /schema-discovery/* → Backend
 *   Backend resolves runtime → calls provider.discover_schema() → response
 *
 * Resolution modes:
 *   - "system": Uses a system runtime ID (admin-configured)
 *   - "user": Uses workspace service configuration (user-configured)
 *   - "auto": Falls back to PIPELINE_EXECUTION_MODE env on backend
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { apiClient } from "@/lib/api/client";

// ── Types ───────────────────────────────────────────────────────────────────

export interface SchemaColumn {
  name: string;
  data_type: string;
  nullable?: boolean;
  primary_key?: boolean;
  default?: string | null;
  comment?: string | null;
}

export interface SchemaTableNode {
  name: string;
}

export interface SchemaSchemaNode {
  name: string;
  tables: SchemaTableNode[];
}

export interface SchemaDatabaseNode {
  name: string;
  schemas: SchemaSchemaNode[];
}

export interface SchemaPreviewData {
  columns: string[];
  rows: Record<string, unknown>[];
  row_count: number;
}

/** Context for resolving which runtime to use for discovery */
export interface SchemaDiscoveryContext {
  /** System runtime ID (from pipeline's systemRuntimeId) */
  runtimeId?: string;
}

// ── State & Actions ─────────────────────────────────────────────────────────

export interface SchemaDiscoveryState {
  /** The full schema tree (databases → schemas → tables) */
  schemaTree: SchemaDatabaseNode[];
  /** Available warehouses from the runtime */
  warehouses: string[];
  /** Column cache keyed by "database.schema.table" */
  columns: Record<string, SchemaColumn[]>;
  /** Preview data for the last previewed table */
  previewData: SchemaPreviewData | null;
  /** The runtime type that was resolved (e.g., "snowflake") */
  resolvedRuntimeType: string | null;
  /** How the runtime was resolved ("system" | "user") */
  resolutionMode: string | null;
  /** Current discovery context */
  discoveryContext: SchemaDiscoveryContext;
  /** Whether the schema tree has been loaded (cache flag) */
  loaded: boolean;
  /** Loading state */
  loading: boolean;
  /** Whether a background re-fetch is in progress (stale-while-revalidate) */
  backgroundLoading: boolean;
  /** Loading state for columns (separate from tree loading) */
  columnsLoading: boolean;
  /** Error message */
  error: string | null;
}

export interface SchemaDiscoveryActions {
  /** Set the discovery context (runtime ID or workspace service ID) */
  setDiscoveryContext: (ctx: SchemaDiscoveryContext) => void;
  /** Fetch the full schema tree using the current discovery context. Skips if already loaded. */
  fetchSchemaTree: (ctx?: SchemaDiscoveryContext) => Promise<void>;
  /** Force re-fetch the schema tree (ignores cache) */
  refetchSchemaTree: (ctx?: SchemaDiscoveryContext) => Promise<void>;
  /** Fetch column definitions for a specific table (cached per table) */
  fetchTableColumns: (
    database: string,
    schema: string,
    table: string,
    ctx?: SchemaDiscoveryContext,
  ) => Promise<void>;
  /** Force re-fetch column definitions for a specific table (ignores cache) */
  refetchTableColumns: (
    database: string,
    schema: string,
    table: string,
    ctx?: SchemaDiscoveryContext,
  ) => Promise<void>;
  /** Fetch preview data for a specific table */
  fetchPreview: (
    database: string,
    schema: string,
    table: string,
    limit?: number,
    ctx?: SchemaDiscoveryContext,
  ) => Promise<void>;
  /** Execute CREATE TABLE DDL on the runtime */
  createTable: (
    params: {
      database: string;
      schema: string;
      tableName: string;
      columns: Array<{ name: string; data_type: string; nullable?: boolean; default?: string | null; precision?: string; scale?: string; unique?: boolean; masking_policy?: string }>;
      tableType?: string;
      ifNotExists?: boolean;
      primaryKeys?: string;
      clusteringKeys?: string;
      dataRetention?: number;
      comment?: string;
      maskingPolicy?: string;
      createMethod?: string;
    },
    ctx?: SchemaDiscoveryContext,
  ) => Promise<{ success: boolean; sql?: string; error?: string }>;
  /** INSERT / TRUNCATE+INSERT into an existing table (Table Output node) */
  writeTable: (
    params: {
      database: string; schema: string; tableName: string;
      sourceQuery: string; writeMode?: "append" | "truncate";
      columnMapping?: string; fixDataTypes?: boolean; orderBy?: string;
    },
    ctx?: SchemaDiscoveryContext,
  ) => Promise<{ success: boolean; sql?: string; error?: string }>;
  /** CREATE OR REPLACE TABLE AS SELECT (Rewrite Table node) */
  rewriteTable: (
    params: { database: string; schema: string; tableName: string; sourceQuery: string; orderBy?: string },
    ctx?: SchemaDiscoveryContext,
  ) => Promise<{ success: boolean; sql?: string; error?: string }>;
  /** MERGE INTO (Table Update node) */
  updateTable: (
    params: {
      database: string; schema: string; tableName: string;
      targetAlias: string; sourceAlias: string; joinExpression: string;
      whenMatched?: string; updateMapping: string; includeNotMatched: boolean;
      sourceQuery: string;
    },
    ctx?: SchemaDiscoveryContext,
  ) => Promise<{ success: boolean; sql?: string; error?: string }>;
  /** Reset store to initial state */
  reset: () => void;
}

// ── Initial State ───────────────────────────────────────────────────────────

const initialState: SchemaDiscoveryState = {
  schemaTree: [],
  warehouses: [],
  columns: {},
  previewData: null,
  resolvedRuntimeType: null,
  resolutionMode: null,
  discoveryContext: {},
  loaded: false,
  loading: false,
  backgroundLoading: false,
  columnsLoading: false,
  error: null,
};

// ── Helpers ─────────────────────────────────────────────────────────────────

function columnKey(db: string, schema: string, table: string): string {
  return `${db}.${schema}.${table}`;
}

/** Build the request body with runtime_id */
function buildRequestBody(
  ctx: SchemaDiscoveryContext,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  const body: Record<string, unknown> = { ...extra };
  // Always send runtime_id — required by backend for runtime resolution
  body.runtime_id = ctx.runtimeId ?? null;
  return body;
}

// ── Storage Key ─────────────────────────────────────────────────────────────

const STORAGE_KEY = "dataagentx-schema-discovery-v2";

// ── Store ───────────────────────────────────────────────────────────────────

export const useSchemaDiscoveryStore = create<
  SchemaDiscoveryState & SchemaDiscoveryActions
>()(
  persist(
    (set, get) => ({
  ...initialState,

  setDiscoveryContext: (ctx) => {
    set({ discoveryContext: ctx });
  },

  fetchSchemaTree: async (ctx) => {
    const context = ctx ?? get().discoveryContext;

    // Skip if already loaded and same runtime context
    if (get().loaded && !get().loading) return;

    set({ loading: true, error: null });

    try {
      const body = buildRequestBody(context);
      const res = await apiClient.post<{
        databases: SchemaDatabaseNode[];
        warehouses?: string[];
        runtime_type: string;
        resolution_mode: string;
        message?: string;
      }>("/schema-discovery/tree", body);

      if (res.success && res.data) {
        set({
          schemaTree: res.data.databases ?? [],
          warehouses: res.data.warehouses ?? [],
          resolvedRuntimeType: res.data.runtime_type,
          resolutionMode: res.data.resolution_mode,
          loading: false,
          loaded: true,
        });
      } else {
        set({
          error: res.message || "Failed to fetch schema tree",
          loading: false,
        });
      }
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  refetchSchemaTree: async (ctx) => {
    const context = ctx ?? get().discoveryContext;
    // Do NOT clear schemaTree or loaded — stale-while-revalidate
    set({ backgroundLoading: true, error: null });

    try {
      const body = buildRequestBody(context);
      const res = await apiClient.post<{
        databases: SchemaDatabaseNode[];
        warehouses?: string[];
        runtime_type: string;
        resolution_mode: string;
        message?: string;
      }>("/schema-discovery/tree", body);

      if (res.success && res.data) {
        set({
          schemaTree: res.data.databases ?? [],
          warehouses: res.data.warehouses ?? [],
          resolvedRuntimeType: res.data.runtime_type,
          resolutionMode: res.data.resolution_mode,
          backgroundLoading: false,
          loaded: true,
        });
      } else {
        set({
          error: res.message || "Failed to fetch schema tree",
          backgroundLoading: false,
        });
      }
    } catch (e) {
      set({ error: (e as Error).message, backgroundLoading: false });
    }
  },

  fetchTableColumns: async (database, schema, table, ctx) => {
    const context = ctx ?? get().discoveryContext;
    const key = columnKey(database, schema, table);

    // Skip if already cached
    if (get().columns[key]) return;

    set({ columnsLoading: true, error: null });

    try {
      const body = buildRequestBody(context, { database, schema, table });
      const res = await apiClient.post<{
        columns: SchemaColumn[];
        runtime_type: string;
        resolution_mode: string;
      }>("/schema-discovery/columns", body);

      if (res.success && res.data) {
        set((state) => ({
          columns: { ...state.columns, [key]: res.data.columns ?? [] },
          columnsLoading: false,
        }));
      } else {
        set({
          error: res.message || "Failed to fetch table columns",
          columnsLoading: false,
        });
      }
    } catch (e) {
      set({ error: (e as Error).message, columnsLoading: false });
    }
  },

  refetchTableColumns: async (database, schema, table, ctx) => {
    const context = ctx ?? get().discoveryContext;
    const key = columnKey(database, schema, table);

    set({ columnsLoading: true, error: null });

    try {
      const body = buildRequestBody(context, { database, schema, table });
      const res = await apiClient.post<{
        columns: SchemaColumn[];
        runtime_type: string;
        resolution_mode: string;
      }>("/schema-discovery/columns", body);

      if (res.success && res.data) {
        set((state) => ({
          columns: { ...state.columns, [key]: res.data.columns ?? [] },
          columnsLoading: false,
        }));
      } else {
        set({
          error: res.message || "Failed to fetch table columns",
          columnsLoading: false,
        });
      }
    } catch (e) {
      set({ error: (e as Error).message, columnsLoading: false });
    }
  },

  fetchPreview: async (database, schema, table, limit = 50, ctx) => {
    const context = ctx ?? get().discoveryContext;
    set({ loading: true, error: null });

    try {
      const body = buildRequestBody(context, { database, schema, table, limit });
      const res = await apiClient.post<{
        columns: string[];
        rows: Record<string, unknown>[];
        row_count: number;
        runtime_type: string;
        resolution_mode: string;
      }>("/schema-discovery/preview", body);

      if (res.success && res.data) {
        set({
          previewData: {
            columns: res.data.columns ?? [],
            rows: res.data.rows ?? [],
            row_count: res.data.row_count ?? 0,
          },
          loading: false,
        });
      } else {
        set({
          error: res.message || "Failed to fetch table preview",
          loading: false,
        });
      }
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  createTable: async (params, ctx) => {
    const context = ctx ?? get().discoveryContext;

    try {
      const body = buildRequestBody(context, {
        database: params.database,
        schema: params.schema,
        table_name: params.tableName,
        columns: params.columns,
        table_type: params.tableType ?? "permanent",
        if_not_exists: params.ifNotExists ?? true,
        ...(params.primaryKeys ? { primary_keys: params.primaryKeys } : {}),
        ...(params.clusteringKeys ? { clustering_keys: params.clusteringKeys } : {}),
        ...(params.dataRetention != null ? { data_retention: params.dataRetention } : {}),
        ...(params.comment ? { comment: params.comment } : {}),
        ...(params.maskingPolicy ? { masking_policy: params.maskingPolicy } : {}),
        ...(params.createMethod ? { create_method: params.createMethod } : {}),
      });

      const res = await apiClient.post<{
        status: string;
        sql: string;
        runtime_type: string;
        resolution_mode: string;
        error?: string;
      }>("/schema-discovery/execute-ddl", body);

      if (res.success && res.data && res.data.status === "success") {
        return { success: true, sql: res.data.sql };
      } else {
        const errorMsg = res.data?.error || res.message || "Failed to create table";
        set({ error: errorMsg });
        return { success: false, error: errorMsg };
      }
    } catch (e) {
      const errorMsg = (e as Error).message;
      set({ error: errorMsg });
      return { success: false, error: errorMsg };
    }
  },

  writeTable: async (params, ctx) => {
    const context = ctx ?? get().discoveryContext;
    try {
      const body = buildRequestBody(context, {
        database: params.database,
        schema: params.schema,
        table_name: params.tableName,
        source_query: params.sourceQuery,
        write_mode: params.writeMode ?? "append",
        column_mapping: params.columnMapping ?? null,
        fix_data_types: params.fixDataTypes ?? false,
        order_by: params.orderBy ?? null,
      });
      const res = await apiClient.post<{ status: string; sql: string; error?: string }>(
        "/schema-discovery/execute-write", body,
      );
      if (res.success && res.data?.status === "success") return { success: true, sql: res.data.sql };
      const errorMsg = res.data?.error || res.message || "Write failed";
      set({ error: errorMsg });
      return { success: false, error: errorMsg };
    } catch (e) {
      const msg = (e as Error).message;
      set({ error: msg });
      return { success: false, error: msg };
    }
  },

  rewriteTable: async (params, ctx) => {
    const context = ctx ?? get().discoveryContext;
    try {
      const body = buildRequestBody(context, {
        database: params.database,
        schema: params.schema,
        table_name: params.tableName,
        source_query: params.sourceQuery,
        order_by: params.orderBy ?? null,
      });
      const res = await apiClient.post<{ status: string; sql: string; error?: string }>(
        "/schema-discovery/execute-rewrite", body,
      );
      if (res.success && res.data?.status === "success") return { success: true, sql: res.data.sql };
      const errorMsg = res.data?.error || res.message || "Rewrite failed";
      set({ error: errorMsg });
      return { success: false, error: errorMsg };
    } catch (e) {
      const msg = (e as Error).message;
      set({ error: msg });
      return { success: false, error: msg };
    }
  },

  updateTable: async (params, ctx) => {
    const context = ctx ?? get().discoveryContext;
    try {
      const body = buildRequestBody(context, {
        database: params.database,
        schema: params.schema,
        table_name: params.tableName,
        target_alias: params.targetAlias,
        source_alias: params.sourceAlias,
        join_expression: params.joinExpression,
        when_matched: params.whenMatched ?? null,
        update_mapping: params.updateMapping,
        include_not_matched: params.includeNotMatched,
        source_query: params.sourceQuery,
      });
      const res = await apiClient.post<{ status: string; sql: string; error?: string }>(
        "/schema-discovery/execute-update", body,
      );
      if (res.success && res.data?.status === "success") return { success: true, sql: res.data.sql };
      const errorMsg = res.data?.error || res.message || "Update failed";
      set({ error: errorMsg });
      return { success: false, error: errorMsg };
    } catch (e) {
      const msg = (e as Error).message;
      set({ error: msg });
      return { success: false, error: msg };
    }
  },

  reset: () => set(initialState),
    }),
    {
      name: STORAGE_KEY,
      partialize: (state) => ({
        schemaTree: state.schemaTree,
        warehouses: state.warehouses,
        columns: state.columns,
        resolvedRuntimeType: state.resolvedRuntimeType,
        resolutionMode: state.resolutionMode,
        discoveryContext: state.discoveryContext,
        loaded: state.loaded,
      }),
    }
  )
);
