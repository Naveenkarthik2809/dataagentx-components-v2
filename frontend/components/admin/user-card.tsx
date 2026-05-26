"use client";

import { Icon } from "@/components/ui/icon";
import type { User } from "@/lib/mock/generators/admin";

interface UserCardProps { user: User; onOpen: () => void; onDelete: () => void; }

const statusColorMap: Record<string, string> = { active: "bg-[#34c759]/10 text-[#34c759]", inactive: "bg-surface-container-low text-on-surface-variant", suspended: "bg-error/10 text-error" };
const roleColorMap: Record<string, string> = { admin: "bg-error/10 text-error", editor: "bg-primary/10 text-primary", viewer: "bg-surface-container-low text-on-surface-variant" };

export function UserCard({ user, onOpen, onDelete }: UserCardProps) {
  return (
    <article className="bg-surface-container-lowest border border-transparent rounded-lg shadow-card hover:shadow-lg transition-all p-4 flex flex-col gap-2">
      {/* Top row: icon + name + view button */}
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 bg-surface-container-low flex items-center justify-center shrink-0 border border-transparent">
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
          <span className={`text-xs font-medium rounded-full px-3 py-1 ${roleColorMap[user.role] ?? ""}`}>{user.role}</span>
          <span className={`text-xs font-medium rounded-full px-3 py-1 ${statusColorMap[user.status] ?? ""}`}>{user.status}</span>
        </div>
        <span className="text-xs font-medium text-on-surface-variant shrink-0">
          {new Date(user.lastLoginAt).toLocaleDateString()}
        </span>
      </div>
    </article>
  );
}
