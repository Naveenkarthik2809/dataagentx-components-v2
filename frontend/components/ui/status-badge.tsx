"use client";

import { Icon } from "@/components/ui/icon";

export type StatusType = "healthy" | "syncing" | "failed" | "running" | "stopped" | "pending";

interface StatusConfig {
  icon: string;
  filled: boolean;
  colorClass: string;
  spinning?: boolean;
  pulsing?: boolean;
}

const STATUS_MAP: Record<StatusType, StatusConfig> = {
  healthy: { icon: "check_circle", filled: true, colorClass: "bg-[#34c759]/10 text-[#34c759]" },
  syncing: { icon: "sync", filled: false, colorClass: "bg-primary/10 text-primary", spinning: true },
  failed: { icon: "error", filled: true, colorClass: "bg-error/10 text-error" },
  running: { icon: "play_circle", filled: true, colorClass: "bg-primary/10 text-primary", pulsing: true },
  stopped: { icon: "stop_circle", filled: true, colorClass: "bg-surface-container-low text-on-surface-variant" },
  pending: { icon: "schedule", filled: false, colorClass: "bg-surface-container-low text-on-surface-variant" },
};

export interface StatusBadgeProps {
  status: StatusType;
  label?: string;
  className?: string;
}

export function StatusBadge({ status, label, className = "" }: StatusBadgeProps) {
  const config = STATUS_MAP[status] ?? STATUS_MAP.pending;
  const displayLabel = label ?? status;

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-medium rounded-full px-3 py-1 ${config.colorClass} ${className}`}
    >
      <Icon
        name={config.icon}
        filled={config.filled}
        size={14}
        className={[
          config.spinning ? "animate-spin" : "",
          config.pulsing ? "animate-pulse" : "",
        ]
          .filter(Boolean)
          .join(" ")}
      />
      {displayLabel}
    </span>
  );
}
