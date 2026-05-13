import { z } from "zod";

/**
 * Zod schema for pipeline builder URL search params.
 * Used by usePipelineUrlSync hook for validation and type-safe parsing.
 *
 * URL pattern: /pipelines/builder?mode=canvas&id={uuid}&node={nodeId}&tab=config&view=canvas&sidebarTab=schemas
 */
export const builderUrlSchema = z.object({
  mode: z.enum(["onboarding", "canvas"]).default("onboarding"),
  id: z.string().uuid().optional(),
  node: z.string().optional(),
  tab: z.enum(["config", "inspector", "add-node", "sidebar"]).optional(),
  view: z.enum(["canvas", "file-tree"]).default("canvas"),
  sidebarTab: z.string().optional(),
});

export type BuilderUrlParams = z.infer<typeof builderUrlSchema>;

/** Parse raw URLSearchParams into validated BuilderUrlParams */
export function parseBuilderUrlParams(
  searchParams: URLSearchParams
): BuilderUrlParams {
  const raw: Record<string, string | undefined> = {};
  for (const key of ["mode", "id", "node", "tab", "view", "sidebarTab"]) {
    const value = searchParams.get(key);
    if (value !== null) {
      raw[key] = value;
    }
  }
  return builderUrlSchema.parse(raw);
}
