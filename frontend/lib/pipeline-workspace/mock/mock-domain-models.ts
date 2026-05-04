/**
 * Pipeline Workspace — Mock domain model data for the pipeline builder context.
 *
 * Uses the existing `domainModels` generator from `frontend/lib/mock/generators/domain-models.ts`
 * and provides lookup functions for use in the Node Palette and Inspector Panel.
 */

import {
  domainModels,
  type DomainModel,
  type IndustryCategory,
} from "../../mock/generators/domain-models";

// ── Lookup Functions ────────────────────────────────────────────────────────

/**
 * Returns domain models, optionally filtered by industry category.
 * If no industry is provided, returns all domain models.
 */
export function getDomainModels(industry?: IndustryCategory): DomainModel[] {
  if (!industry) {
    return domainModels;
  }
  return domainModels.filter((model) => model.industry === industry);
}

/**
 * Returns a single domain model by its ID, or undefined if not found.
 */
export function getDomainModelById(id: string): DomainModel | undefined {
  return domainModels.find((model) => model.id === id);
}

/**
 * Returns all unique industry categories present in the domain models.
 */
export function getIndustryCategories(): IndustryCategory[] {
  const categories = new Set<IndustryCategory>(
    domainModels.map((model) => model.industry)
  );
  return Array.from(categories);
}

/**
 * Searches domain models by name (case-insensitive partial match).
 * Optionally filters by industry as well.
 */
export function searchDomainModels(
  query: string,
  industry?: IndustryCategory
): DomainModel[] {
  const filtered = getDomainModels(industry);
  if (!query.trim()) {
    return filtered;
  }
  const lowerQuery = query.toLowerCase();
  return filtered.filter((model) =>
    model.name.toLowerCase().includes(lowerQuery)
  );
}
