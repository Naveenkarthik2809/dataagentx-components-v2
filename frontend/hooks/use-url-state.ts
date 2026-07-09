"use client";

/**
 * URL state synchronization hook.
 *
 * Reads URL search params, validates against a Zod schema, falls back
 * to defaults for missing/invalid values. `setState` updates the URL
 * via `router.replace` (no history entry), debounced at 150ms.
 * Responds to `popstate` events for back/forward navigation.
 *
 * Uses window.location.search instead of useSearchParams() to avoid
 * requiring a Suspense boundary on every page that uses this hook.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";

/**
 * For the update function we accept either the exact inferred value OR a plain
 * string for every key.  This keeps call-sites simple – components like
 * `<SelectFilter>` hand back `string`, and the Zod schema will coerce /
 * validate on the next parse cycle.
 */
type Relaxed<S> = {
  [K in keyof S]?: S[K] | (S[K] extends string ? string : never);
};

export function useUrlState<T extends z.ZodObject<z.ZodRawShape>>(
  schema: T,
): [z.infer<T>, (updates: Relaxed<z.infer<T>>) => void] {
  type State = z.infer<T>;

  const router = useRouter();
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** Parse URL params through the schema. */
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

  const [state, setStateInternal] = useState<State>(() => {
    if (typeof window === "undefined") return schema.parse({}) as State;
    return parseParams(new URLSearchParams(window.location.search));
  });

  /** Sync on mount and on popstate (back/forward). */
  useEffect(() => {
    // Sync on mount in case SSR defaults differ from URL
    setStateInternal(parseParams(new URLSearchParams(window.location.search)));

    const onPopState = () => {
      const params = new URLSearchParams(window.location.search);
      setStateInternal(parseParams(params));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [parseParams]);

  /** Merge updates into state and push to URL (debounced 150ms). */
  const setState = useCallback(
    (updates: Relaxed<State>) => {
      setStateInternal((prev) => {
        const next = { ...prev, ...updates } as State;

        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => {
          const params = new URLSearchParams();
          const defaults = schema.parse({}) as Record<string, unknown>;

          for (const [key, value] of Object.entries(next as Record<string, unknown>)) {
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
