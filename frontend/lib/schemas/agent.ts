import { z } from "zod";

export const agentSchema = z.object({
  name: z.string().min(1, "Name is required"),
  modelId: z.string().uuid("Must be a valid UUID"),
  temperature: z.number().min(0).max(2),
  maxTokens: z.number().int().min(1).max(128000),
  topP: z.number().min(0).max(1),
});

export type AgentInput = z.infer<typeof agentSchema>;
