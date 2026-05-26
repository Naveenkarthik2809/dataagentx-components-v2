/**
 * Cloud Credentials Store — Manages cloud credential CRUD operations
 * scoped to a pipeline project.
 *
 * The store intentionally excludes `aws_secret_access_key` and
 * `encrypted_aws_secret_access_key` from the CloudCredential interface
 * to ensure secrets never exist in frontend state.
 *
 * Validates: Requirements 9.1, 9.2, 9.3, 9.4, 9.5
 */

import { create } from "zustand";
import { apiClient } from "@/lib/api/client";

// ── Interfaces ──────────────────────────────────────────────────────────────

/** Credential metadata returned by the API — never includes secret key fields. */
export interface CloudCredential {
  id: string;
  pipeline_project_id: string;
  provider: string;
  credential_name: string;
  aws_access_key_id: string;
  region: string | null;
  created_at: string;
  updated_at: string;
}

/** Payload for creating a new credential (secret sent once, never stored locally). */
export interface CloudCredentialCreate {
  credential_name: string;
  provider: string;
  aws_access_key_id: string;
  aws_secret_access_key: string;
  region?: string;
}

/** Payload for updating an existing credential. */
export interface CloudCredentialUpdate {
  credential_name?: string;
  aws_access_key_id?: string;
  aws_secret_access_key?: string;
  region?: string;
}

interface CloudCredentialsState {
  credentials: CloudCredential[];
  loading: boolean;
  error: string | null;
}

interface CloudCredentialsActions {
  fetchCredentials: (projectId: string) => Promise<void>;
  createCredential: (
    projectId: string,
    data: CloudCredentialCreate
  ) => Promise<CloudCredential | null>;
  updateCredential: (
    projectId: string,
    id: string,
    data: CloudCredentialUpdate
  ) => Promise<void>;
  deleteCredential: (projectId: string, id: string) => Promise<boolean>;
  getById: (id: string) => CloudCredential | undefined;
  reset: () => void;
}

// ── Initial State ───────────────────────────────────────────────────────────

const initialState: CloudCredentialsState = {
  credentials: [],
  loading: false,
  error: null,
};

// ── Store ───────────────────────────────────────────────────────────────────

export const useCloudCredentialsStore = create<
  CloudCredentialsState & CloudCredentialsActions
>((set, get) => ({
  ...initialState,

  fetchCredentials: async (projectId) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.get<CloudCredential[]>(
        `/pipeline-projects/${projectId}/credentials`
      );
      set({
        credentials: res.data ?? [],
        loading: false,
        error: res.success ? null : res.message,
      });
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  createCredential: async (projectId, data) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.post<CloudCredential>(
        `/pipeline-projects/${projectId}/credentials`,
        data
      );
      if (res.success && res.data) {
        set((s) => ({
          credentials: [...s.credentials, res.data],
          loading: false,
        }));
        return res.data;
      }
      set({ error: res.message, loading: false });
      return null;
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
      return null;
    }
  },

  updateCredential: async (projectId, id, data) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.put<CloudCredential>(
        `/pipeline-projects/${projectId}/credentials/${id}`,
        data
      );
      if (res.success && res.data) {
        set((s) => ({
          credentials: s.credentials.map((c) =>
            c.id === id ? { ...c, ...res.data } : c
          ),
          loading: false,
        }));
      } else {
        set({ error: res.message, loading: false });
      }
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  deleteCredential: async (projectId, id) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.delete(
        `/pipeline-projects/${projectId}/credentials/${id}`
      );
      if (res.success) {
        set((s) => ({
          credentials: s.credentials.filter((c) => c.id !== id),
          loading: false,
        }));
        return true;
      }
      set({ error: res.message, loading: false });
      return false;
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
      return false;
    }
  },

  getById: (id) => get().credentials.find((c) => c.id === id),

  reset: () => set({ ...initialState }),
}));
