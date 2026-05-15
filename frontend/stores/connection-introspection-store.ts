/**
 * Connection Introspection Store — Manages state for real-time database
 * introspection (test connection, fetch schemas, list tables, get metadata).
 *
 * Uses the introspection POST endpoints on the data-sources router which
 * accept raw connection config (no saved record needed).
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
  fullMetadataLoading: boolean;
  fullMetadataError: string | null;

  // Record counts
  recordCounts: RecordCounts;
  recordCountsLoading: boolean;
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
  fullMetadataError: null,

  recordCounts: {},
  recordCountsLoading: false,
};

// ── Store ───────────────────────────────────────────────────────────────────

export const useConnectionIntrospectionStore = create<
  ConnectionIntrospectionState & ConnectionIntrospectionActions
>((set) => ({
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

  fetchFullMetadata: async (connectorType, config) => {
    set({ fullMetadataLoading: true, fullMetadataError: null, fullMetadata: null });
    try {
      const res = await apiClient.post<FullMetadataResult>(
        "/data-sources/full-metadata",
        { connector_type: connectorType, config }
      );
      if (res.success) {
        set({ fullMetadata: res.data, fullMetadataLoading: false });
      } else {
        set({ fullMetadataError: res.message, fullMetadataLoading: false });
      }
    } catch (e) {
      set({ fullMetadataError: (e as Error).message, fullMetadataLoading: false });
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

  fetchRecordCounts: async (connectorType, config) => {
    set({ recordCountsLoading: true });
    try {
      const res = await apiClient.post<RecordCounts>(
        "/data-sources/record-counts",
        { connector_type: connectorType, config }
      );
      if (res.success) {
        set({ recordCounts: res.data ?? {}, recordCountsLoading: false });
      } else {
        set({ recordCountsLoading: false });
      }
    } catch {
      set({ recordCountsLoading: false });
    }
  },

  reset: () => set({ ...initialState }),
}));
