"use client";

import type { ActivityEntry } from "@/lib/semantic-architect/types";
import { Icon } from "@/components/ui/icon";

interface ActivityFeedProps {
  entries: ActivityEntry[];
}

export function ActivityFeed({ entries }: ActivityFeedProps) {
  const sorted = [...entries].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
  );

  return (
    <div className="flex flex-col divide-y divide-outline-variant">
      {sorted.map((entry) => (
        <div key={entry.id} className="flex items-start gap-3 py-4 first:pt-0 last:pb-0">
          <Icon name="commit" size={20} className="text-on-surface-variant mt-0.5 shrink-0" />
          <div className="flex flex-col gap-1 min-w-0">
            <p className="font-body text-[length:var(--text-body-sm)] text-on-surface">
              <span className="font-bold">{entry.user}</span>{" "}
              {entry.action}{" "}
              <span className="font-bold">{entry.model}</span>
            </p>
            <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
              {entry.detail}
            </p>
            <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
              {new Date(entry.timestamp).toLocaleString()}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}
