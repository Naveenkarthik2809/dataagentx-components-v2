/**
 * Connection Introspection Store — Manages state for real-time database
 * introspection (test connection, fetch schemas, list tables, get metadata).
 *
 * Uses the introspection POST endpoints on the data-sources router which
 * accept raw connection config (no saved record needed).
 *
 * Full metadata and record counts implement stale-while-revalidate:
 *   1. Cache hit  → serve cached data immediately, refresh in background
 *   2. Cache miss → show loading, fetch, store in cache, serve
 */

import { create } from "zustand";
import { apiClient } from "@/lib/api/client";

// ── Types ───────────────────────────────────────────────────────────────────

export interface ColumnMeta {
  column_name: string;
  data_type: string;
  is_nullable: boolean;
  column_default: string | null;
  is_primary_key: boolean;
}

export interface TableMeta {
  table_name: string;
  table_type: string;
}

export interface TableWithColumns extends TableMeta {
  columns: ColumnMeta[];
}

export interface SchemaWithTables {
  schema_name: string;
  tables: TableWithColumns[];
}

export interface TestConnectionResult {
  success: boolean;
  message: string;
  latency_ms: number;
}

export interface TableMetadataResult {
  schema_name: string;
  table_name: string;
  columns: ColumnMeta[];
}

export interface FullMetadataResult {
  schemas: SchemaWithTables[];
}

export type RecordCounts = Record<string, number>; // "schema.table" -> count

interface MetadataCacheEntry {
  data: FullMetadataResult;
  cachedAt: number;
}

interface RecordCountsCacheEntry {
  data: RecordCounts;
  cachedAt: number;
}

// ── Cache key helper ────────────────────────────────────────────────────────

function buildCacheKey(connectorType: string, config: Record<string, unknown>): string {
  // Sort keys so order differences don't produce different keys
  const sorted = Object.keys(config)
    .sort()
    .reduce<Record<string, unknown>>((acc, k) => { acc[k] = config[k]; return acc; }, {});
  return `${connectorType}::${JSON.stringify(sorted)}`;
}

// ── State ───────────────────────────────────────────────────────────────────

export interface ConnectionIntrospectionState {
  // Test connection
  testResult: TestConnectionResult | null;
  testLoading: boolean;
  testError: string | null;

  // Schemas
  schemas: Array<{ schema_name: string }>;
  schemasLoading: boolean;
  schemasError: string | null;

  // Tables
  tables: TableMeta[];
  tablesLoading: boolean;
  tablesError: string | null;

  // Table metadata
  tableMetadata: TableMetadataResult | null;
  metadataLoading: boolean;
  metadataError: string | null;

  // Full metadata
  fullMetadata: FullMetadataResult | null;
  fullMetadataLoading: boolean;       // true only on cache miss (blocks UI)
  fullMetadataRevalidating: boolean;  // true on background refresh (non-blocking)
  fullMetadataError: string | null;

  // Record counts
  recordCounts: RecordCounts;
  recordCountsLoading: boolean;
  recordCountsRevalidating: boolean;

  // Persistent caches — survive component unmount/remount
  metadataCache: Record<string, MetadataCacheEntry>;
  recordCountsCache: Record<string, RecordCountsCacheEntry>;
}

// ── Actions ─────────────────────────────────────────────────────────────────

export interface ConnectionIntrospectionActions {
  testConnection: (connectorType: string, config: Record<string, unknown>) => Promise<void>;
  fetchSchemas: (connectorType: string, config: Record<string, unknown>) => Promise<void>;
  fetchTables: (connectorType: string, config: Record<string, unknown>, schemaName: string) => Promise<void>;
  fetchTableMetadata: (connectorType: string, config: Record<string, unknown>, schemaName: string, tableName: string) => Promise<void>;
  fetchFullMetadata: (connectorType: string, config: Record<string, unknown>) => Promise<void>;
  fetchFullMetadataForTable: (connectorType: string, config: Record<string, unknown>, schemaName: string, tableName: string) => Promise<void>;
  fetchRecordCounts: (connectorType: string, config: Record<string, unknown>) => Promise<void>;
  reset: () => void;
}

// ── Initial State ───────────────────────────────────────────────────────────

const initialState: ConnectionIntrospectionState = {
  testResult: null,
  testLoading: false,
  testError: null,

  schemas: [],
  schemasLoading: false,
  schemasError: null,

  tables: [],
  tablesLoading: false,
  tablesError: null,

  tableMetadata: null,
  metadataLoading: false,
  metadataError: null,

  fullMetadata: null,
  fullMetadataLoading: false,
  fullMetadataRevalidating: false,
  fullMetadataError: null,

  recordCounts: {},
  recordCountsLoading: false,
  recordCountsRevalidating: false,

  // Caches persist across resets so re-selecting the same connection is instant
  metadataCache: {},
  recordCountsCache: {},
};

// ── Store ───────────────────────────────────────────────────────────────────

export const useConnectionIntrospectionStore = create<
  ConnectionIntrospectionState & ConnectionIntrospectionActions
>((set, get) => ({
  ...initialState,

  testConnection: async (connectorType, config) => {
    set({ testLoading: true, testError: null, testResult: null });
    try {
      const res = await apiClient.post<TestConnectionResult>(
        "/data-sources/test",
        { connector_type: connectorType, config }
      );
      if (res.success) {
        set({ testResult: res.data, testLoading: false });
      } else {
        set({ testError: res.message, testLoading: false });
      }
    } catch (e) {
      set({ testError: (e as Error).message, testLoading: false });
    }
  },

  fetchSchemas: async (connectorType, config) => {
    set({ schemasLoading: true, schemasError: null, schemas: [] });
    try {
      const res = await apiClient.post<Array<{ schema_name: string }>>(
        "/data-sources/schemas",
        { connector_type: connectorType, config }
      );
      if (res.success) {
        set({ schemas: res.data ?? [], schemasLoading: false });
      } else {
        set({ schemasError: res.message, schemasLoading: false });
      }
    } catch (e) {
      set({ schemasError: (e as Error).message, schemasLoading: false });
    }
  },

  fetchTables: async (connectorType, config, schemaName) => {
    set({ tablesLoading: true, tablesError: null, tables: [] });
    try {
      const res = await apiClient.post<TableMeta[]>(
        "/data-sources/tables",
        { connector_type: connectorType, config, schema_name: schemaName }
      );
      if (res.success) {
        set({ tables: res.data ?? [], tablesLoading: false });
      } else {
        set({ tablesError: res.message, tablesLoading: false });
      }
    } catch (e) {
      set({ tablesError: (e as Error).message, tablesLoading: false });
    }
  },

  fetchTableMetadata: async (connectorType, config, schemaName, tableName) => {
    set({ metadataLoading: true, metadataError: null, tableMetadata: null });
    try {
      const res = await apiClient.post<TableMetadataResult>(
        "/data-sources/metadata",
        { connector_type: connectorType, config, schema_name: schemaName, table_name: tableName }
      );
      if (res.success) {
        set({ tableMetadata: res.data, metadataLoading: false });
      } else {
        set({ metadataError: res.message, metadataLoading: false });
      }
    } catch (e) {
      set({ metadataError: (e as Error).message, metadataLoading: false });
    }
  },

  /**
   * Stale-while-revalidate fetch for full metadata.
   *
   * Cache hit:  Serve cached data instantly → refresh in background silently.
   * Cache miss: Show loading spinner → fetch → cache → serve.
   */
  fetchFullMetadata: async (connectorType, config) => {
    const cacheKey = buildCacheKey(connectorType, config);
    const cached = get().metadataCache[cacheKey];

    if (cached) {
      // Serve stale data immediately — no loading flash
      set({
        fullMetadata: cached.data,
        fullMetadataLoading: false,
        fullMetadataError: null,
        fullMetadataRevalidating: true,
      });

      // Background revalidation — silently update cache and active data
      try {
        const res = await apiClient.post<FullMetadataResult>(
          "/data-sources/full-metadata",
          { connector_type: connectorType, config }
        );
        if (res.success && res.data) {
          set((s) => ({
            fullMetadata: res.data,
            fullMetadataRevalidating: false,
            metadataCache: {
              ...s.metadataCache,
              [cacheKey]: { data: res.data!, cachedAt: Date.now() },
            },
          }));
        } else {
          // Background refresh failed — keep showing cached data, clear spinner
          set({ fullMetadataRevalidating: false });
        }
      } catch {
        set({ fullMetadataRevalidating: false });
      }
    } else {
      // Cache miss — block UI with loading spinner until first fetch completes
      set({
        fullMetadataLoading: true,
        fullMetadataError: null,
        fullMetadata: null,
        fullMetadataRevalidating: false,
      });
      try {
        const res = await apiClient.post<FullMetadataResult>(
          "/data-sources/full-metadata",
          { connector_type: connectorType, config }
        );
        if (res.success && res.data) {
          set((s) => ({
            fullMetadata: res.data,
            fullMetadataLoading: false,
            metadataCache: {
              ...s.metadataCache,
              [cacheKey]: { data: res.data!, cachedAt: Date.now() },
            },
          }));
        } else {
          set({ fullMetadataError: res.message, fullMetadataLoading: false });
        }
      } catch (e) {
        set({ fullMetadataError: (e as Error).message, fullMetadataLoading: false });
      }
    }
  },

  fetchFullMetadataForTable: async (connectorType, config, schemaName, tableName) => {
    set({ metadataLoading: true, metadataError: null, tableMetadata: null });
    try {
      const res = await apiClient.post<TableMetadataResult>(
        "/data-sources/full-metadata/table",
        { connector_type: connectorType, config, schema_name: schemaName, table_name: tableName }
      );
      if (res.success) {
        set({ tableMetadata: res.data, metadataLoading: false });
      } else {
        set({ metadataError: res.message, metadataLoading: false });
      }
    } catch (e) {
      set({ metadataError: (e as Error).message, metadataLoading: false });
    }
  },

  /**
   * Stale-while-revalidate fetch for record counts.
   *
   * Same strategy as fetchFullMetadata — serve cache instantly, refresh silently.
   */
  fetchRecordCounts: async (connectorType, config) => {
    const cacheKey = buildCacheKey(connectorType, config);
    const cached = get().recordCountsCache[cacheKey];

    if (cached) {
      set({
        recordCounts: cached.data,
        recordCountsLoading: false,
        recordCountsRevalidating: true,
      });

      try {
        const res = await apiClient.post<RecordCounts>(
          "/data-sources/record-counts",
          { connector_type: connectorType, config }
        );
        if (res.success && res.data) {
          set((s) => ({
            recordCounts: res.data ?? {},
            recordCountsRevalidating: false,
            recordCountsCache: {
              ...s.recordCountsCache,
              [cacheKey]: { data: res.data ?? {}, cachedAt: Date.now() },
            },
          }));
        } else {
          set({ recordCountsRevalidating: false });
        }
      } catch {
        set({ recordCountsRevalidating: false });
      }
    } else {
      set({ recordCountsLoading: true, recordCountsRevalidating: false });
      try {
        const res = await apiClient.post<RecordCounts>(
          "/data-sources/record-counts",
          { connector_type: connectorType, config }
        );
        if (res.success && res.data) {
          set((s) => ({
            recordCounts: res.data ?? {},
            recordCountsLoading: false,
            recordCountsCache: {
              ...s.recordCountsCache,
              [cacheKey]: { data: res.data ?? {}, cachedAt: Date.now() },
            },
          }));
        } else {
          set({ recordCountsLoading: false });
        }
      } catch {
        set({ recordCountsLoading: false });
      }
    }
  },

  reset: () =>
    set((s) => ({
      ...initialState,
      // Preserve caches across wizard resets so re-opening the same connection is instant
      metadataCache: s.metadataCache,
      recordCountsCache: s.recordCountsCache,
    })),
}));
