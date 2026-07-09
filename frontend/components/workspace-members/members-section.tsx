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

/**
 * Members section — renders as a card matching IntegrationsSection style.
 * Displays workspace members with add/remove actions for owners.
 */
export function MembersSection() {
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
    <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-lg shadow-card">
      {/* Section header */}
      <div className="flex items-center gap-3 px-5 py-4 border-b border-outline-variant">
        <div className="w-8 h-8 bg-primary/10 flex items-center justify-center shrink-0">
          <Icon name="group" size={18} className="text-primary" filled />
        </div>
        <span className="flex-1 font-headline text-[length:var(--text-title-md)] font-bold text-on-surface">
          Members
        </span>
        <span className="inline-flex items-center justify-center min-w-[28px] h-7 px-2 bg-surface-container-high font-label text-[length:var(--text-label-sm)] font-bold text-on-surface-variant">
          {members.length}
        </span>
      </div>

      <div className="p-5">
        {/* Add member form (owner only) */}
        {isOwner && (
          <div className="mb-4 flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-2 flex-1 min-w-[200px]">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void handleAdd();
                }}
                placeholder="Add member by email"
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
          <div className="flex items-center gap-2 text-on-surface-variant py-4">
            <Icon name="hourglass_empty" size={18} className="animate-spin" />
            <span className="font-body text-[length:var(--text-body-sm)]">Loading…</span>
          </div>
        ) : members.length === 0 ? (
          <div className="flex items-center justify-center gap-2 px-5 py-8 text-on-surface-variant/60">
            <Icon name="group_off" size={20} />
            <span className="font-body text-[length:var(--text-body-sm)]">No members yet</span>
          </div>
        ) : (
          <div className="space-y-2">
            {members.map((member) => {
              const isMemberOwner = member.userId === activeWorkspace?.ownerId;

              return (
                <div
                  key={member.id}
                  className="flex items-center gap-3 px-4 py-3 bg-surface-container rounded-lg border border-outline-variant/50"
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
    </div>
  );
}
