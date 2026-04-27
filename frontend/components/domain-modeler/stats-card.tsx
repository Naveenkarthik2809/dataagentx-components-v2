"use client";

import { Icon } from "@/components/ui/icon";

interface StatsCardProps {
  label: string;
  value: number | string;
  delta: string;
  deltaColor: string;
  icon?: string;
}

export function StatsCard({ label, value, delta, deltaColor, icon }: StatsCardProps) {
  return (
    <div className="bg-surface-container-lowest shadow-brutalist p-6 flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
          {label}
        </span>
        {icon && <Icon name={icon} size={20} className="text-on-surface-variant/40" />}
      </div>
      <div className="flex items-baseline gap-3 mt-2">
        <span className="font-headline text-[length:var(--text-display-sm)] text-on-surface">
          {typeof value === "number" ? value.toLocaleString() : value}
        </span>
        <span className={`font-label text-[length:var(--text-label-sm)] ${deltaColor}`}>
          {delta}
        </span>
      </div>
    </div>
  );
}
