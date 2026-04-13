"use client";

/**
 * URL state synchronization hook.
 *
 * Reads URL search params, validates against a Zod schema, falls back
 * to defaults for missing/invalid values. `setState` updates the URL
 * via `router.replace` (no history entry), debounced at 150ms.
 * Responds to `popstate` events for back/forward navigation.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { z } from "zod";

export function useUrlState<T extends z.ZodObject<z.ZodRawShape>>(
  schema: T,
): [z.infer<T>, (updates: Partial<z.infer<T>>) => void] {
  type State = z.infer<T>;

  const searchParams = useSearchParams();
  const router = useRouter();
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** Parse current URL params through the schema. */
  const parseParams = useCallback(
    (params: URLSearchParams): State => {
      const raw: Record<string, string> = {};
      params.forEach((value, key) => {
        raw[key] = value;
      });
      const result = schema.safeParse(raw);
      return result.success ? (result.data as State) : (schema.parse({}) as State);
    },
    [schema],
  );

  const [state, setStateInternal] = useState<State>(() => parseParams(searchParams));

  /** Sync state when searchParams change (e.g. from Next.js navigation). */
  useEffect(() => {
    setStateInternal(parseParams(searchParams));
  }, [searchParams, parseParams]);

  /** Listen for popstate (back/forward) to re-read URL. */
  useEffect(() => {
    const onPopState = () => {
      const params = new URLSearchParams(window.location.search);
      setStateInternal(parseParams(params));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [parseParams]);

  /** Merge updates into state and push to URL (debounced 150ms). */
  const setState = useCallback(
    (updates: Partial<State>) => {
      setStateInternal((prev) => {
        const next = { ...prev, ...updates } as State;

        // Debounce URL update
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => {
          const params = new URLSearchParams();
          const defaults = schema.parse({}) as Record<string, unknown>;

          for (const [key, value] of Object.entries(next as Record<string, unknown>)) {
            // Only write non-default values to keep URLs clean
            if (value !== undefined && value !== null && String(value) !== String(defaults[key])) {
              params.set(key, String(value));
            }
          }

          const qs = params.toString();
          router.replace(qs ? `?${qs}` : window.location.pathname, { scroll: false });
        }, 150);

        return next;
      });
    },
    [schema, router],
  );

  return useMemo(() => [state, setState], [state, setState]);
}
