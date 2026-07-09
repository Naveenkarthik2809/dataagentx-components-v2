import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import type { ConditionalVisibility } from "@/lib/pipeline-workspace/types";

/**
 * Extracts column options from a single node's config.
 * Returns null when the node holds no column information (pass-through node).
 */
export function extractColumnsFromNode(cfg: Record<string, unknown>): Array<{ label: string; value: string; type: string }> | null {
  const rawColumns =
    (cfg.createTableColumns as unknown) ??  // DDL create-table
    (cfg.tableColumns as unknown) ??        // table-input auto-fetched
    (cfg.columns as unknown) ??             // source-config-wizard / generic
    null;

  if (rawColumns === null || rawColumns === undefined) {
    // Check selectedColumns fallback
    if (cfg.selectedColumns) {
      const allCols = Object.values(cfg.selectedColumns as Record<string, string[]>).flat();
      if (allCols.length > 0) return allCols.map((col) => ({ label: col, value: col, type: "" }));
    }
    return null;
  }

  // Comma-separated string (table-input manual field)
  if (typeof rawColumns === "string" && rawColumns.trim()) {
    return rawColumns
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean)
      .map((name) => ({ label: name, value: name, type: "" }));
  }

  if (Array.isArray(rawColumns) && rawColumns.length > 0) {
    return (rawColumns as Array<{ name: string; type?: string; data_type?: string; dataType?: string }>)
      .filter((col) => col && typeof col.name === "string")
      .map((col) => ({ label: col.name, value: col.name, type: col.type ?? col.data_type ?? col.dataType ?? "" }));
  }

  return null;
}

/**
 * Resolves column options by walking up the node chain until a source with
 * columns is found. This lets transform-pipeline chains inherit columns from
 * the original Table Input / source-table node.
 */
export function resolveUpstreamColumns(nodeId: string): Array<{ label: string; value: string; type: string }> {
  const { nodes, connections } = useWorkspaceStore.getState();
  const visited = new Set<string>();

  // BFS/walk upstream
  let currentId = nodeId;
  for (let depth = 0; depth < 20; depth++) {
    if (visited.has(currentId)) break;
    visited.add(currentId);

    const inbound = connections.find((c) => c.targetNodeId === currentId);
    if (!inbound) break;

    const upstream = nodes.find((n) => n.id === inbound.sourceNodeId);
    if (!upstream) break;

    const cfg = upstream.config as Record<string, unknown>;
    const cols = extractColumnsFromNode(cfg);

    if (cols && cols.length > 0) return cols;

    // Pass-through node (transform-pipeline etc.) — keep walking up
    currentId = upstream.id;
  }

  return [];
}

/**
 * Evaluates whether a field should be visible based on a conditional visibility rule.
 */
export function evaluateVisibility(
  condition: ConditionalVisibility,
  currentConfig: Record<string, unknown>,
): boolean {
  const controllingValue = currentConfig[condition.field];

  switch (condition.operator) {
    case "eq":
      return controllingValue === condition.value;
    case "neq":
      return controllingValue !== condition.value;
    case "in":
      return Array.isArray(condition.value)
        ? (condition.value as unknown[]).includes(controllingValue)
        : false;
    case "notIn":
      return Array.isArray(condition.value)
        ? !(condition.value as unknown[]).includes(controllingValue)
        : true;
    default:
      return true;
  }
}

/**
 * Builds a source query by walking upstream to find the nearest table source.
 */
export function buildSourceQuery(nodeId: string): string {
  const { nodes, connections } = useWorkspaceStore.getState();
  const visited = new Set<string>();
  let currentId = nodeId;
  for (let depth = 0; depth < 20; depth++) {
    if (visited.has(currentId)) break;
    visited.add(currentId);
    const inbound = connections.find((c) => c.targetNodeId === currentId);
    if (!inbound) break;
    const upstream = nodes.find((n) => n.id === inbound.sourceNodeId);
    if (!upstream) break;
    const cfg = upstream.config as Record<string, unknown>;
    const schema = (cfg.schema as string) ?? "";
    const table = (cfg.table as string) ?? (cfg.tableName as string) ?? "";
    if (schema && table) return `SELECT * FROM ${schema}.${table}`;
    currentId = upstream.id;
  }
  return "SELECT * FROM source_data";
}

/**
 * Recursively counts rules in a business rules tree.
 */
export function countRules(rules: Array<{ type: string; children?: Array<{ type: string; children?: unknown[] }> }>): number {
  if (!rules || !Array.isArray(rules)) return 0;
  let count = 0;
  for (const r of rules) {
    if (r.type === "rule") count++;
    else if (r.type === "group" && Array.isArray(r.children)) {
      count += countRules(r.children as Array<{ type: string; children?: Array<{ type: string; children?: unknown[] }> }>);
    }
  }
  return count;
}
