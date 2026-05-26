"use client";

import { Icon } from "@/components/ui/icon";
import type { HealthStatus } from "@/lib/mock/generators/operations";

interface HealthCardProps { item: HealthStatus; onOpen: () => void; onDelete: () => void; }

const statusColorMap: Record<string, string> = { healthy: "bg-[#34c759]/10 text-[#34c759]", degraded: "bg-primary/10 text-primary", down: "bg-error/10 text-error" };
const statusIconMap: Record<string, string> = { healthy: "check_circle", degraded: "warning", down: "error" };

export function HealthCard({ item, onOpen, onDelete }: HealthCardProps) {
  return (
    <article className="bg-surface-container-lowest border border-transparent rounded-lg shadow-card hover:shadow-lg transition-all p-4 flex flex-col">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-9 h-9 bg-surface-container-low flex items-center justify-center shrink-0 rounded-lg border border-transparent">
          <Icon name={statusIconMap[item.status] ?? "dns"} size={20} className="text-primary" filled />
        </div>
        <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface tracking-tight truncate flex-1 min-w-0">{item.service}</h3>
        <span className={`text-xs font-medium rounded-full px-3 py-1 shrink-0 ${statusColorMap[item.status] ?? ""}`}>{item.status}</span>
        <button type="button" onClick={onOpen} className="text-on-surface-variant hover:text-primary p-0.5 shrink-0 transition-colors" aria-label="View"><Icon name="open_in_new" size={14} /></button>
      </div>
      <div className="flex items-center justify-between border-t border-outline-variant/15 pt-3 mt-auto">
        <span className="text-xs font-medium text-on-surface-variant">Uptime: {item.uptime}% · {item.responseTimeMs}ms</span>
      </div>
    </article>
  );
}
