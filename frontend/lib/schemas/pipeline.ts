import { z } from "zod";

export const pipelineSchema = z.object({
  name: z.string().min(1, "Name is required").max(200, "Max 200 characters"),
  description: z.string().max(1000, "Max 1000 characters").optional(),
});

export type PipelineInput = z.infer<typeof pipelineSchema>;
