/**
 * Environment Validator — Pre-run validation of pipeline node language
 * compatibility against the selected runtime environment.
 *
 * Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.5, 8.6
 */

import type {
  CanvasNode,
  RuntimeEnvironment,
  ValidationResult,
  ValidationError,
} from "./types";

/**
 * Validates that all pipeline nodes are compatible with the selected runtime environment.
 *
 * - Databricks and Snowflake only support SQL. Any node with `codeLanguage === "python"`
 *   will produce a validation error.
 * - DataAgentX Runtime supports both SQL and Python, so validation always passes.
 *
 * This function must be called before any execution phase begins.
 */
export function validateEnvironment(
  nodes: CanvasNode[],
  runtime: RuntimeEnvironment
): ValidationResult {
  // DataAgentX Runtime supports all languages — always valid
  if (runtime === "dataagentx-runtime") {
    return { valid: true, errors: [] };
  }

  // Databricks and Snowflake only support SQL
  const errors: ValidationError[] = [];

  for (const node of nodes) {
    if (node.config.codeLanguage === "python") {
      const runtimeLabel = runtime === "databricks" ? "Databricks" : "Snowflake";
      errors.push({
        nodeId: node.id,
        nodeName: node.label,
        message: `Node "${node.label}" uses Python, but ${runtimeLabel} supports SQL only.`,
      });
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
