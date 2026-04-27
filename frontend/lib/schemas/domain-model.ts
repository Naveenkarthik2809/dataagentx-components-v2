import { z } from "zod";

// ── Event Schema ────────────────────────────────────────────────────────────

export const eventSchema = z.object({
  name: z.string().min(1, "Event name is required").max(200, "Max 200 characters"),
  classification: z.enum(["business", "system", "integration", "compliance"], {
    required_error: "Classification is required",
  }),
  description: z.string().max(1000, "Max 1000 characters").optional().default(""),
});

export type EventInput = z.infer<typeof eventSchema>;

// ── Condition Schema ────────────────────────────────────────────────────────

export const conditionSchema = z.object({
  field: z.string().min(1, "Field is required"),
  operator: z.enum([
    "equals", "not_equals", "greater_than", "less_than",
    "contains", "starts_with", "ends_with", "in", "not_in",
    "is_null", "is_not_null",
  ]),
  value: z.string().min(1, "Value is required"),
});

export type ConditionInput = z.infer<typeof conditionSchema>;

// ── Condition Group Schema ──────────────────────────────────────────────────

export const conditionGroupSchema = z.object({
  logicalOperator: z.enum(["AND", "OR"]),
  conditions: z.array(conditionSchema).min(1, "At least one condition is required"),
});

export type ConditionGroupInput = z.infer<typeof conditionGroupSchema>;

// ── Rule Schema ─────────────────────────────────────────────────────────────

export const ruleSchema = z.object({
  name: z.string().min(1, "Rule name is required").max(200, "Max 200 characters"),
  description: z.string().max(1000, "Max 1000 characters").optional().default(""),
  failureMessage: z.string().min(1, "Failure message is required"),
  priority: z.number().int().min(1, "Min priority is 1").max(10, "Max priority is 10"),
  timeoutSeconds: z.number().positive("Timeout must be greater than zero"),
});

export type RuleInput = z.infer<typeof ruleSchema>;
