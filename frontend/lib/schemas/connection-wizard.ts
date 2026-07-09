import { z } from "zod";

import type { AuthField } from "@/lib/mock/generators/connection-wizard";

/**
 * Dynamically constructs a zod schema from an array of AuthField definitions.
 * Handles field types: text, password, select, toggle.
 * Enforces required fields and applies validation constraints (minLength, maxLength, pattern).
 */
export function buildZodSchema(
  fields: AuthField[]
): z.ZodObject<Record<string, z.ZodTypeAny>> {
  const shape: Record<string, z.ZodTypeAny> = {};

  for (const field of fields) {
    let schema: z.ZodTypeAny;

    switch (field.type) {
      case "toggle":
        schema = z.boolean();
        break;
      case "select":
        schema = z.string();
        break;
      default:
        // "text" and "password" are both string-based
        schema = z.string();
        if (field.validation?.minLength) {
          schema = (schema as z.ZodString).min(field.validation.minLength);
        }
        if (field.validation?.maxLength) {
          schema = (schema as z.ZodString).max(field.validation.maxLength);
        }
        if (field.validation?.pattern) {
          schema = (schema as z.ZodString).regex(
            new RegExp(field.validation.pattern)
          );
        }
    }

    if (field.required) {
      if (field.type !== "toggle") {
        schema = (schema as z.ZodString).min(1, `${field.label} is required`);
      }
    } else {
      schema = schema.optional();
    }

    shape[field.name] = schema;
  }

  return z.object(shape);
}

/**
 * Builds default values from an array of AuthField definitions.
 * Useful for initializing react-hook-form with correct defaults.
 */
export function buildDefaultValues(
  fields: AuthField[]
): Record<string, string | boolean | undefined> {
  const defaults: Record<string, string | boolean | undefined> = {};

  for (const field of fields) {
    if (field.defaultValue !== undefined) {
      defaults[field.name] = field.defaultValue;
    } else {
      switch (field.type) {
        case "toggle":
          defaults[field.name] = false;
          break;
        default:
          defaults[field.name] = "";
      }
    }
  }

  return defaults;
}
