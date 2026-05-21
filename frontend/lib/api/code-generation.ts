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

  const body: CodeGenerationRequest = {
    node_type: node.type,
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
