/**
 * SSR-safe localStorage / sessionStorage utility.
 *
 * - `getStorageItem`: no-op on server, Zod validation on read.
 * - `setStorageItem`: no-op on server, silent fail on quota exceeded.
 */

import { z } from "zod";

export function getStorageItem<T>(
  key: string,
  schema: z.ZodType<T>,
  defaultValue: T,
  storage: "local" | "session" = "local",
): T {
  if (typeof window === "undefined") return defaultValue;
  try {
    const raw = (storage === "local" ? localStorage : sessionStorage).getItem(key);
    if (raw === null) return defaultValue;
    const parsed = JSON.parse(raw);
    const result = schema.safeParse(parsed);
    return result.success ? result.data : defaultValue;
  } catch {
    return defaultValue;
  }
}

export function setStorageItem(
  key: string,
  value: unknown,
  storage: "local" | "session" = "local",
): void {
  if (typeof window === "undefined") return;
  try {
    const target = storage === "local" ? localStorage : sessionStorage;
    target.setItem(key, JSON.stringify(value));
  } catch {
    // Silently fail (quota exceeded, etc.)
  }
}
