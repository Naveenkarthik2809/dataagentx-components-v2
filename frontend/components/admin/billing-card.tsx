"use client";

import { Icon } from "@/components/ui/icon";
import type { BillingRecord } from "@/lib/mock/generators/admin";

interface BillingCardProps { record: BillingRecord; onOpen: () => void; onDelete: () => void; }

const statusColorMap: Record<string, string> = { paid: "bg-tertiary text-on-primary", pending: "bg-surface-container-high text-on-surface", overdue: "bg-error text-on-primary" };

export function BillingCard({ record, onOpen, onDelete }: BillingCardProps) {
  return (
    <article className="bg-surface-container-lowest border border-outline-variant shadow-sm p-4 flex flex-col">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-9 h-9 bg-surface-container-low flex items-center justify-center shrink-0 border border-outline-variant/15">
          <Icon name="receipt" size={20} className="text-primary" filled />
        </div>
        <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface tracking-tight truncate flex-1 min-w-0">{record.period}</h3>
        <button type="button" onClick={onOpen} className="text-on-surface-variant hover:text-primary p-0.5 shrink-0 transition-colors" aria-label="View"><Icon name="open_in_new" size={14} /></button>
      </div>
      <div className="flex items-center gap-2 mb-3 flex-1">
        <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">{record.currency} {record.amount.toLocaleString()}</span>
        <span className={`px-2 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider shrink-0 ${statusColorMap[record.status] ?? ""}`}>{record.status}</span>
      </div>
      <div className="flex items-center justify-between border-t border-outline-variant/15 pt-3 mt-auto">
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Invoice</span>
      </div>
    </article>
  );
}
