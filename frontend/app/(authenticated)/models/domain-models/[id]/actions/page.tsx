"use client";

import { useEffect } from "react";
import { useParams } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { useDomainModelerStore } from "@/stores/domain-modeler-store";

export default function ModelActionsPage() {
  const params = useParams();
  const id = params.id as string;
  const data = useDomainModelerStore((s) => s.data);
  const setSelected = useDomainModelerStore((s) => s.setSelected);
  const selectedItem = useDomainModelerStore((s) => s.selectedItem);

  useEffect(() => {
    const model = data.find((m) => m.id === id) ?? null;
    setSelected(model);
  }, [id, data, setSelected]);

  const model = selectedItem;
  if (!model) return <div className="p-8 text-on-surface-variant">Loading...</div>;

  // Collect all actions from all events
  const allActions = model.events.flatMap((e) => e.actions);

  return (
    <div className="p-[var(--content-padding)]">
      <header className="border-b border-outline-variant/15 pb-6 mb-8">
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-primary block mb-1">{model.name}</span>
        <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface">Actions</h1>
        <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant mt-2">
          View and manage the execution sequence for this domain model.
        </p>
      </header>

      <div className="flex flex-col gap-4">
        <h2 className="font-label text-[length:var(--text-label-sm)] font-bold uppercase tracking-widest text-on-surface-variant border-b border-outline-variant/15 pb-2">
          Execution Sequence
        </h2>

        {allActions.length > 0 ? (
          <div className="flex flex-col gap-4 relative">
            {allActions.length > 1 && <div className="absolute left-6 top-8 bottom-8 w-[2px] bg-outline-variant/20 z-0" />}
            {allActions.map((action, index) => (
              <div key={action.id} className="relative z-10 flex gap-6">
                <div className="w-12 h-12 shrink-0 bg-surface-container-lowest border border-outline-variant/30 flex items-center justify-center shadow-brutalist">
                  <Icon name={action.type === "apply_rule" ? "rule" : action.type === "update_query" ? "database" : action.type === "trigger_event" ? "notifications_active" : action.type === "execute_python" ? "code" : "webhook"} size={20} className="text-secondary" />
                </div>
                <div className="flex-1 bg-surface-container-lowest p-6 border border-outline-variant/15">
                  <div className="flex items-center gap-3 mb-2">
                    <span className="font-label text-[10px] font-bold bg-surface-container-high px-2 py-1 text-on-surface-variant uppercase tracking-wider">Step {index + 1}</span>
                    <h3 className="font-bold text-[length:var(--text-body-md)]">{action.label}</h3>
                  </div>
                  <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
                    Type: {action.type.replace(/_/g, " ")} · Order: {action.order}
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="border-2 border-dashed border-outline-variant/30 p-12 text-center">
            <Icon name="play_circle" size={48} className="text-on-surface-variant/40 mb-4 mx-auto" />
            <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant">No actions defined for this model yet.</p>
          </div>
        )}
      </div>
    </div>
  );
}
