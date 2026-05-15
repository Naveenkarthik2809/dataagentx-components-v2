import { z } from "zod";

export const pipelineEnvironmentEnum = z.enum(["DEV", "STAGING", "PROD"]);
export const pipelineTypeEnum = z.enum(["orchestration", "transformation"]);

export const pipelineSchema = z.object({
  name: z.string().min(1, "Name is required").max(200, "Max 200 characters"),
  description: z.string().max(1000, "Max 1000 characters").optional(),
  environment: pipelineEnvironmentEnum,
  pipelineType: pipelineTypeEnum,
  pipelineProjectId: z.string().uuid().optional(),
  systemRuntimeId: z.string().uuid().optional(),
});

export type PipelineInput = z.infer<typeof pipelineSchema>;
export type PipelineEnvironment = z.infer<typeof pipelineEnvironmentEnum>;
export type PipelineType = z.infer<typeof pipelineTypeEnum>;
