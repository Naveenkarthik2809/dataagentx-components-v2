"use client";

import { Icon } from "@/components/ui/icon";
import type { BillingRecord } from "@/lib/mock/generators/admin";

interface BillingCardProps { record: BillingRecord; onOpen: () => void; onDelete: () => void; }

const statusColorMap: Record<string, string> = { paid: "bg-[#34c759]/10 text-[#34c759]", pending: "bg-surface-container-low text-on-surface-variant", overdue: "bg-error/10 text-error" };

export function BillingCard({ record, onOpen, onDelete }: BillingCardProps) {
  return (
    <article className="bg-surface-container-lowest border border-transparent rounded-lg shadow-card hover:shadow-lg transition-all p-4 flex flex-col">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-9 h-9 bg-surface-container-low flex items-center justify-center shrink-0 rounded-lg border border-transparent">
          <Icon name="receipt" size={20} className="text-primary" filled />
        </div>
        <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface tracking-tight truncate flex-1 min-w-0">{record.period}</h3>
        <button type="button" onClick={onOpen} className="text-on-surface-variant hover:text-primary p-0.5 shrink-0 transition-colors" aria-label="View"><Icon name="open_in_new" size={14} /></button>
      </div>
      <div className="flex items-center justify-between mb-3 flex-1">
        <div className="flex items-center gap-2">
          <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">{record.currency} {record.amount.toLocaleString()}</span>
          <span className={`text-xs font-medium rounded-full px-3 py-1 shrink-0 ${statusColorMap[record.status] ?? ""}`}>{record.status}</span>
        </div>
        <span className="text-xs font-medium text-on-surface-variant">Invoice</span>
      </div>
    </article>
  );
}
