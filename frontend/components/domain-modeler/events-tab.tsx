"use client";

import type { DomainModel } from "@/lib/mock/generators";
import { useDomainModelerStore } from "@/stores/domain-modeler-store";
import { EventBuilder } from "./event-builder";
import { Icon } from "@/components/ui/icon";

interface EventsTabProps {
  model: DomainModel;
}

export function EventsTab({ model }: EventsTabProps) {
  const editingEvent = useDomainModelerStore((s) => s.editingEvent);
  const setEditingEvent = useDomainModelerStore((s) => s.setEditingEvent);
  const removeEventFromModel = useDomainModelerStore((s) => s.removeEventFromModel);
  const setEventBuilderStep = useDomainModelerStore((s) => s.setEventBuilderStep);

  const handleNewEvent = () => {
    setEditingEvent(null);
    setEventBuilderStep(1);
  };

  return (
    <div>
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h2 className="font-headline text-[length:var(--text-headline-md)] text-on-surface mb-1">
            Domain Events
          </h2>
          <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant">
            Define and manage the events that orchestrate state changes within the {model.name}.
          </p>
        </div>
        <button
          type="button"
          onClick={handleNewEvent}
          className="flex items-center gap-2 bg-primary text-on-primary px-4 py-2.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist shrink-0"
        >
          <Icon name="add" size={18} />
          NEW EVENT
        </button>
      </div>

      <div className="flex gap-0 min-h-[500px]">
        {/* Left: Registered Events */}
        <div className="w-80 shrink-0 border-r border-outline-variant overflow-y-auto pr-4">
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-3 block">
            REGISTERED EVENTS
          </span>
          <div className="flex flex-col gap-1">
            {model.events.map((event) => {
              const isSelected = editingEvent?.id === event.id;
              return (
                <div
                  key={event.id}
                  onClick={() => setEditingEvent(event)}
                  className={`p-4 cursor-pointer transition-colors ${
                    isSelected
                      ? "border-l-4 border-l-primary bg-surface-container-low"
                      : "border-l-4 border-l-transparent hover:bg-surface-container-low/50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className={`font-headline text-[length:var(--text-body-md)] ${isSelected ? "text-primary" : "text-on-surface"}`}>
                      {event.name}
                    </span>
                    <span className="bg-surface-container-high px-2 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase text-on-surface-variant">
                      V{event.version}
                    </span>
                  </div>
                  <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mt-1 line-clamp-2">
                    {event.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Event Builder */}
        <div className="flex-1 overflow-y-auto">
          <EventBuilder key={editingEvent?.id ?? "new"} event={editingEvent} />
        </div>
      </div>
    </div>
  );
}
