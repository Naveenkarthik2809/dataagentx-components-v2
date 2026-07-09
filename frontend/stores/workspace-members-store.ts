/**
 * Workspace Members Store — Manages workspace member state with backend API integration.
 *
 * Provides CRUD operations for workspace members via the /workspace-members endpoint.
 */

import { create } from "zustand";
import { toast } from "sonner";
import { apiClient } from "@/lib/api/client";

// ── Types ───────────────────────────────────────────────────────────────────

export interface WorkspaceMemberItem {
  id: string;
  userId: string;
  email: string;
  name: string;
  role: "admin" | "editor" | "viewer";
  createdAt: string;
}

export interface AddMemberPayload {
  email: string;
  role?: "admin" | "editor" | "viewer";
}

interface WorkspaceMembersState {
  members: WorkspaceMemberItem[];
  loading: boolean;
  error: string | null;
}

interface WorkspaceMembersActions {
  fetchMembers: () => Promise<void>;
  addMember: (payload: AddMemberPayload) => Promise<boolean>;
  removeMember: (memberId: string) => Promise<boolean>;
  reset: () => void;
}

// ── Helpers ─────────────────────────────────────────────────────────────────

/** Map a backend member response to the frontend WorkspaceMemberItem shape */
function mapApiMember(raw: Record<string, unknown>): WorkspaceMemberItem {
  return {
    id: String(raw.id ?? ""),
    userId: String(raw.user_id ?? raw.userId ?? ""),
    email: String(raw.email ?? ""),
    name: String(raw.name ?? ""),
    role: (raw.role as WorkspaceMemberItem["role"]) ?? "editor",
    createdAt: String(raw.created_at ?? raw.createdAt ?? ""),
  };
}

// ── Store ───────────────────────────────────────────────────────────────────

export const useWorkspaceMembersStore = create<WorkspaceMembersState & WorkspaceMembersActions>()(
  (set) => ({
    members: [],
    loading: false,
    error: null,

    fetchMembers: async () => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.get<Record<string, unknown>[]>("/workspace-members");
        if (res.success && Array.isArray(res.data)) {
          const members = res.data.map(mapApiMember);
          set({ members, loading: false });
        } else {
          set({ error: res.message ?? "Failed to fetch members", loading: false });
          toast.error(res.message ?? "Failed to fetch members");
        }
      } catch (e) {
        const msg = (e as Error).message;
        set({ error: msg, loading: false });
        toast.error(msg);
      }
    },

    addMember: async (payload: AddMemberPayload) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.post<Record<string, unknown>>("/workspace-members", payload);
        if (res.success && res.data) {
          const newMember = mapApiMember(res.data);
          set((s) => ({
            members: [...s.members, newMember],
            loading: false,
          }));
          return true;
        } else {
          set({ error: res.message ?? "Failed to add member", loading: false });
          toast.error(res.message ?? "Failed to add member");
          return false;
        }
      } catch (e) {
        const msg = (e as Error).message;
        set({ error: msg, loading: false });
        toast.error(msg);
        return false;
      }
    },

    removeMember: async (memberId: string) => {
      set({ loading: true, error: null });
      try {
        const res = await apiClient.delete(`/workspace-members/${memberId}`);
        if (res.success) {
          set((s) => ({
            members: s.members.filter((m) => m.id !== memberId),
            loading: false,
          }));
          return true;
        } else {
          set({ error: res.message ?? "Failed to remove member", loading: false });
          toast.error(res.message ?? "Failed to remove member");
          return false;
        }
      } catch (e) {
        const msg = (e as Error).message;
        set({ error: msg, loading: false });
        toast.error(msg);
        return false;
      }
    },

    reset: () => set({ members: [], loading: false, error: null }),
  }),
);
