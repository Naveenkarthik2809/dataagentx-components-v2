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
  { sourceTypes: ["start"], targetTypes: ["source", "source-table", "ddl", "custom", "transform", "logic"] },
  { sourceTypes: ["source", "source-table"], targetTypes: ["transform", "join", "merge", "filter", "aggregate", "destination", "custom", "logic", "ddl"] },
  { sourceTypes: ["ddl"], targetTypes: ["source", "source-table", "transform", "custom", "destination", "logic", "ddl"] },
  { sourceTypes: ["transform", "transform-pipeline"], targetTypes: ["transform", "destination", "custom", "join", "merge", "filter", "aggregate", "logic", "test", "snapshot", "ddl"] },
  { sourceTypes: ["join", "merge", "filter", "aggregate"], targetTypes: ["transform", "destination", "custom", "logic", "ddl"] },
  { sourceTypes: ["custom"], targetTypes: ["transform", "destination", "custom", "logic", "source", "source-table", "ddl"] },
  { sourceTypes: ["logic"], targetTypes: ["source", "source-table", "ddl", "transform", "custom", "destination", "logic"] },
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
