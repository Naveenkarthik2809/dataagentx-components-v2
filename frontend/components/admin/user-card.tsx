"use client";

import { Icon } from "@/components/ui/icon";
import type { User } from "@/lib/mock/generators/admin";

interface UserCardProps { user: User; onOpen: () => void; onDelete: () => void; }

const statusColorMap: Record<string, string> = { active: "bg-tertiary text-on-primary", inactive: "bg-surface-container-high text-on-surface", suspended: "bg-error text-on-primary" };
const roleColorMap: Record<string, string> = { admin: "bg-error-container text-on-error-container", editor: "bg-primary text-on-primary", viewer: "bg-surface-container-high text-on-surface" };

export function UserCard({ user, onOpen, onDelete }: UserCardProps) {
  return (
    <article className="bg-surface-container-lowest border border-outline-variant/30 p-8 flex flex-col shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform relative overflow-hidden group">
      <div className="absolute top-0 right-0 w-24 h-24 bg-surface-container-low -mr-4 -mt-4 rotate-12 transition-transform group-hover:rotate-45" />
      <div className="w-14 h-14 bg-surface-container-low flex items-center justify-center mb-6 border border-outline-variant/15 relative z-10">
        <Icon name="person" size={28} className="text-primary" filled />
      </div>
      <h3 className="font-headline text-[length:var(--text-headline-md)] text-on-surface tracking-tight break-words mb-2 relative z-10">{user.name}</h3>
      <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mb-4 relative z-10">{user.email}</p>
      <div className="flex items-center gap-2 mb-8 relative z-10">
        <span className={`px-2 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider ${roleColorMap[user.role] ?? ""}`}>{user.role}</span>
        <span className={`px-2 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider ${statusColorMap[user.status] ?? ""}`}>{user.status}</span>
      </div>
      <div className="flex items-center justify-between border-t border-outline-variant/15 pt-6 mt-auto relative z-10">
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Last login: {new Date(user.lastLoginAt).toLocaleDateString()}</span>
        <div className="flex items-center gap-2">
          <button type="button" onClick={(e) => { e.stopPropagation(); onDelete(); }} className="text-on-surface-variant hover:text-error p-1 transition-colors" aria-label="Delete"><Icon name="delete_outline" size={18} /></button>
          <button type="button" onClick={onOpen} className="border border-outline-variant text-on-surface font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest px-4 py-2 hover:bg-primary hover:text-on-primary hover:border-primary transition-colors">Open</button>
        </div>
      </div>
    </article>
  );
}
