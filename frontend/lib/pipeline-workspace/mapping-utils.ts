import type { MappingEntry } from "./types";

/**
 * Applies a new column mapping while enforcing the 1-to-1 constraint.
 * Removes any existing mapping for the given source column OR target column,
 * then appends the new mapping.
 */
export function applyMapping(
  currentMappings: MappingEntry[],
  sourceColumn: string,
  sourceType: string,
  targetColumn: string,
  targetType: string
): MappingEntry[] {
  // Remove any existing mapping for this source OR this target
  const filtered = currentMappings.filter(
    (m) => m.sourceColumn !== sourceColumn && m.targetColumn !== targetColumn
  );
  // Add the new mapping
  return [...filtered, { sourceColumn, sourceType, targetColumn, targetType }];
}

/**
 * Removes a mapping by source column.
 * Returns a new array without the mapping for the given source column.
 */
export function removeMapping(
  currentMappings: MappingEntry[],
  sourceColumn: string
): MappingEntry[] {
  return currentMappings.filter((m) => m.sourceColumn !== sourceColumn);
}
