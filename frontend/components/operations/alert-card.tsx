"use client";

import { Icon } from "@/components/ui/icon";
import type { Alert } from "@/lib/mock/generators/operations";

interface AlertCardProps { alert: Alert; onOpen: () => void; onDelete: () => void; }

const severityColorMap: Record<string, string> = { critical: "bg-error text-on-primary", warning: "bg-primary text-on-primary", info: "bg-surface-container-high text-on-surface" };
const statusColorMap: Record<string, string> = { open: "bg-error text-on-primary", acknowledged: "bg-primary text-on-primary", resolved: "bg-tertiary text-on-primary" };

export function AlertCard({ alert, onOpen, onDelete }: AlertCardProps) {
  return (
    <article className="bg-surface-container-lowest border border-outline-variant/30 p-8 flex flex-col shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform relative overflow-hidden group">
      <div className="absolute top-0 right-0 w-24 h-24 bg-surface-container-low -mr-4 -mt-4 rotate-12 transition-transform group-hover:rotate-45" />
      <div className="w-14 h-14 bg-surface-container-low flex items-center justify-center mb-6 border border-outline-variant/15 relative z-10">
        <Icon name="notifications_active" size={28} className="text-primary" filled />
      </div>
      <div className="flex items-center gap-2 mb-3 relative z-10 flex-wrap">
        <span className={`px-2 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider shrink-0 ${severityColorMap[alert.severity] ?? ""}`}>{alert.severity}</span>
        <span className={`px-2 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider shrink-0 ${statusColorMap[alert.status] ?? ""}`}>{alert.status}</span>
      </div>
      <h3 className="font-headline text-[length:var(--text-headline-md)] text-on-surface tracking-tight break-words mb-3 relative z-10">{alert.title}</h3>
      <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mb-8 flex-1 relative z-10">{alert.source}</p>
      <div className="flex items-center justify-between border-t border-outline-variant/15 pt-6 mt-auto relative z-10">
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">{new Date(alert.createdAt).toLocaleDateString()}</span>
        <div className="flex items-center gap-2">
          <button type="button" onClick={(e) => { e.stopPropagation(); onDelete(); }} className="text-on-surface-variant hover:text-error p-1 transition-colors" aria-label="Delete"><Icon name="delete_outline" size={18} /></button>
          <button type="button" onClick={onOpen} className="border border-outline-variant text-on-surface font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest px-4 py-2 hover:bg-primary hover:text-on-primary hover:border-primary transition-colors">Open</button>
        </div>
      </div>
    </article>
  );
}
