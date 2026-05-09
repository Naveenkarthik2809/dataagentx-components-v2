"use client";

import { Icon } from "@/components/ui/icon";
import type { Alert } from "@/lib/mock/generators/operations";

interface AlertCardProps { alert: Alert; onOpen: () => void; onDelete: () => void; }

const severityColorMap: Record<string, string> = { critical: "bg-error text-on-primary", warning: "bg-primary text-on-primary", info: "bg-surface-container-high text-on-surface" };
const statusColorMap: Record<string, string> = { open: "bg-error text-on-primary", acknowledged: "bg-primary text-on-primary", resolved: "bg-tertiary text-on-primary" };

export function AlertCard({ alert, onOpen, onDelete }: AlertCardProps) {
  return (
    <article className="bg-surface-container-lowest border border-outline-variant shadow-sm p-4 flex flex-col">
      <div className="flex items-center gap-2 mb-1">
        <div className="w-9 h-9 bg-surface-container-low flex items-center justify-center shrink-0 border border-outline-variant/15">
          <Icon name="notifications_active" size={20} className="text-primary" filled />
        </div>
        <span className={`px-2 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider shrink-0 ${severityColorMap[alert.severity] ?? ""}`}>{alert.severity}</span>
        <span className={`px-2 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider shrink-0 ${statusColorMap[alert.status] ?? ""}`}>{alert.status}</span>
        <button type="button" onClick={onOpen} className="text-on-surface-variant hover:text-primary p-0.5 shrink-0 transition-colors ml-auto" aria-label="View"><Icon name="open_in_new" size={14} /></button>
      </div>
      <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface tracking-tight truncate mb-1">{alert.title}</h3>
      <div className="flex items-center justify-between border-t border-outline-variant/15 pt-3 mt-auto">
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant truncate">{alert.source}</span>
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant shrink-0">{new Date(alert.createdAt).toLocaleDateString()}</span>
      </div>
    </article>
  );
}
