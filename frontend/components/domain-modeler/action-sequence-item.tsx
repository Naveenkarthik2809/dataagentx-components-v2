"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import type { EventAction, ActionType } from "@/lib/mock/generators";

const ACTION_TYPE_ICONS: Record<ActionType, string> = {
  apply_rule: "rule",
  update_query: "edit_note",
  trigger_event: "bolt",
  execute_python: "code",
  call_webhook: "webhook",
};

interface ActionSequenceItemProps {
  action: EventAction;
  onRemove: () => void;
  onUpdateConfig?: (config: Record<string, unknown>) => void;
}

export function ActionSequenceItem({ action, onRemove, onUpdateConfig }: ActionSequenceItemProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="flex gap-4 items-start">
      {/* Left icon */}
      <div className="w-10 h-10 bg-surface-container-high flex items-center justify-center shrink-0 mt-1">
        <Icon name={ACTION_TYPE_ICONS[action.type]} size={20} className="text-on-surface-variant" />
      </div>

      {/* Content */}
      <div className="flex-1 bg-surface-container-lowest shadow-brutalist">
        <div className="flex items-center justify-between p-4">
          <div className="flex items-center gap-3">
            <span className="bg-surface-container-high px-2 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
              STEP {action.order}
            </span>
            <span className="font-headline text-[length:var(--text-body-md)] text-on-surface">
              {action.label}
            </span>
          </div>
          <button type="button" onClick={() => setExpanded(!expanded)} className="text-on-surface-variant hover:text-on-surface">
            <Icon name="more_vert" size={18} />
          </button>
        </div>

        {/* Config preview */}
        {Object.keys(action.config).length > 0 && (
          <div className="px-4 pb-3 border-t border-outline-variant/30">
            <code className="font-mono text-[length:var(--text-body-sm)] text-on-surface-variant">
              {Object.entries(action.config).map(([k, v]) => `${k}: ${v}`).join(", ")}
            </code>
          </div>
        )}

        {expanded && (
          <div className="px-4 pb-3 border-t border-outline-variant/30 flex gap-2 pt-2">
            <button type="button" onClick={onRemove}
              className="text-error font-label text-[length:var(--text-label-sm)] uppercase tracking-widest hover:underline">
              Remove
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
