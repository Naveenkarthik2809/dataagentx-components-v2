/**
 * Config-Based Execution Engine
 *
 * Generates execution tasks, logs, and metrics from the actual canvas nodes
 * and their configurations rather than hardcoded mock data.
 */

import type {
  CanvasNode,
  CanvasConnection,
  PipelineExecution,
  ExecutionTask,
  LogLine,
  LogTag,
  ExecutionMetrics,
} from "../types";

// ── Topological Sort ────────────────────────────────────────────────────────

/**
 * Returns nodes in topological order (respecting connection flow).
 * Nodes without connections are ordered by position.x (left to right).
 */
function topologicalSort(nodes: CanvasNode[], connections: CanvasConnection[]): CanvasNode[] {
  const adj = new Map<string, string[]>();
  const inDegree = new Map<string, number>();

  for (const node of nodes) {
    adj.set(node.id, []);
    inDegree.set(node.id, 0);
  }

  for (const conn of connections) {
    adj.get(conn.sourceNodeId)?.push(conn.targetNodeId);
    inDegree.set(conn.targetNodeId, (inDegree.get(conn.targetNodeId) ?? 0) + 1);
  }

  // Kahn's algorithm
  const queue: string[] = [];
  for (const [id, degree] of inDegree) {
    if (degree === 0) queue.push(id);
  }

  // Sort initial queue by position.x for deterministic ordering
  queue.sort((a, b) => {
    const nodeA = nodes.find((n) => n.id === a);
    const nodeB = nodes.find((n) => n.id === b);
    return (nodeA?.position.x ?? 0) - (nodeB?.position.x ?? 0);
  });

  const sorted: string[] = [];
  while (queue.length > 0) {
    const current = queue.shift()!;
    sorted.push(current);
    for (const neighbor of adj.get(current) ?? []) {
      const newDegree = (inDegree.get(neighbor) ?? 1) - 1;
      inDegree.set(neighbor, newDegree);
      if (newDegree === 0) queue.push(neighbor);
    }
  }

  // Map back to nodes, preserving order
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  return sorted.map((id) => nodeMap.get(id)!).filter(Boolean);
}

// ── Node Category Detection ─────────────────────────────────────────────────

type NodeCategory = "source" | "transform" | "target" | "control" | "other";

function getNodeCategory(node: CanvasNode): NodeCategory {
  switch (node.type) {
    case "source":
    case "source-table":
    case "import":
    case "s3-load":
      return "source";
    case "transform":
    case "transform-pipeline":
    case "join":
    case "merge":
    case "filter":
    case "aggregate":
    case "logic":
    case "rules":
    case "virtual-object":
      return "transform";
    case "model":
    case "exposure":
    case "destination":
    case "semantic-model":
    case "domain-model":
      return "target";
    case "start":
    case "ddl":
    case "transaction":
      return "control";
    default:
      return "other";
  }
}

// ── Execution Creation ──────────────────────────────────────────────────────

/**
 * Creates a PipelineExecution from the actual canvas nodes and connections.
 * Tasks are derived from nodes in topological order.
 * Start nodes are excluded from tasks (they're just entry points).
 */
export function createConfigExecution(
  mode: "run" | "dry-run",
  nodes: CanvasNode[],
  connections: CanvasConnection[],
): PipelineExecution {
  const sortedNodes = topologicalSort(nodes, connections);

  // Exclude start nodes from execution tasks
  const executableNodes = sortedNodes.filter((n) => n.type !== "start");

  const tasks: ExecutionTask[] = executableNodes.map((node) => ({
    id: `task-${node.id}`,
    name: node.label,
    status: "pending" as const,
  }));

  // If no executable nodes, add a placeholder
  if (tasks.length === 0) {
    tasks.push({ id: "task-empty", name: "No nodes to execute", status: "pending" });
  }

  return {
    id: `exec-${Date.now()}`,
    phase: "initialization",
    mode,
    tasks,
    startedAt: new Date().toISOString(),
  };
}

// ── Log Generation ──────────────────────────────────────────────────────────

/**
 * Generates log messages specific to a node based on its type and config.
 */
function generateNodeLogs(node: CanvasNode, category: NodeCategory): Array<{ tag: LogTag; message: string }> {
  const config = node.config;
  const label = node.label;

  switch (category) {
    case "source": {
      const db = config.database || "default_db";
      const schema = config.schema || "public";
      const table = config.table || label.toLowerCase().replace(/\s+/g, "_");
      const connector = config.connector || "database";
      return [
        { tag: "INFO", message: `[${label}] Connecting to ${connector}: ${db}.${schema}` },
        { tag: "INFO", message: `[${label}] Extracting rows from ${db}.${schema}.${table}` },
        { tag: "SUCC", message: `[${label}] Extraction complete` },
      ];
    }
    case "transform": {
      const transformType = config.transformType || config.subtype || node.type;
      const logs: Array<{ tag: LogTag; message: string }> = [
        { tag: "INFO", message: `[${label}] Starting transformation: ${transformType}` },
      ];
      if (node.type === "join" || node.type === "merge") {
        logs.push({ tag: "INFO", message: `[${label}] Performing ${node.type} operation` });
      } else if (node.type === "filter") {
        logs.push({ tag: "INFO", message: `[${label}] Applying filter conditions` });
      } else if (node.type === "aggregate") {
        logs.push({ tag: "INFO", message: `[${label}] Computing aggregations` });
      } else if (node.type === "rules") {
        logs.push({ tag: "INFO", message: `[${label}] Evaluating business rules` });
      } else {
        logs.push({ tag: "INFO", message: `[${label}] Processing data transformation` });
      }
      logs.push({ tag: "SUCC", message: `[${label}] Transformation complete` });
      return logs;
    }
    case "target": {
      const targetSchema = config.targetSchema || config.schema || "marts";
      const materialization = config.materialization || "table";
      return [
        { tag: "INFO", message: `[${label}] Loading data to ${targetSchema} (${materialization})` },
        { tag: "INFO", message: `[${label}] Writing rows to target` },
        { tag: "SUCC", message: `[${label}] Load complete` },
      ];
    }
    case "control": {
      if (node.type === "ddl") {
        const subtype = config.subtype || "DDL";
        return [
          { tag: "INFO", message: `[${label}] Executing DDL: ${subtype}` },
          { tag: "SUCC", message: `[${label}] DDL operation complete` },
        ];
      }
      if (node.type === "transaction") {
        const subtype = config.subtype || "transaction";
        return [
          { tag: "INFO", message: `[${label}] ${subtype} executed` },
        ];
      }
      return [
        { tag: "INFO", message: `[${label}] Executing control step` },
        { tag: "SUCC", message: `[${label}] Complete` },
      ];
    }
    default:
      return [
        { tag: "INFO", message: `[${label}] Executing step` },
        { tag: "SUCC", message: `[${label}] Complete` },
      ];
  }
}

/**
 * Generates realistic log entries from the actual pipeline nodes.
 * Logs are ordered by execution flow and include config-specific details.
 */
export function generateConfigLogs(
  nodes: CanvasNode[],
  connections: CanvasConnection[],
): LogLine[] {
  const sortedNodes = topologicalSort(nodes, connections);
  const executableNodes = sortedNodes.filter((n) => n.type !== "start");
  const baseTime = new Date();
  const logs: LogLine[] = [];
  let offsetMs = 0;

  // Initial setup logs
  logs.push({
    timestamp: new Date(baseTime.getTime() + offsetMs).toISOString(),
    tag: "INFO",
    message: "Initializing execution environment...",
    taskId: executableNodes[0]?.id ? `task-${executableNodes[0].id}` : "task-init",
  });
  offsetMs += 200;

  logs.push({
    timestamp: new Date(baseTime.getTime() + offsetMs).toISOString(),
    tag: "INFO",
    message: "Loading pipeline configuration from workspace",
    taskId: executableNodes[0]?.id ? `task-${executableNodes[0].id}` : "task-init",
  });
  offsetMs += 300;

  // Per-node logs
  for (const node of executableNodes) {
    const category = getNodeCategory(node);
    const nodeLogs = generateNodeLogs(node, category);
    const taskId = `task-${node.id}`;

    for (const entry of nodeLogs) {
      offsetMs += Math.floor(Math.random() * 800) + 200;
      logs.push({
        timestamp: new Date(baseTime.getTime() + offsetMs).toISOString(),
        tag: entry.tag,
        message: entry.message,
        taskId,
      });
    }

    // Occasional warnings (20% chance per node)
    if (Math.random() < 0.2) {
      offsetMs += 100;
      logs.push({
        timestamp: new Date(baseTime.getTime() + offsetMs).toISOString(),
        tag: "WARN",
        message: `[${node.label}] Minor data quality issue detected — handled automatically`,
        taskId,
      });
    }
  }

  // Final success log
  offsetMs += 500;
  logs.push({
    timestamp: new Date(baseTime.getTime() + offsetMs).toISOString(),
    tag: "SUCC",
    message: "Pipeline execution completed successfully",
    taskId: executableNodes.length > 0 ? `task-${executableNodes[executableNodes.length - 1].id}` : "task-done",
  });

  return logs;
}

// ── Metrics Generation ──────────────────────────────────────────────────────

/**
 * Generates execution metrics based on actual pipeline nodes.
 * Row counts flow through the pipeline with realistic attrition.
 * Step durations are randomized but proportional to node complexity.
 */
export function generateConfigMetrics(
  nodes: CanvasNode[],
  connections: CanvasConnection[],
): ExecutionMetrics {
  const sortedNodes = topologicalSort(nodes, connections);
  const executableNodes = sortedNodes.filter((n) => n.type !== "start");

  // Generate a base row count
  const baseRows = Math.floor(Math.random() * 500_000) + 50_000;
  let currentRows = baseRows;

  const stepDurations: Array<{ step: string; durationMs: number }> = [];

  // Initialization step
  stepDurations.push({
    step: "Initialization",
    durationMs: Math.floor(Math.random() * 300) + 100,
  });

  for (const node of executableNodes) {
    const category = getNodeCategory(node);

    // Duration varies by category
    let baseDuration: number;
    switch (category) {
      case "source":
        baseDuration = Math.floor(Math.random() * 3000) + 1000;
        break;
      case "transform":
        baseDuration = Math.floor(Math.random() * 2000) + 500;
        // Transforms may reduce rows slightly
        currentRows = Math.floor(currentRows * (0.92 + Math.random() * 0.08));
        break;
      case "target":
        baseDuration = Math.floor(Math.random() * 2500) + 800;
        break;
      default:
        baseDuration = Math.floor(Math.random() * 500) + 100;
    }

    stepDurations.push({
      step: node.label,
      durationMs: baseDuration,
    });
  }

  return {
    rowsExtracted: baseRows,
    rowsTransformed: Math.floor(currentRows * 0.98),
    rowsLoaded: currentRows,
    stepDurations,
  };
}
