/**
 * Data Types API client — fetch supported column data types from the runtime.
 */

import { apiClient } from "./client";

/**
 * Fetch the column data types supported by the connected runtime.
 * Returns an empty array on error so the caller can fall back gracefully.
 */
export async function fetchDataTypes(runtimeId?: string): Promise<string[]> {
  const res = await apiClient.post<{ data_types: string[] }>(
    "/schema-discovery/data-types",
    { runtime_id: runtimeId ?? null },
  );

  if (res.success && res.data) {
    return res.data.data_types ?? [];
  }
  return [];
}
