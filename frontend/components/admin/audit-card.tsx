"use client";

import { Icon } from "@/components/ui/icon";
import type { AuditLog } from "@/lib/mock/generators/admin";

interface AuditCardProps { log: AuditLog; onOpen: () => void; onDelete: () => void; }

const actionColorMap: Record<string, string> = { create: "bg-[#34c759]/10 text-[#34c759]", delete: "bg-error/10 text-error", update: "bg-primary/10 text-primary", login: "bg-surface-container-low text-on-surface-variant", logout: "bg-surface-container-low text-on-surface-variant", export: "bg-primary/10 text-primary", execute: "bg-primary/10 text-primary" };

export function AuditCard({ log, onOpen, onDelete }: AuditCardProps) {
  return (
    <article className="bg-surface-container-lowest border border-transparent rounded-lg shadow-card hover:shadow-lg transition-all p-4 flex flex-col">
      <div className="flex items-center gap-2 mb-1">
        <div className="w-9 h-9 bg-surface-container-low flex items-center justify-center shrink-0 rounded-lg border border-transparent">
          <Icon name="history" size={20} className="text-primary" filled />
        </div>
        <span className={`text-xs font-medium rounded-full px-3 py-1 shrink-0 ${actionColorMap[log.action] ?? "bg-surface-container-low text-on-surface-variant"}`}>{log.action}</span>
        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">{log.resource}</span>
        <button type="button" onClick={onOpen} className="text-on-surface-variant hover:text-primary p-0.5 shrink-0 transition-colors ml-auto" aria-label="View"><Icon name="open_in_new" size={14} /></button>
      </div>
      <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface tracking-tight truncate mb-1">{log.details}</h3>
      <p className="font-body text-xs text-on-surface-variant mb-3 flex-1">{log.userName} · {log.ipAddress}</p>
      <div className="flex items-center justify-between border-t border-outline-variant/15 pt-3 mt-auto">
        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">{new Date(log.timestamp).toLocaleString()}</span>
      </div>
    </article>
  );
}
