import { z } from "zod";

export const createSourceSchema = z.object({
  name: z.string().min(1, "Name is required").max(100, "Max 100 characters"),
  connectorType: z.string().min(1, "Connector type is required"),
  config: z
    .record(z.string(), z.unknown())
    .refine((v) => Object.keys(v).length > 0, "Config is required"),
});

export type CreateSourceInput = z.infer<typeof createSourceSchema>;
