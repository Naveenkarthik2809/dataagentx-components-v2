/**
 * Pure filtering utility for the SourceTargetPicker sidebar.
 *
 * Filters Data_Source records by:
 *   1. Case-insensitive substring match on `source.name` against `searchQuery`
 *   2. Connector type category filtering by resolving `source.type` or
 *      `source.connectorType` against the connector catalog's `category` field
 *
 * Both filters are combined with AND logic. When `connectorTypeFilter` is "all"
 * and `searchQuery` is empty, all records are returned.
 */

import type { Source } from "@/lib/mock/generators";
import type { Connector } from "@/lib/mock/generators";

/**
 * Filters an array of Data_Source records based on a search query and a
 * connector type category filter.
 *
 * @param sources - The full list of Data_Source records to filter.
 * @param searchQuery - Text to match against `source.name` (case-insensitive substring).
 * @param connectorTypeFilter - A connector category (e.g. "database", "warehouse") or "all".
 * @param connectorCatalog - The full connector catalog used to resolve source types to categories.
 * @returns The subset of sources matching both the search query AND the connector type filter.
 */
export function filterDataSources(
  sources: Source[],
  searchQuery: string,
  connectorTypeFilter: string,
  connectorCatalog: Connector[]
): Source[] {
  const trimmedQuery = searchQuery.trim().toLowerCase();
  const isFilterAll = connectorTypeFilter === "all";

  // Fast path: no filtering needed
  if (!trimmedQuery && isFilterAll) {
    return sources;
  }

  // Build a lookup map from connector name (lowercase) → category for efficient resolution
  const connectorCategoryMap = new Map<string, string>();
  for (const connector of connectorCatalog) {
    connectorCategoryMap.set(connector.name.toLowerCase(), connector.category);
  }

  return sources.filter((source) => {
    // 1. Search filter: case-insensitive substring match on source.name
    if (trimmedQuery && !source.name.toLowerCase().includes(trimmedQuery)) {
      return false;
    }

    // 2. Connector type filter: resolve source's connector type to a catalog category
    if (!isFilterAll) {
      const sourceConnectorName = (source.type ?? source.connectorType ?? "").toLowerCase();
      const resolvedCategory = connectorCategoryMap.get(sourceConnectorName);

      if (resolvedCategory !== connectorTypeFilter) {
        return false;
      }
    }

    return true;
  });
}
