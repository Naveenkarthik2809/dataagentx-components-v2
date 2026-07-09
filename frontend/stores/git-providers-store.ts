/**
 * Git Providers Store — fetches and persists git provider form definitions.
 *
 * Called once at login (via AuthProvider post-login initialization).
 * The frontend uses this to dynamically render GitHub/GitLab config forms.
 *
 * API: GET /api/v1/git-sync/providers
 */

import { create } from "zustand";
import { apiClient } from "@/lib/api/client";

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface ProviderField {
  name: string;
  label: string;
  type: "text" | "password";
  required: boolean;
  placeholder?: string;
  help?: string;
}

export interface ProviderAuthMethod {
  id: string;
  name: string;
  description: string;
  fields: ProviderField[];
}

export interface GitProviderDefinition {
  provider: string;
  display_name: string;
  description: string;
  icon: string;
  auth_methods: ProviderAuthMethod[];
}

export interface GitProvidersState {
  providers: GitProviderDefinition[];
  loading: boolean;
  error: string | null;
  initialized: boolean;
}

export interface GitProvidersActions {
  fetchProviders: () => Promise<void>;
  getProvider: (provider: string) => GitProviderDefinition | undefined;
  reset: () => void;
}

// ── Initial State ───────────────────────────────────────────────────────────

const initialState: GitProvidersState = {
  providers: [],
  loading: false,
  error: null,
  initialized: false,
};

// ── Store ───────────────────────────────────────────────────────────────────

export const useGitProvidersStore = create<GitProvidersState & GitProvidersActions>(
  (set, get) => ({
    ...initialState,

    fetchProviders: async () => {
      // Skip if already initialized
      if (get().initialized) return;

      set({ loading: true, error: null });
      try {
        const res = await apiClient.get<GitProviderDefinition[]>("/git-sync/providers");
        set({
          providers: res.data ?? [],
          loading: false,
          initialized: true,
        });
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    getProvider: (provider: string) => {
      return get().providers.find((p) => p.provider === provider);
    },

    reset: () => set({ ...initialState }),
  })
);
