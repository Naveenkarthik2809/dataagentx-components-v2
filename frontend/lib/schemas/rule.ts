import { z } from "zod";

export const ruleSchema = z.object({
  name: z.string().min(1, "Name is required"),
  type: z.enum(["validation", "transformation", "routing", "alerting"]),
  priority: z.number().int().min(0).max(1000),
  conditions: z
    .array(
      z.object({
        field: z.string(),
        operator: z.string(),
        value: z.unknown(),
      }),
    )
    .min(1, "At least one condition required"),
  actions: z
    .array(
      z.object({
        type: z.string(),
        config: z.record(z.string(), z.unknown()),
      }),
    )
    .min(1, "At least one action required"),
});

export type RuleInput = z.infer<typeof ruleSchema>;
