/**
 * Global auth / workspace Zustand store.
 *
 * Manages workspace context and auth-related UI state that lives
 * outside the React context tree (e.g. last workspace, sidebar prefs).
 */

import { create } from "zustand";

interface AuthStoreState {
  workspaceId: string | null;
  workspaceName: string | null;
  loading: boolean;
  error: string | null;
}

interface AuthStoreActions {
  setWorkspace: (id: string, name: string) => void;
  clearWorkspace: () => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  reset: () => void;
}

type AuthStore = AuthStoreState & AuthStoreActions;

const initialState: AuthStoreState = {
  workspaceId: null,
  workspaceName: null,
  loading: false,
  error: null,
};

export const useAuthStore = create<AuthStore>((set) => ({
  ...initialState,

  setWorkspace: (id, name) => set({ workspaceId: id, workspaceName: name }),

  clearWorkspace: () => set({ workspaceId: null, workspaceName: null }),

  setLoading: (loading) => set({ loading }),

  setError: (error) => set({ error }),

  reset: () => set(initialState),
}));
