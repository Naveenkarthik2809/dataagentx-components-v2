"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Icon } from "@/components/ui/icon";
import { useAuth } from "@/components/providers/auth-provider";
import { useWorkspaceSetupStore } from "@/stores/workspace-store";
import {
  useWorkspaceMembersStore,
  type WorkspaceMemberItem,
} from "@/stores/workspace-members-store";

// ── Role badge styling ──────────────────────────────────────────────────────

const ROLE_STYLES: Record<string, string> = {
  admin: "bg-primary/15 text-primary",
  editor: "bg-tertiary/15 text-tertiary",
  viewer: "bg-outline/15 text-on-surface-variant",
};

// ── Component ───────────────────────────────────────────────────────────────

export function MembersPage() {
  const { user } = useAuth();
  const { workspaces, activeWorkspaceId } = useWorkspaceSetupStore();
  const { members, loading, fetchMembers, addMember, removeMember } =
    useWorkspaceMembersStore();

  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"admin" | "editor" | "viewer">("admin");
  const [adding, setAdding] = useState(false);

  // Derive active workspace and ownership
  const activeWorkspace = activeWorkspaceId
    ? workspaces.find((ws) => ws.id === activeWorkspaceId)
    : null;

  // Determine ownership: check if current user's email matches the owner in the members list
  // (user.userId is Keycloak sub, workspace.ownerId is internal DB ID — they differ)
  const ownerMember = members.find((m) => m.userId === activeWorkspace?.ownerId);
  const isOwner = !!(user?.email && ownerMember && ownerMember.email === user.email);

  // Fetch members on mount
  useEffect(() => {
    void fetchMembers();
  }, [fetchMembers]);

  // ── Handlers ────────────────────────────────────────────────────────────

  const handleAdd = async () => {
    const trimmed = email.trim();
    if (!trimmed) return;

    setAdding(true);
    const success = await addMember({ email: trimmed, role });
    if (success) {
      toast.success("Member added successfully");
      setEmail("");
    }
    setAdding(false);
  };

  const handleRemove = async (member: WorkspaceMemberItem) => {
    const confirmed = window.confirm(
      `Remove ${member.name || member.email} from this workspace?`,
    );
    if (!confirmed) return;

    const success = await removeMember(member.id);
    if (success) {
      toast.success("Member removed successfully");
    }
  };

  // ── Render ──────────────────────────────────────────────────────────────

  return (
    <div className="p-[var(--content-padding)]">
      {/* Header */}
      <div className="mb-10">
        <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface tracking-tight leading-none mb-4">
          Workspace Members
        </h1>
        <p className="text-lg text-on-surface-variant font-body border-l-4 border-primary pl-4">
          {isOwner
            ? "Manage who has access to this workspace. Add members by email and assign roles."
            : "View the members of this workspace."}
        </p>
      </div>

      {/* Add member form (owner only) */}
      {isOwner && (
        <div className="mb-8 flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2 flex-1 min-w-[240px]">
            <Icon name="person_add" size={20} className="text-on-surface-variant shrink-0" />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleAdd();
              }}
              placeholder="Enter email address"
              className="flex-1 px-3 py-2 text-sm bg-surface-container border border-outline-variant rounded-lg text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:ring-2 focus:ring-primary/50"
            />
          </div>

          <select
            value={role}
            onChange={(e) => setRole(e.target.value as "admin" | "editor" | "viewer")}
            className="px-3 py-2 text-sm bg-surface-container border border-outline-variant rounded-lg text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/50"
          >
            <option value="admin">Admin</option>
            <option value="editor">Editor</option>
            <option value="viewer">Viewer</option>
          </select>

          <button
            onClick={() => void handleAdd()}
            disabled={adding || !email.trim()}
            className="px-4 py-2 text-sm font-medium bg-primary text-on-primary rounded-lg hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {adding ? "Adding…" : "Add"}
          </button>
        </div>
      )}

      {/* Members list */}
      {loading && members.length === 0 ? (
        <p className="text-sm text-on-surface-variant">Loading members…</p>
      ) : members.length === 0 ? (
        <p className="text-sm text-on-surface-variant">No members found.</p>
      ) : (
        <div className="space-y-2">
          {members.map((member) => {
            const isMemberOwner = member.userId === activeWorkspace?.ownerId;

            return (
              <div
                key={member.id}
                className="flex items-center gap-3 px-4 py-3 bg-surface-container rounded-lg border border-outline-variant"
              >
                <Icon name="person" size={20} className="text-on-surface-variant shrink-0" />

                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-on-surface truncate">
                    {member.name || member.email}
                  </p>
                  <p className="text-xs text-on-surface-variant truncate">
                    {member.email}
                  </p>
                </div>

                {/* Role badge */}
                <span
                  className={`px-2 py-0.5 text-xs font-medium rounded ${ROLE_STYLES[member.role] || ROLE_STYLES.viewer}`}
                >
                  {isMemberOwner ? "owner" : member.role}
                </span>

                {/* Remove button (owner only, not on self/owner) */}
                {isOwner && !isMemberOwner && (
                  <button
                    onClick={() => void handleRemove(member)}
                    className="p-1 text-on-surface-variant hover:text-error hover:bg-error/10 rounded transition-colors"
                    aria-label={`Remove ${member.name || member.email}`}
                  >
                    <Icon name="close" size={18} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
