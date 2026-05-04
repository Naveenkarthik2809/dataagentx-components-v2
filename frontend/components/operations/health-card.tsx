"use client";

import { Icon } from "@/components/ui/icon";
import type { HealthStatus } from "@/lib/mock/generators/operations";

interface HealthCardProps { item: HealthStatus; onOpen: () => void; onDelete: () => void; }

const statusColorMap: Record<string, string> = { healthy: "bg-tertiary text-on-primary", degraded: "bg-primary text-on-primary", down: "bg-error text-on-primary" };
const statusIconMap: Record<string, string> = { healthy: "check_circle", degraded: "warning", down: "error" };

export function HealthCard({ item, onOpen, onDelete }: HealthCardProps) {
  return (
    <article className="bg-surface-container-lowest border border-outline-variant shadow-sm p-4 flex flex-col">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-9 h-9 bg-surface-container-low flex items-center justify-center shrink-0 border border-outline-variant/15">
          <Icon name={statusIconMap[item.status] ?? "dns"} size={20} className="text-primary" filled />
        </div>
        <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface tracking-tight truncate flex-1 min-w-0">{item.service}</h3>
        <span className={`px-2 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider shrink-0 ${statusColorMap[item.status] ?? ""}`}>{item.status}</span>
        <button type="button" onClick={onOpen} className="text-on-surface-variant hover:text-primary p-0.5 shrink-0 transition-colors" aria-label="View"><Icon name="open_in_new" size={14} /></button>
      </div>
      <div className="flex flex-col gap-1 mb-3 flex-1">
        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">Uptime: {item.uptime}%</span>
        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">Response: {item.responseTimeMs}ms</span>
      </div>
      <div className="flex items-center justify-between border-t border-outline-variant/15 pt-3 mt-auto">
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Service</span>
      </div>
    </article>
  );
}
