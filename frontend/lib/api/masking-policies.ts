/**
 * Masking Policy API client — fetch and create masking policies on the runtime.
 */

import { apiClient } from "./client";

export interface MaskingPolicyInfo {
  name: string;
  database_name: string;
  schema_name: string;
  kind: string;
  return_type: string;
  comment: string;
}

export interface CreateMaskingPolicyParams {
  runtime_id?: string;
  database: string;
  schema: string;
  policy_name: string;
  mask_type: "full_mask" | "partial_mask" | "hash" | "custom";
  data_type?: string;
  visible_roles?: string[];
  custom_expression?: string;
  comment?: string;
}

/**
 * Fetch existing masking policies from the runtime.
 */
export async function fetchMaskingPolicies(
  runtimeId?: string,
  database?: string,
  schema?: string,
): Promise<MaskingPolicyInfo[]> {
  const body: Record<string, unknown> = { runtime_id: runtimeId ?? null };
  if (database) body.database = database;
  if (schema) body.schema = schema;

  const res = await apiClient.post<{ policies: MaskingPolicyInfo[] }>(
    "/schema-discovery/masking-policies",
    body,
  );

  if (res.success && res.data) {
    return res.data.policies ?? [];
  }
  return [];
}

/**
 * Create a new masking policy on the runtime.
 */
export async function createMaskingPolicy(
  params: CreateMaskingPolicyParams,
): Promise<{ success: boolean; qualified_name?: string; sql?: string; error?: string }> {
  const res = await apiClient.post<{
    status: string;
    sql: string;
    policy_name: string;
    qualified_name: string;
  }>("/schema-discovery/create-masking-policy", params);

  if (res.success && res.data) {
    return {
      success: true,
      qualified_name: res.data.qualified_name,
      sql: res.data.sql,
    };
  }
  return { success: false, error: res.message || "Failed to create masking policy" };
}

/**
 * Delete a masking policy from the runtime.
 */
export async function deleteMaskingPolicy(
  runtimeId?: string,
  database?: string,
  schema?: string,
  policyName?: string,
): Promise<{ success: boolean; error?: string }> {
  const res = await apiClient.post<{ status: string; error?: string }>(
    "/schema-discovery/delete-masking-policy",
    { runtime_id: runtimeId ?? null, database, schema, policy_name: policyName },
  );

  if (res.success && res.data?.status === "success") {
    return { success: true };
  }
  return { success: false, error: res.message || "Failed to delete masking policy" };
}
