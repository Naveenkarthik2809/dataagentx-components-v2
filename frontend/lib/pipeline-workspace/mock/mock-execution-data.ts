/**
 * Pipeline Workspace — Mock execution data for the Pipeline Runner.
 *
 * Provides realistic log entries and execution metrics for full-run mode.
 * Used by the WorkspaceStore to populate the Live Logs and Metrics tabs
 * in the Pipeline Runner panel.
 *
 * Requirements: 19.6, 19.7, 19.8
 */

import type { LogTag, LogLine, ExecutionMetrics } from "../types";

// ── Log Generation ──────────────────────────────────────────────────────────

/**
 * Generates a realistic sequence of log entries for a pipeline task execution.
 * Includes INFO, SUCC, WARN, ERR, and DBT log tags with timestamped entries.
 */
export function generateLogs(taskId: string): LogLine[] {
  const baseTime = new Date();
  const logs: LogLine[] = [];

  const logSequence: Array<{ offsetMs: number; tag: LogTag; message: string }> = [
    { offsetMs: 0, tag: "INFO", message: "Initializing execution environment..." },
    { offsetMs: 120, tag: "INFO", message: "Loading pipeline configuration from workspace store" },
    { offsetMs: 340, tag: "DBT", message: "dbt deps — Installing packages from packages.yml" },
    { offsetMs: 890, tag: "DBT", message: "dbt deps — Successfully installed 3 packages" },
    { offsetMs: 1200, tag: "INFO", message: "Connecting to source database: production_db" },
    { offsetMs: 1850, tag: "SUCC", message: "Source connection established (latency: 42ms)" },
    { offsetMs: 2100, tag: "INFO", message: "Extracting rows from public.users (estimated: 1,245,000 rows)" },
    { offsetMs: 4500, tag: "INFO", message: "Extraction progress: 25% complete (311,250 rows)" },
    { offsetMs: 7200, tag: "INFO", message: "Extraction progress: 50% complete (622,500 rows)" },
    { offsetMs: 9800, tag: "INFO", message: "Extraction progress: 75% complete (933,750 rows)" },
    { offsetMs: 12400, tag: "SUCC", message: "Extraction complete: 1,245,000 rows extracted in 12.4s" },
    { offsetMs: 12600, tag: "INFO", message: "Starting transformation phase..." },
    { offsetMs: 13100, tag: "DBT", message: "dbt run — Executing model: stg_users" },
    { offsetMs: 14200, tag: "WARN", message: "Column 'phone_number' contains 3.2% null values — applying null-handling strategy" },
    { offsetMs: 15800, tag: "DBT", message: "dbt run — Model stg_users completed (1.2s)" },
    { offsetMs: 16000, tag: "DBT", message: "dbt run — Executing model: int_user_metrics" },
    { offsetMs: 17500, tag: "WARN", message: "Deduplication removed 847 duplicate records on column 'user_id'" },
    { offsetMs: 18900, tag: "DBT", message: "dbt run — Model int_user_metrics completed (2.9s)" },
    { offsetMs: 19200, tag: "INFO", message: "Applying PII masking to columns: email, phone_number" },
    { offsetMs: 20100, tag: "SUCC", message: "Transformation complete: 1,244,153 rows transformed" },
    { offsetMs: 20400, tag: "DBT", message: "dbt test — Running 5 data quality tests" },
    { offsetMs: 21800, tag: "SUCC", message: "dbt test — 4/5 tests passed" },
    { offsetMs: 22000, tag: "WARN", message: "dbt test — Test 'unique_user_id' passed with warning: 2 near-duplicates detected" },
    { offsetMs: 22500, tag: "INFO", message: "Starting load phase to target: marts.dim_users" },
    { offsetMs: 24200, tag: "INFO", message: "Load progress: 50% complete (622,076 rows)" },
    { offsetMs: 26000, tag: "SUCC", message: "Load complete: 1,244,153 rows loaded to marts.dim_users" },
    { offsetMs: 26200, tag: "DBT", message: "dbt run — Refreshing downstream exposures" },
    { offsetMs: 27100, tag: "SUCC", message: "Pipeline execution completed successfully" },
  ];

  for (const entry of logSequence) {
    const timestamp = new Date(baseTime.getTime() + entry.offsetMs);
    logs.push({
      timestamp: timestamp.toISOString(),
      tag: entry.tag,
      message: entry.message,
      taskId,
    });
  }

  return logs;
}

// ── Metrics Generation ──────────────────────────────────────────────────────

/**
 * Returns realistic execution metrics with row counts and per-step durations.
 */
export function generateMetrics(): ExecutionMetrics {
  return {
    rowsExtracted: 1_245_000,
    rowsTransformed: 1_244_153,
    rowsLoaded: 1_244_153,
    stepDurations: [
      { step: "Initialization", durationMs: 340 },
      { step: "Source Connection", durationMs: 650 },
      { step: "Extraction", durationMs: 12_400 },
      { step: "Staging Transform (stg_users)", durationMs: 2_700 },
      { step: "Intermediate Transform (int_user_metrics)", durationMs: 3_100 },
      { step: "PII Masking", durationMs: 900 },
      { step: "Data Quality Tests", durationMs: 1_600 },
      { step: "Load to Target", durationMs: 3_500 },
      { step: "Downstream Refresh", durationMs: 900 },
    ],
  };
}
