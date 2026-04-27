/**
 * MockDataService — route-based resolver for mock API data.
 *
 * Matches `/api/v1/*` URL patterns to the correct generator data.
 * Supports pagination: slices data by page/pageSize and returns correct meta.
 */

import type { PaginationMeta } from "@/lib/api/types";
import * as gen from "./generators";

export interface ResolvedData<T = unknown> {
  data: T;
  meta?: PaginationMeta;
}

type RouteHandler = (params?: Record<string, unknown>) => ResolvedData;

/** Paginate an array and return the slice with pagination meta */
function paginate<T>(items: T[], params?: Record<string, unknown>): ResolvedData<T[]> {
  const page = Number(params?.page ?? 1);
  const pageSize = Number(params?.pageSize ?? 20);
  const totalCount = items.length;
  const totalPages = Math.ceil(totalCount / pageSize);
  const start = (page - 1) * pageSize;
  const data = items.slice(start, start + pageSize);

  return {
    data,
    meta: { totalCount, totalPages, currentPage: page, pageSize },
  };
}

/** Find a single item by ID from an array */
function findById<T extends { id: string }>(items: T[], params?: Record<string, unknown>): ResolvedData<T | null> {
  const id = params?.id as string | undefined;
  return { data: id ? items.find((item) => item.id === id) ?? null : null };
}

/** Route table mapping URL patterns to data resolvers */
const routes: Record<string, RouteHandler> = {
  // Data section
  "/api/v1/data/sources": (p) => paginate(gen.sources, p),
  "/api/v1/data/sources/:id": (p) => findById(gen.sources, p),
  "/api/v1/data/destinations": (p) => paginate(gen.destinations, p),
  "/api/v1/data/destinations/:id": (p) => findById(gen.destinations, p),
  "/api/v1/data/connectors": (p) => paginate(gen.connectors, p),
  "/api/v1/data/objects": (p) => paginate(gen.dataObjects, p),
  "/api/v1/data/relationships": (p) => paginate(gen.relationships, p),

  // Models section
  "/api/v1/models/schemas": (p) => paginate(gen.schemas, p),
  "/api/v1/models/contracts": (p) => paginate(gen.contracts, p),
  "/api/v1/models/domain-models": (p) => paginate(gen.domainModels, p),
  "/api/v1/models/domain-models/:id": (p) => findById(gen.domainModels, p),

  // Pipelines section
  "/api/v1/pipelines": (p) => paginate(gen.pipelines, p),
  "/api/v1/pipelines/:id": (p) => findById(gen.pipelines, p),
  "/api/v1/pipelines/runs": (p) => paginate(gen.pipelineRuns, p),
  "/api/v1/pipelines/graph/nodes": () => ({ data: gen.pipelineGraphNodes }),
  "/api/v1/pipelines/graph/edges": () => ({ data: gen.pipelineGraphEdges }),

  // Agents section
  "/api/v1/agents": (p) => paginate(gen.agents, p),
  "/api/v1/agents/:id": (p) => findById(gen.agents, p),
  "/api/v1/agents/prompts": (p) => paginate(gen.prompts, p),
  "/api/v1/agents/tools": (p) => paginate(gen.agentTools, p),
  "/api/v1/agents/rag": (p) => paginate(gen.ragContexts, p),

  // AI Models section
  "/api/v1/ai-models": (p) => paginate(gen.aiModels, p),
  "/api/v1/ai-models/:id": (p) => findById(gen.aiModels, p),

  // Reports section
  "/api/v1/reports": (p) => paginate(gen.reports, p),
  "/api/v1/reports/dashboards": (p) => paginate(gen.dashboards, p),
  "/api/v1/reports/charts": () => ({ data: gen.chartData }),

  // Rules section
  "/api/v1/rules": (p) => paginate(gen.rules, p),
  "/api/v1/rules/policies": (p) => paginate(gen.policies, p),

  // Operations section
  "/api/v1/operations/alerts": (p) => paginate(gen.alerts, p),
  "/api/v1/operations/metrics": () => ({ data: gen.metricValues }),
  "/api/v1/operations/health": () => ({ data: gen.healthStatuses }),

  // Admin section
  "/api/v1/admin/users": (p) => paginate(gen.users, p),
  "/api/v1/admin/workspaces": (p) => paginate(gen.workspaces, p),
  "/api/v1/admin/audit": (p) => paginate(gen.auditLogs, p),
  "/api/v1/admin/billing": (p) => paginate(gen.billingRecords, p),

  // Copilot
  "/api/v1/copilot/suggestions": () => ({ data: gen.suggestedQueries }),
  "/api/v1/copilot/history": (p) => paginate(gen.historicalContexts, p),

  // Projects section
  "/api/v1/projects": (p) => paginate(gen.projects, p),
  "/api/v1/projects/:id": (p) => findById(gen.projects, p),
};

/**
 * Resolve a URL to mock data.
 *
 * Supports both exact matches and parameterized routes (`:id`).
 * For parameterized routes, extracts the ID from the URL and passes it as a param.
 */
export class MockDataService {
  static resolve(url: string, params?: Record<string, unknown>): ResolvedData {
    // Ensure URL has the /api/v1/ prefix
    const normalizedUrl = url.startsWith("/api/v1/") ? url : `/api/v1/${url.replace(/^\//, "")}`;

    // Try exact match first
    const exactHandler = routes[normalizedUrl];
    if (exactHandler) {
      return exactHandler(params);
    }

    // Try parameterized route matching (e.g., /api/v1/data/sources/some-id)
    const segments = normalizedUrl.split("/");
    if (segments.length >= 5) {
      const possibleId = segments.pop()!;
      const parentPath = segments.join("/") + "/:id";
      const paramHandler = routes[parentPath];
      if (paramHandler) {
        return paramHandler({ ...params, id: possibleId });
      }
    }

    // Fallback: return empty data
    return { data: [] };
  }
}
