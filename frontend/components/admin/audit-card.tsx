"use client";

import { Icon } from "@/components/ui/icon";
import type { AuditLog } from "@/lib/mock/generators/admin";

interface AuditCardProps { log: AuditLog; onOpen: () => void; onDelete: () => void; }

const actionColorMap: Record<string, string> = { create: "bg-tertiary text-on-primary", delete: "bg-error text-on-primary", update: "bg-primary text-on-primary", login: "bg-surface-container-high text-on-surface", logout: "bg-surface-container-high text-on-surface", export: "bg-secondary text-on-primary", execute: "bg-primary text-on-primary" };

export function AuditCard({ log, onOpen, onDelete }: AuditCardProps) {
  return (
    <article className="bg-surface-container-lowest border border-outline-variant p-4 flex flex-col relative">
      <button type="button" onClick={onOpen} className="absolute top-3 right-3 text-on-surface-variant hover:text-primary p-1 transition-colors" aria-label="View"><Icon name="open_in_new" size={16} /></button>
      <div className="w-9 h-9 bg-surface-container-low flex items-center justify-center mb-3 border border-outline-variant/15">
        <Icon name="history" size={20} className="text-primary" filled />
      </div>
      <div className="flex items-center gap-2 mb-1">
        <span className={`px-2 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider shrink-0 ${actionColorMap[log.action] ?? "bg-surface-container-high text-on-surface"}`}>{log.action}</span>
        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">{log.resource}</span>
      </div>
      <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface tracking-tight break-words mb-1">{log.details}</h3>
      <p className="font-body text-xs text-on-surface-variant mb-3 flex-1">{log.userName} · {log.ipAddress}</p>
      <div className="flex items-center justify-between border-t border-outline-variant/15 pt-3 mt-auto">
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">{new Date(log.timestamp).toLocaleString()}</span>
      </div>
    </article>
  );
}
