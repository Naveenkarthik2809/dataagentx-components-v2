"use client";

import { ConnectorIcon } from "@/components/ui/connector-icon";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { Icon } from "@/components/ui/icon";
import type { Source } from "@/lib/mock/generators";

export interface DataSourceCardProps {
  dataSource: Source;
  connectorInfo: { name: string; icon: string; category: string } | null;
  onClick: () => void;
}

/**
 * DataSourceCard — Displays a single Data_Source as a clickable card in the
 * Source/Target sidebar. Shows connection name, resolved connector type
 * (name + icon), and status badge. Clicking the card emits the onClick event
 * for node creation.
 */
export function DataSourceCard({ dataSource, connectorInfo, onClick }: DataSourceCardProps) {
  const statusMap: Record<Source["status"], StatusType> = {
    healthy: "healthy",
    syncing: "syncing",
    failed: "failed",
    paused: "stopped",
  };

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-3 w-full p-3 border border-outline-variant bg-surface-container-lowest text-left transition-colors hover:border-primary hover:bg-primary/5 active:scale-[0.98]"
      aria-label={`Add ${dataSource.name} node`}
    >
      {/* Connector icon */}
      <div className="w-9 h-9 flex items-center justify-center shrink-0 bg-surface-container-high text-primary">
        {connectorInfo ? (
          <ConnectorIcon connectorName={connectorInfo.name} size={20} />
        ) : (
          <Icon name="help_outline" size={20} className="text-on-surface-variant" />
        )}
      </div>

      {/* Name + connector type */}
      <div className="flex flex-col min-w-0 flex-1">
        <span className="font-headline text-[length:var(--text-title-sm)] text-on-surface leading-snug truncate">
          {dataSource.name}
        </span>
        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant uppercase tracking-widest truncate">
          {connectorInfo ? connectorInfo.name : "Unknown"}
        </span>
      </div>

      {/* Status badge */}
      <div className="shrink-0">
        <StatusBadge status={statusMap[dataSource.status]} />
      </div>
    </button>
  );
}
