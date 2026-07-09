/**
 * Pipeline Workspace — Centralized mock data service.
 *
 * Aggregates all mock data providers into a single service interface,
 * providing a unified access point for connectors, databases, columns,
 * sample rows, semantic models, domain models, transform previews,
 * and execution data.
 *
 * Requirements: 5.1, 5.4, 12.3, 12.6
 */

import type {
  ConnectorDef,
  DatabaseSchema,
  ColumnDef,
  SemanticModelDef,
  NodeConfig,
  LogLine,
  ExecutionMetrics,
} from "../types";
import type { DomainModel, IndustryCategory } from "../../mock/generators/domain-models";
import type { SemanticModelDetail } from "./mock-semantic-models";

import { mockConnectors } from "./pipeline-builder-mock";
import { mockDatabases } from "../mock-data";
import { getTableColumns, getSampleRows, getTransformPreview } from "./mock-selection-data";
import {
  getSemanticModels,
  getSemanticModelDetail,
} from "./mock-semantic-models";
import { getDomainModels, getDomainModelById } from "./mock-domain-models";
import { generateLogs, generateMetrics } from "./mock-execution-data";

// ── Interface ───────────────────────────────────────────────────────────────

export interface MockDataService {
  /** Returns all available source/target connectors. */
  getConnectors(): ConnectorDef[];

  /** Returns all mock database schemas. */
  getDatabases(): DatabaseSchema[];

  /** Returns column definitions for a given database/schema/table path. */
  getTableColumns(database: string, schema: string, table: string): ColumnDef[];

  /** Returns sample rows for a given database/schema/table path. */
  getSampleRows(database: string, schema: string, table: string): Record<string, unknown>[];

  /** Returns all semantic model definitions. */
  getSemanticModels(): SemanticModelDef[];

  /** Returns detailed semantic model info by ID, or undefined if not found. */
  getSemanticModelDetail(id: string): SemanticModelDetail | undefined;

  /** Returns domain models, optionally filtered by industry category. */
  getDomainModels(industry?: IndustryCategory): DomainModel[];

  /** Returns a single domain model by ID, or undefined if not found. */
  getDomainModelDetail(id: string): DomainModel | undefined;

  /** Returns a transformed data preview based on node configuration. */
  getTransformPreview(config: NodeConfig): Record<string, unknown>[];

  /** Generates realistic log entries for a pipeline task execution. */
  generateLogs(taskId: string): LogLine[];

  /** Returns execution metrics with row counts and per-step durations. */
  generateMetrics(): ExecutionMetrics;
}

// ── Implementation ──────────────────────────────────────────────────────────

function createMockDataService(): MockDataService {
  return {
    getConnectors(): ConnectorDef[] {
      return mockConnectors;
    },

    getDatabases(): DatabaseSchema[] {
      return mockDatabases;
    },

    getTableColumns(database: string, schema: string, table: string): ColumnDef[] {
      return getTableColumns(database, schema, table);
    },

    getSampleRows(database: string, schema: string, table: string): Record<string, unknown>[] {
      return getSampleRows(database, schema, table);
    },

    getSemanticModels(): SemanticModelDef[] {
      return getSemanticModels();
    },

    getSemanticModelDetail(id: string): SemanticModelDetail | undefined {
      return getSemanticModelDetail(id);
    },

    getDomainModels(industry?: IndustryCategory): DomainModel[] {
      return getDomainModels(industry);
    },

    getDomainModelDetail(id: string): DomainModel | undefined {
      return getDomainModelById(id);
    },

    getTransformPreview(config: NodeConfig): Record<string, unknown>[] {
      return getTransformPreview(config);
    },

    generateLogs(taskId: string): LogLine[] {
      return generateLogs(taskId);
    },

    generateMetrics(): ExecutionMetrics {
      return generateMetrics();
    },
  };
}

// ── Singleton Export ─────────────────────────────────────────────────────────

/** Singleton instance of the mock data service. */
export const mockDataService: MockDataService = createMockDataService();
