"use client";

import { Icon } from "@/components/ui/icon";
import { ActionSequenceItem } from "./action-sequence-item";
import { ActionLibraryPanel } from "./action-library-panel";
import { useDomainModelerStore } from "@/stores/domain-modeler-store";

export function ActionBuilder() {
  const actionSequence = useDomainModelerStore((s) => s.actionSequence);
  const addAction = useDomainModelerStore((s) => s.addAction);
  const removeAction = useDomainModelerStore((s) => s.removeAction);
  const setActionSequence = useDomainModelerStore((s) => s.setActionSequence);

  const handleUpdateConfig = (actionId: string, config: Record<string, unknown>) => {
    setActionSequence(actionSequence.map((a) => (a.id === actionId ? { ...a, config } : a)));
  };

  return (
    <div className="flex gap-6">
      {/* Left: Execution Sequence */}
      <div className="flex-1">
        <span className="text-sm font-medium text-on-surface-variant mb-4 block">
          Execution Sequence
        </span>

        <div className="flex flex-col gap-4">
          {actionSequence.map((action) => (
            <ActionSequenceItem
              key={action.id}
              action={action}
              onRemove={() => removeAction(action.id)}
              onUpdateConfig={(config) => handleUpdateConfig(action.id, config)}
            />
          ))}

          {/* Add action placeholder */}
          <div className="flex gap-4 items-start">
            <div className="w-10 h-10 border border-dashed border-outline-variant/30 flex items-center justify-center shrink-0 rounded-lg">
              <Icon name="add" size={20} className="text-on-surface-variant" />
            </div>
            <div className="flex-1 border border-dashed border-outline-variant/30 p-6 flex items-center justify-center rounded-lg">
              <span className="font-body text-[length:var(--text-body-md)] text-on-surface-variant">
                Drag action here or click to add
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Right: Action Library */}
      <div className="w-72 shrink-0">
        <span className="text-sm font-medium text-on-surface-variant mb-4 block">
          Action Library
        </span>
        <ActionLibraryPanel onAddAction={addAction} />
      </div>
    </div>
  );
}
