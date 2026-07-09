/**
 * Thin client for POST /api/v1/code-generation/generate.
 * Accepts a canvas node and optional pipeline variables; returns a LanguageMap.
 */

import { apiClient } from "./client";
import type { CanvasNode } from "@/lib/pipeline-workspace/types";
import type { LanguageMap } from "@/lib/pipeline-workspace/file-sync-types";

interface CodeGenerationRequest {
  node_type: string;
  node_label: string;
  config: Record<string, unknown>;
  pipeline_variables?: Record<string, string>;
}

export async function generateCodeFromApi(
  node: CanvasNode,
  pipelineVariables?: Record<string, string>,
): Promise<LanguageMap> {
  // Exclude generatedCode from the payload — it's a frontend-only cache field
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { generatedCode, ...configWithoutCode } = node.config as unknown as Record<string, unknown>;

  // Resolve qualified node_type for the backend component factory
  let nodeType: string = node.type;
  if (node.type === "transform-pipeline" && configWithoutCode.transformType) {
    nodeType = `transform-pipeline:${configWithoutCode.transformType}`;
  } else if ((node.type === "ddl" || node.type === "transaction") && configWithoutCode.subtype) {
    nodeType = `${node.type}:${configWithoutCode.subtype}`;
  } else if (node.type === "custom" && configWithoutCode.action) {
    nodeType = `custom:${configWithoutCode.action}`;
  } else if (node.type === "custom" && node.label) {
    const kebab = node.label.replace(/([a-z])([A-Z])/g, "$1-$2").replace(/\s+/g, "-").toLowerCase();
    nodeType = `custom:${kebab}`;
  } else if (node.type === "rules" && node.label) {
    const kebab = node.label.replace(/([a-z])([A-Z])/g, "$1-$2").replace(/\s+/g, "-").toLowerCase();
    nodeType = `rules:${kebab}`;
  }

  const body: CodeGenerationRequest = {
    node_type: nodeType,
    node_label: node.label,
    config: configWithoutCode,
    pipeline_variables: pipelineVariables ?? {},
  };

  const res = await apiClient.post<LanguageMap>("/code-generation/generate", body);

  if (!res.data) {
    return { sql: "", python: "", yaml: "", json: "", snowsql: "" };
  }
  return res.data;
}
