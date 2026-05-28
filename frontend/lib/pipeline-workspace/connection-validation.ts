/**
 * Connection validation rules for the orchestration pipeline.
 *
 * Defines which node types can connect to which other node types,
 * and provides a validation function used by the workspace store
 * when users attempt to create connections between nodes.
 */

import type { NodeType } from "./types";

export interface ConnectionRule {
  sourceTypes: NodeType[];
  targetTypes: NodeType[];
}

export const COMPATIBLE_CONNECTIONS: ConnectionRule[] = [
  { sourceTypes: ["start"], targetTypes: ["source", "source-table", "table-input", "multi-table-input", "ddl", "custom", "transform", "logic", "s3-load"] },
  { sourceTypes: ["source", "source-table", "table-input", "multi-table-input", "s3-load"], targetTypes: ["transform", "transform-pipeline", "join", "merge", "filter", "aggregate", "destination", "custom", "logic", "ddl", "mapping", "rules"] },
  { sourceTypes: ["ddl"], targetTypes: ["source", "source-table", "transform", "transform-pipeline", "custom", "destination", "logic", "ddl", "table-output", "rewrite-table", "table-update", "mapping", "s3-load", "rules", "filter", "aggregate", "join", "merge"] },
  { sourceTypes: ["transform", "transform-pipeline"], targetTypes: ["transform", "transform-pipeline", "destination", "custom", "join", "merge", "filter", "aggregate", "logic", "test", "snapshot", "ddl", "mapping", "table-output", "rewrite-table", "table-update", "rules"] },
  { sourceTypes: ["table-output", "rewrite-table", "table-update"], targetTypes: ["logic", "custom", "rules"] },
  { sourceTypes: ["join", "merge", "filter", "aggregate", "rules"], targetTypes: ["transform", "transform-pipeline", "destination", "custom", "logic", "ddl", "table-output", "rewrite-table", "table-update", "rules", "filter", "aggregate", "join", "merge"] },
  { sourceTypes: ["custom"], targetTypes: ["transform", "transform-pipeline", "destination", "custom", "logic", "source", "source-table", "ddl", "table-output", "rewrite-table", "table-update", "mapping", "s3-load", "rules"] },
  { sourceTypes: ["logic"], targetTypes: ["source", "source-table", "ddl", "transform", "custom", "destination", "logic", "s3-load", "rules"] },
  { sourceTypes: ["destination"], targetTypes: ["logic", "custom"] },
];

/**
 * Validates whether a connection between two node types is allowed.
 *
 * @param sourceType - The NodeType of the source (outgoing) node
 * @param targetType - The NodeType of the target (incoming) node
 * @returns true if the connection is valid per the compatibility rules
 */
export function isConnectionValid(sourceType: NodeType, targetType: NodeType): boolean {
  return COMPATIBLE_CONNECTIONS.some(
    (rule) => rule.sourceTypes.includes(sourceType) && rule.targetTypes.includes(targetType)
  );
}
