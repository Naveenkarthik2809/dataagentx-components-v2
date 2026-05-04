/**
 * Pipeline Workspace — Selection-driven mock data for the Node Inspector.
 *
 * Provides dynamic mock data based on user selections (database, schema, table)
 * and transform configurations. Used by the Inspector Panel to show data previews
 * at each configuration stage without backend calls.
 *
 * Requirements: 5.1, 5.2, 5.3, 5.5, 14.4
 */

import type { ColumnDef, NodeConfig } from "../types";
import { mockDatabases } from "../mock-data";

// ── Column Lookup ───────────────────────────────────────────────────────────

/**
 * Returns column definitions for a given database/schema/table path.
 * Looks up the table in `mockDatabases` and returns its columns.
 * Returns an empty array if the path is not found.
 */
export function getTableColumns(
  database: string,
  schema: string,
  table: string
): ColumnDef[] {
  const db = mockDatabases.find((d) => d.name === database);
  if (!db) return [];

  const schemaInfo = db.schemas.find((s) => s.name === schema);
  if (!schemaInfo) return [];

  const tableInfo = schemaInfo.tables.find((t) => t.name === table);
  if (!tableInfo) return [];

  return tableInfo.columns;
}

// ── Sample Row Generation ───────────────────────────────────────────────────

/**
 * Generates realistic sample rows for a given database/schema/table path.
 * Returns up to 10 sample rows based on the column definitions.
 * Returns an empty array if the table is not found.
 */
export function getSampleRows(
  database: string,
  schema: string,
  table: string
): Record<string, unknown>[] {
  const columns = getTableColumns(database, schema, table);
  if (columns.length === 0) return [];

  const rowCount = 10;
  const rows: Record<string, unknown>[] = [];

  for (let i = 0; i < rowCount; i++) {
    const row: Record<string, unknown> = {};
    for (const col of columns) {
      row[col.name] = generateValueForColumn(col, i);
    }
    rows.push(row);
  }

  return rows;
}

// ── Transform Preview ───────────────────────────────────────────────────────

/**
 * Returns a transformed data preview based on the node configuration.
 * Simulates the effect of the configured transform on sample data.
 * Falls back to raw sample rows if the transform type is not recognized
 * or if the source table is not configured.
 */
export function getTransformPreview(
  config: NodeConfig
): Record<string, unknown>[] {
  // If the node has a source table configured, use that for sample data
  const sourceRows =
    config.database && config.schema && config.table
      ? getSampleRows(config.database, config.schema, config.table)
      : getDefaultSampleRows();

  if (!config.transformType || sourceRows.length === 0) {
    return sourceRows;
  }

  switch (config.transformType) {
    case "deduplication":
      return applyDeduplication(sourceRows, config.transformConfig);
    case "filter":
      return applyFilter(sourceRows, config.transformConfig);
    case "null-handling":
      return applyNullHandling(sourceRows, config.transformConfig);
    case "pii-masking":
      return applyPiiMasking(sourceRows, config.transformConfig);
    case "type-casting":
      return applyTypeCasting(sourceRows, config.transformConfig);
    case "aggregate":
      return applyAggregate(sourceRows, config.transformConfig);
    default:
      return sourceRows;
  }
}

// ── Internal Helpers ────────────────────────────────────────────────────────

/** Generates a realistic value for a column based on its type and row index. */
function generateValueForColumn(col: ColumnDef, rowIndex: number): unknown {
  // Handle nullable columns — make some values null
  if (col.nullable && rowIndex % 5 === 4) {
    return null;
  }

  const type = col.type.toUpperCase();

  if (type.startsWith("INTEGER") || type === "INT") {
    return generateIntegerValue(col.name, rowIndex);
  }

  if (type.startsWith("DECIMAL") || type.startsWith("NUMERIC") || type === "FLOAT" || type === "DOUBLE") {
    return generateDecimalValue(col.name, rowIndex);
  }

  if (type.startsWith("VARCHAR") || type === "TEXT") {
    return generateStringValue(col.name, rowIndex, col.isPii);
  }

  if (type === "UUID") {
    return `${padHex(rowIndex + 1)}a1b2-c3d4-e5f6-7890-abcdef${padHex(rowIndex)}`;
  }

  if (type === "TIMESTAMP" || type.startsWith("TIMESTAMP")) {
    const baseDate = new Date(2024, 0, 1 + rowIndex, 9 + rowIndex, rowIndex * 7, 0);
    return baseDate.toISOString();
  }

  if (type === "BOOLEAN" || type === "BOOL") {
    return rowIndex % 2 === 0;
  }

  if (type === "JSONB" || type === "JSON") {
    return { key: `value_${rowIndex}`, count: rowIndex * 3 };
  }

  // Fallback
  return `value_${rowIndex}`;
}

/** Generates integer values with contextual awareness based on column name. */
function generateIntegerValue(colName: string, rowIndex: number): number {
  const name = colName.toLowerCase();
  if (name.includes("id") || name === "id") {
    return 1000 + rowIndex;
  }
  if (name.includes("count") || name.includes("qty") || name.includes("views")) {
    return Math.floor(Math.random() * 500) + rowIndex * 10 + 1;
  }
  if (name.includes("duration") || name.includes("sec")) {
    return (rowIndex + 1) * 120 + Math.floor(Math.random() * 60);
  }
  return rowIndex + 1;
}

/** Generates decimal values with contextual awareness based on column name. */
function generateDecimalValue(colName: string, rowIndex: number): number {
  const name = colName.toLowerCase();
  if (name.includes("amount") || name.includes("price") || name.includes("spent")) {
    return Math.round((rowIndex * 49.99 + 9.99) * 100) / 100;
  }
  return Math.round((rowIndex * 1.5 + 0.5) * 100) / 100;
}

/** Generates string values with contextual awareness based on column name. */
function generateStringValue(colName: string, rowIndex: number, isPii: boolean): string {
  const name = colName.toLowerCase();

  if (name.includes("email")) {
    return isPii ? `user${rowIndex + 1}@example.com` : `***@***.com`;
  }
  if (name.includes("name") && name.includes("full")) {
    return sampleNames[rowIndex % sampleNames.length];
  }
  if (name === "name" || name.includes("name")) {
    return sampleProductNames[rowIndex % sampleProductNames.length];
  }
  if (name.includes("phone")) {
    return isPii ? `+1-555-${String(1000 + rowIndex).slice(0, 4)}` : `***-***-****`;
  }
  if (name.includes("status")) {
    return sampleStatuses[rowIndex % sampleStatuses.length];
  }
  if (name.includes("country") || name.includes("code")) {
    return sampleCountryCodes[rowIndex % sampleCountryCodes.length];
  }
  if (name.includes("currency")) {
    return sampleCurrencies[rowIndex % sampleCurrencies.length];
  }
  if (name.includes("category")) {
    return sampleCategories[rowIndex % sampleCategories.length];
  }
  if (name.includes("segment")) {
    return sampleSegments[rowIndex % sampleSegments.length];
  }
  if (name.includes("hash")) {
    return `a3f${padHex(rowIndex)}b7c9d2e1f0${padHex(rowIndex + 5)}`;
  }
  if (name.includes("address")) {
    return `${100 + rowIndex} Main St, City ${rowIndex + 1}`;
  }
  if (name.includes("type") || name.includes("event")) {
    return sampleEventTypes[rowIndex % sampleEventTypes.length];
  }

  return `${colName}_${rowIndex + 1}`;
}

/** Pads a number to a 4-char hex string. */
function padHex(n: number): string {
  return n.toString(16).padStart(4, "0");
}

// ── Sample Data Arrays ──────────────────────────────────────────────────────

const sampleNames = [
  "Alice Johnson",
  "Bob Smith",
  "Carol Williams",
  "David Brown",
  "Eva Martinez",
  "Frank Lee",
  "Grace Kim",
  "Henry Davis",
  "Iris Wilson",
  "Jack Taylor",
];

const sampleProductNames = [
  "Widget Pro",
  "DataSync Hub",
  "CloudBridge",
  "PipelineMax",
  "StreamCore",
  "QueryEngine",
  "MetricsDash",
  "FlowBuilder",
  "SchemaForge",
  "NodeRunner",
];

const sampleStatuses = [
  "active",
  "active",
  "inactive",
  "pending",
  "active",
  "suspended",
  "active",
  "pending",
  "active",
  "inactive",
];

const sampleCountryCodes = ["US", "GB", "DE", "FR", "JP", "CA", "AU", "BR", "IN", "KR"];

const sampleCurrencies = ["USD", "EUR", "GBP", "JPY", "CAD", "AUD", "USD", "EUR", "USD", "GBP"];

const sampleCategories = [
  "Electronics",
  "Software",
  "Hardware",
  "Services",
  "Analytics",
  "Storage",
  "Networking",
  "Security",
  "AI/ML",
  "DevOps",
];

const sampleSegments = [
  "Enterprise",
  "SMB",
  "Startup",
  "Enterprise",
  "Mid-Market",
  "SMB",
  "Enterprise",
  "Startup",
  "Mid-Market",
  "Enterprise",
];

const sampleEventTypes = [
  "page_view",
  "click",
  "form_submit",
  "purchase",
  "signup",
  "login",
  "logout",
  "search",
  "download",
  "share",
];

// ── Default Sample Rows (when no source table is configured) ────────────────

function getDefaultSampleRows(): Record<string, unknown>[] {
  // Use the first table from mockDatabases as a fallback
  return getSampleRows("production_db", "public", "users");
}

// ── Transform Simulation Functions ──────────────────────────────────────────

function applyDeduplication(
  rows: Record<string, unknown>[],
  transformConfig?: Record<string, unknown>
): Record<string, unknown>[] {
  if (!transformConfig) return rows;

  const column = transformConfig.column as string | undefined;
  if (!column) return rows;

  // Simulate deduplication by keeping unique values for the specified column
  const seen = new Set<unknown>();
  return rows.filter((row) => {
    const value = row[column];
    if (seen.has(value)) return false;
    seen.add(value);
    return true;
  });
}

function applyFilter(
  rows: Record<string, unknown>[],
  transformConfig?: Record<string, unknown>
): Record<string, unknown>[] {
  if (!transformConfig) return rows;

  const column = transformConfig.column as string | undefined;
  const operator = transformConfig.operator as string | undefined;
  const value = transformConfig.value as string | undefined;

  if (!column || !operator || value === undefined) return rows;

  return rows.filter((row) => {
    const cellValue = row[column];
    if (cellValue === null || cellValue === undefined) return false;

    switch (operator) {
      case "eq":
        return String(cellValue) === value;
      case "neq":
        return String(cellValue) !== value;
      case "gt":
        return Number(cellValue) > Number(value);
      case "lt":
        return Number(cellValue) < Number(value);
      case "gte":
        return Number(cellValue) >= Number(value);
      case "lte":
        return Number(cellValue) <= Number(value);
      case "contains":
        return String(cellValue).toLowerCase().includes(value.toLowerCase());
      case "in":
        return value.split(",").map((v) => v.trim()).includes(String(cellValue));
      default:
        return true;
    }
  });
}

function applyNullHandling(
  rows: Record<string, unknown>[],
  transformConfig?: Record<string, unknown>
): Record<string, unknown>[] {
  if (!transformConfig) return rows;

  const column = transformConfig.column as string | undefined;
  const strategy = transformConfig.strategy as string | undefined;
  const staticValue = transformConfig.staticValue as string | undefined;

  if (!column || !strategy) return rows;

  if (strategy === "drop") {
    return rows.filter((row) => row[column] !== null && row[column] !== undefined);
  }

  return rows.map((row) => {
    if (row[column] === null || row[column] === undefined) {
      const newRow = { ...row };
      switch (strategy) {
        case "static":
          newRow[column] = staticValue ?? "N/A";
          break;
        case "mean": {
          const numericValues = rows
            .map((r) => r[column])
            .filter((v): v is number => typeof v === "number");
          newRow[column] =
            numericValues.length > 0
              ? Math.round(
                  (numericValues.reduce((a, b) => a + b, 0) / numericValues.length) * 100
                ) / 100
              : 0;
          break;
        }
        case "median": {
          const sorted = rows
            .map((r) => r[column])
            .filter((v): v is number => typeof v === "number")
            .sort((a, b) => a - b);
          newRow[column] =
            sorted.length > 0 ? sorted[Math.floor(sorted.length / 2)] : 0;
          break;
        }
        default:
          break;
      }
      return newRow;
    }
    return row;
  });
}

function applyPiiMasking(
  rows: Record<string, unknown>[],
  transformConfig?: Record<string, unknown>
): Record<string, unknown>[] {
  if (!transformConfig) return rows;

  const column = transformConfig.column as string | undefined;
  const strategy = transformConfig.strategy as string | undefined;

  if (!column || !strategy) return rows;

  return rows.map((row) => {
    const value = row[column];
    if (value === null || value === undefined) return row;

    const newRow = { ...row };
    const strValue = String(value);

    switch (strategy) {
      case "full_mask":
        newRow[column] = "****";
        break;
      case "partial_mask":
        newRow[column] =
          strValue.length > 4
            ? strValue.slice(0, 2) + "***" + strValue.slice(-2)
            : "****";
        break;
      case "hash":
        newRow[column] = `hash_${simpleHash(strValue)}`;
        break;
      case "tokenize":
        newRow[column] = `tok_${strValue.length}_${simpleHash(strValue).slice(0, 8)}`;
        break;
      default:
        break;
    }
    return newRow;
  });
}

function applyTypeCasting(
  rows: Record<string, unknown>[],
  transformConfig?: Record<string, unknown>
): Record<string, unknown>[] {
  if (!transformConfig) return rows;

  const column = transformConfig.column as string | undefined;
  const toType = transformConfig.toType as string | undefined;

  if (!column || !toType) return rows;

  return rows.map((row) => {
    const value = row[column];
    if (value === null || value === undefined) return row;

    const newRow = { ...row };
    const upperType = toType.toUpperCase();

    if (upperType.startsWith("INTEGER") || upperType === "INT") {
      newRow[column] = parseInt(String(value), 10) || 0;
    } else if (upperType.startsWith("VARCHAR") || upperType === "TEXT") {
      newRow[column] = String(value);
    } else if (upperType.startsWith("DECIMAL") || upperType === "FLOAT") {
      newRow[column] = parseFloat(String(value)) || 0.0;
    } else if (upperType === "BOOLEAN" || upperType === "BOOL") {
      newRow[column] = Boolean(value);
    }

    return newRow;
  });
}

function applyAggregate(
  rows: Record<string, unknown>[],
  transformConfig?: Record<string, unknown>
): Record<string, unknown>[] {
  if (!transformConfig) return rows;

  const groupBy = transformConfig.groupBy as string[] | undefined;
  const aggregations = transformConfig.aggregations as
    | Array<{ column: string; function: string }>
    | undefined;

  if (!groupBy || !aggregations || groupBy.length === 0) return rows;

  // Group rows by the groupBy columns
  const groups = new Map<string, Record<string, unknown>[]>();
  for (const row of rows) {
    const key = groupBy.map((col) => String(row[col] ?? "")).join("|");
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }

  // Aggregate each group
  const result: Record<string, unknown>[] = [];
  for (const [, groupRows] of groups) {
    const aggregatedRow: Record<string, unknown> = {};

    // Include groupBy columns
    for (const col of groupBy) {
      aggregatedRow[col] = groupRows[0][col];
    }

    // Apply aggregation functions
    for (const agg of aggregations) {
      const values = groupRows
        .map((r) => r[agg.column])
        .filter((v): v is number => typeof v === "number");

      switch (agg.function) {
        case "SUM":
          aggregatedRow[`${agg.function.toLowerCase()}_${agg.column}`] =
            values.reduce((a, b) => a + b, 0);
          break;
        case "COUNT":
          aggregatedRow[`${agg.function.toLowerCase()}_${agg.column}`] = groupRows.length;
          break;
        case "AVG":
          aggregatedRow[`${agg.function.toLowerCase()}_${agg.column}`] =
            values.length > 0
              ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 100) / 100
              : 0;
          break;
        case "MIN":
          aggregatedRow[`${agg.function.toLowerCase()}_${agg.column}`] =
            values.length > 0 ? Math.min(...values) : 0;
          break;
        case "MAX":
          aggregatedRow[`${agg.function.toLowerCase()}_${agg.column}`] =
            values.length > 0 ? Math.max(...values) : 0;
          break;
        default:
          break;
      }
    }

    result.push(aggregatedRow);
  }

  return result;
}

/** Simple deterministic hash for PII masking simulation. */
function simpleHash(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash; // Convert to 32-bit integer
  }
  return Math.abs(hash).toString(16).padStart(8, "0");
}
