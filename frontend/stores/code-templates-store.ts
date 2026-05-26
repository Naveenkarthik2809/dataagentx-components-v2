/**
 * Code Templates Store — Manages code templates fetched once after login.
 *
 * Fetch lifecycle:
 *   1. auth-provider calls `useCodeTemplatesStore.getState().fetch()` after login.
 *   2. `initialized` is set to true on first successful fetch.
 *   3. Template engine reads from `templatesByLanguage` — no repeated fetches needed.
 *   4. `reset()` clears state on logout.
 *
 * Requirements: 4.1, 4.2
 */

import { create } from "zustand";
import { apiClient } from "@/lib/api/client";

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface CodeTemplateEntry {
  id: string;
  template_key: string;
  language: string;
  template: string;
  category: string;
  description: string;
}

interface CodeTemplatesState {
  /** Templates grouped by language, then keyed by template_key → template string */
  templatesByLanguage: Record<string, Record<string, string>>;
  /** True after first successful fetch */
  initialized: boolean;
  /** Loading state for async fetch */
  loading: boolean;
  /** Error message from last failed fetch */
  error: string | null;
}

interface CodeTemplatesActions {
  /** Fetch all templates from backend (no-op if already initialized) */
  fetch: () => Promise<void>;
  /** Retrieve a single template by key and language */
  getTemplate: (key: string, language: string) => string | undefined;
  /** Clear cached templates (called on logout) */
  reset: () => void;
}

// ── Initial State ───────────────────────────────────────────────────────────

const initialState: CodeTemplatesState = {
  templatesByLanguage: {},
  initialized: false,
  loading: false,
  error: null,
};

// ── Store ───────────────────────────────────────────────────────────────────

export const useCodeTemplatesStore = create<CodeTemplatesState & CodeTemplatesActions>(
  (set, get) => ({
    ...initialState,

    fetch: async () => {
      // Skip if already loaded — data lives in Zustand for the session
      if (get().initialized) return;

      set({ loading: true, error: null });
      try {
        const res = await apiClient.get<Record<string, CodeTemplateEntry[]>>(
          "/code-templates"
        );

        // Transform grouped array response into lookup map:
        // { lang: { template_key: template_string } }
        const byLanguage: Record<string, Record<string, string>> = {};
        for (const [lang, templates] of Object.entries(res.data ?? {})) {
          byLanguage[lang] = {};
          for (const t of templates) {
            byLanguage[lang][t.template_key] = t.template;
          }
        }

        set({ templatesByLanguage: byLanguage, initialized: true, loading: false });
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    getTemplate: (key, language) => {
      return get().templatesByLanguage[language]?.[key];
    },

    reset: () => set({ ...initialState }),
  })
);
