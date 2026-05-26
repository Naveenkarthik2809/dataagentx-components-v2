"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import type { ActionType } from "@/lib/mock/generators";

interface ActionLibraryPanelProps {
  onAddAction: (type: ActionType, label: string) => void;
}

const ACTION_ITEMS: { type: ActionType; icon: string; label: string }[] = [
  { type: "apply_rule", icon: "rule", label: "Apply Rule" },
  { type: "update_query", icon: "edit_note", label: "Update Query" },
  { type: "trigger_event", icon: "notifications_active", label: "Trigger Event" },
  { type: "execute_python", icon: "code", label: "Execute Python" },
  { type: "call_webhook", icon: "webhook", label: "Call Webhook" },
];

export function ActionLibraryPanel({ onAddAction }: ActionLibraryPanelProps) {
  const [search, setSearch] = useState("");

  const filtered = ACTION_ITEMS.filter((item) =>
    item.label.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div>
      <div className="relative mb-3">
        <Icon name="search" size={16} className="absolute left-2 top-1/2 -translate-y-1/2 text-on-surface-variant" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter actions..."
          className="w-full bg-surface-container-lowest border border-outline-variant py-2 pl-8 pr-3 font-body text-[length:var(--text-body-sm)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none"
        />
      </div>

      <div className="flex flex-col gap-1">
        {filtered.map((item) => (
          <button
            key={item.type}
            type="button"
            onClick={() => onAddAction(item.type, item.label)}
            className="flex items-center justify-between p-3 bg-surface-container-lowest border border-outline-variant/30 rounded-lg hover:border-primary transition-colors group"
          >
            <div className="flex items-center gap-3">
              <Icon name={item.icon} size={20} className="text-on-surface-variant group-hover:text-primary" />
              <span className="font-headline text-[length:var(--text-body-md)] text-on-surface">
                {item.label}
              </span>
            </div>
            <Icon name="drag_indicator" size={16} className="text-on-surface-variant" />
          </button>
        ))}
      </div>
    </div>
  );
}
