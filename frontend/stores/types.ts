/**
 * Base Zustand store interfaces.
 *
 * Every per-section store extends BaseStoreState<T> & BaseStoreActions<T>
 * to ensure a consistent API across the app.
 */

import type { PaginationMeta } from "@/lib/api/types";

export interface BaseStoreState<T> {
  data: T[];
  loading: boolean;
  error: string | null;
  selectedItem: T | null;
  meta: PaginationMeta | null;
}

export interface BaseStoreActions<T> {
  fetch: (params?: Record<string, unknown>) => Promise<void>;
  create: (item: Partial<T>) => Promise<void>;
  update: (id: string, item: Partial<T>) => Promise<void>;
  remove: (id: string) => Promise<void>;
  setSelected: (item: T | null) => void;
  reset: () => void;
}
