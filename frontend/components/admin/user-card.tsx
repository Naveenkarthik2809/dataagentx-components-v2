"use client";

import { Icon } from "@/components/ui/icon";
import type { User } from "@/lib/mock/generators/admin";

interface UserCardProps { user: User; onOpen: () => void; onDelete: () => void; }

const statusColorMap: Record<string, string> = { active: "bg-tertiary text-on-primary", inactive: "bg-surface-container-high text-on-surface", suspended: "bg-error text-on-primary" };
const roleColorMap: Record<string, string> = { admin: "bg-error-container text-on-error-container", editor: "bg-primary text-on-primary", viewer: "bg-surface-container-high text-on-surface" };

export function UserCard({ user, onOpen, onDelete }: UserCardProps) {
  return (
    <article className="bg-surface-container-lowest border border-outline-variant shadow-sm p-4 flex flex-col gap-2">
      {/* Top row: icon + name + view button */}
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 bg-surface-container-low flex items-center justify-center shrink-0 border border-outline-variant/15">
          <Icon name="person" size={18} className="text-primary" filled />
        </div>
        <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface tracking-tight truncate flex-1 min-w-0">{user.name}</h3>
        <button type="button" onClick={onOpen} className="text-on-surface-variant hover:text-primary p-0.5 shrink-0 transition-colors" aria-label="View">
          <Icon name="open_in_new" size={14} />
        </button>
      </div>

      {/* Email */}
      <p className="font-body text-xs text-on-surface-variant truncate">{user.email}</p>

      {/* Badges + last login */}
      <div className="flex items-center justify-between gap-2 pt-2 border-t border-outline-variant/15 mt-auto">
        <div className="flex items-center gap-1.5">
          <span className={`px-2 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider ${roleColorMap[user.role] ?? ""}`}>{user.role}</span>
          <span className={`px-2 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider ${statusColorMap[user.status] ?? ""}`}>{user.status}</span>
        </div>
        <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant shrink-0">
          {new Date(user.lastLoginAt).toLocaleDateString()}
        </span>
      </div>
    </article>
  );
}
