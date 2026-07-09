/**
 * Snowflake Schema Store — Manages Snowflake schema discovery state.
 *
 * Provides actions for browsing databases/schemas/tables, fetching column
 * definitions, previewing table data, and executing ad-hoc queries.
 *
 * All operations call the /snowflake/* backend endpoints which resolve
 * the correct Snowflake connection (system or user) based on the
 * PIPELINE_EXECUTION_MODE environment flag.
 *
 * Data flow:
 *   UI → this store → apiClient → /snowflake/* → Snowflake
 */

import { create } from "zustand";
import { apiClient } from "@/lib/api/client";

// ── Types ───────────────────────────────────────────────────────────────────

export interface SnowflakeColumn {
  name: string;
  dataType: string;
  nullable?: boolean;
}

export interface SnowflakeTableNode {
  name: string;
}

export interface SnowflakeSchemaNode {
  name: string;
  tables: SnowflakeTableNode[];
}

export interface SnowflakeDatabaseNode {
  name: string;
  schemas: SnowflakeSchemaNode[];
}

export interface SnowflakePreviewData {
  columns: string[];
  rows: Record<string, unknown>[];
}

export interface SnowflakeQueryResult {
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
  durationMs?: number;
}

// ── State & Actions ─────────────────────────────────────────────────────────

export interface SnowflakeSchemaState {
  schemaTree: SnowflakeDatabaseNode[];
  columns: Record<string, SnowflakeColumn[]>; // key: "db.schema.table"
  previewData: SnowflakePreviewData | null;
  queryResult: SnowflakeQueryResult | null;
  loading: boolean;
  error: string | null;
}

export interface SnowflakeSchemaActions {
  /** Fetch the full database → schema → table tree */
  fetchSchemaTree: () => Promise<void>;
  /** Fetch column definitions for a specific table */
  fetchTableColumns: (db: string, schema: string, table: string) => Promise<void>;
  /** Fetch preview data (first N rows) for a specific table */
  fetchPreview: (db: string, schema: string, table: string) => Promise<void>;
  /** Execute an ad-hoc SQL query */
  executeQuery: (sql: string) => Promise<void>;
  /** Reset store to initial state */
  reset: () => void;
}

// ── Initial State ───────────────────────────────────────────────────────────

const initialState: SnowflakeSchemaState = {
  schemaTree: [],
  columns: {},
  previewData: null,
  queryResult: null,
  loading: false,
  error: null,
};

// ── Helpers ─────────────────────────────────────────────────────────────────

/** Build a cache key for column lookups */
function columnKey(db: string, schema: string, table: string): string {
  return `${db}.${schema}.${table}`;
}

// ── Store ───────────────────────────────────────────────────────────────────

export const useSnowflakeSchemaStore = create<SnowflakeSchemaState & SnowflakeSchemaActions>(
  (set) => ({
    ...initialState,

    fetchSchemaTree: async () => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.get<SnowflakeDatabaseNode[]>("/snowflake/schemas");
        if (res.success && res.data) {
          set({ schemaTree: res.data, loading: false });
        } else {
          set({ error: res.message || "Failed to fetch schema tree", loading: false });
        }
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    fetchTableColumns: async (db, schema, table) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.get<SnowflakeColumn[]>(
          `/snowflake/schemas/${encodeURIComponent(db)}/${encodeURIComponent(schema)}/${encodeURIComponent(table)}`
        );
        if (res.success && res.data) {
          const key = columnKey(db, schema, table);
          set((state) => ({
            columns: { ...state.columns, [key]: res.data },
            loading: false,
          }));
        } else {
          set({ error: res.message || "Failed to fetch table columns", loading: false });
        }
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    fetchPreview: async (db, schema, table) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.get<SnowflakePreviewData>(
          `/snowflake/schemas/${encodeURIComponent(db)}/${encodeURIComponent(schema)}/${encodeURIComponent(table)}/preview`
        );
        if (res.success && res.data) {
          set({ previewData: res.data, loading: false });
        } else {
          set({ error: res.message || "Failed to fetch preview data", loading: false });
        }
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    executeQuery: async (sql) => {
      set({ loading: true, error: null, queryResult: null });
      try {
        const res = await apiClient.post<SnowflakeQueryResult>("/snowflake/query", { sql });
        if (res.success && res.data) {
          set({ queryResult: res.data, loading: false });
        } else {
          set({ error: res.message || "Failed to execute query", loading: false });
        }
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    reset: () => set(initialState),
  })
);
