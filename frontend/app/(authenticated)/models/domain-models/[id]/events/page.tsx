"use client";

import { useEffect, useCallback, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { useDomainModelerStore } from "@/stores/domain-modeler-store";
import { ModelStepper } from "@/components/domain-modeler/model-stepper";
import type { DomainEvent } from "@/lib/mock/generators";
import { mockId } from "@/lib/mock/generators/helpers";

const classificationOptions = [
  { value: "business", label: "Domain Event" },
  { value: "system", label: "System Event" },
  { value: "integration", label: "Integration Event" },
  { value: "compliance", label: "Compliance Event" },
];

export default function ModelEventsPage() {
  const params = useParams();
  const id = params.id as string;
  const data = useDomainModelerStore((s) => s.data);
  const setSelected = useDomainModelerStore((s) => s.setSelected);
  const selectedItem = useDomainModelerStore((s) => s.selectedItem);
  const updateEventInModel = useDomainModelerStore((s) => s.updateEventInModel);
  const addEventToModel = useDomainModelerStore((s) => s.addEventToModel);

  useEffect(() => {
    const model = data.find((m) => m.id === id) ?? null;
    setSelected(model);
  }, [id, data, setSelected]);

  const model = selectedItem;
  const events = model?.events ?? [];

  const [selectedEventId, setSelectedEventId] = useState<string | null>(events[0]?.id ?? null);
  const selectedEvent = useMemo(() => events.find((e) => e.id === selectedEventId) ?? null, [events, selectedEventId]);

  const [editName, setEditName] = useState("");
  const [editClassification, setEditClassification] = useState("business");
  const [editDescription, setEditDescription] = useState("");

  const lastId = useRef(selectedEventId);
  if (selectedEventId !== lastId.current) {
    lastId.current = selectedEventId;
    if (selectedEvent) {
      setEditName(selectedEvent.name);
      setEditClassification(selectedEvent.classification);
      setEditDescription(selectedEvent.description);
    }
  }

  // Auto-select first event when model loads
  useEffect(() => {
    if (events.length > 0 && !selectedEventId) setSelectedEventId(events[0].id);
  }, [events, selectedEventId]);

  const handleSave = useCallback(() => {
    if (model && selectedEventId) {
      updateEventInModel(model.id, selectedEventId, {
        name: editName, classification: editClassification as DomainEvent["classification"], description: editDescription,
      });
    }
  }, [model, selectedEventId, editName, editClassification, editDescription, updateEventInModel]);

  const handleNewEvent = useCallback(() => {
    if (!model) return;
    const evt: DomainEvent = {
      id: mockId("evt"), name: "NewEvent", classification: "business", description: "", version: "1.0",
      dataSelection: [], triggerLogic: { id: mockId("cg"), logicalOperator: "AND", conditions: [] }, actions: [],
    };
    addEventToModel(model.id, evt);
    setSelectedEventId(evt.id);
    setEditName(evt.name); setEditClassification(evt.classification); setEditDescription("");
  }, [model, addEventToModel]);

  if (!model) return <div className="p-8 text-on-surface-variant">Loading...</div>;

  return (
    <div className="p-[var(--content-padding)]">
      <ModelStepper modelId={model.id} />
      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6 border-b border-outline-variant/15 pb-6 mb-8">
        <div>
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-primary block mb-1">{model.name}</span>
          <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface">Domain Events</h1>
        </div>
        <button type="button" onClick={handleNewEvent}
          className="flex items-center gap-2 bg-primary text-on-primary px-5 py-3 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist shrink-0">
          <Icon name="add" size={18} /> New Event
        </button>
      </header>

      <div className="flex flex-col lg:flex-row gap-8 items-start">
        <section className="w-full lg:w-72 shrink-0 flex flex-col gap-3">
          <h3 className="font-label text-[length:var(--text-label-sm)] font-bold uppercase tracking-widest text-on-surface-variant mb-2">Registered Events</h3>
          {events.map((event) => {
            const isActive = event.id === selectedEventId;
            return (
              <button key={event.id} type="button" onClick={() => setSelectedEventId(event.id)}
                className={`w-full text-left p-4 transition-all cursor-pointer relative ${
                  isActive ? "bg-surface-container-lowest border border-outline-variant/40 shadow-brutalist"
                    : "bg-surface-container-lowest border border-outline-variant/15 hover:border-outline-variant/40"
                }`}>
                {isActive && <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary" />}
                <div className="flex justify-between items-start gap-2 mb-2">
                  <h4 className={`font-bold text-sm truncate min-w-0 ${isActive ? "text-primary" : "text-on-surface"}`}>{event.name}</h4>
                  <span className="px-2 py-0.5 bg-surface-container-high font-label text-[10px] font-bold uppercase tracking-wider text-on-surface shrink-0">v{event.version}</span>
                </div>
                <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant line-clamp-2">{event.description || "No description"}</p>
              </button>
            );
          })}
          {events.length === 0 && <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant py-8 text-center">No events.</p>}
        </section>

        {selectedEvent ? (
          <section className="w-full lg:flex-1 bg-surface-container-lowest p-6 lg:p-8 shadow-brutalist border border-outline-variant/15 flex flex-col gap-6">
            <header className="flex justify-between items-center border-b border-outline-variant/15 pb-4">
              <h3 className="font-headline font-bold text-[length:var(--text-headline-md)] text-on-surface">Edit Event</h3>
              <button type="button" onClick={handleSave}
                className="bg-primary text-on-primary px-6 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest">Save</button>
            </header>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="flex flex-col gap-2">
                <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Event Name</label>
                <input type="text" value={editName} onChange={(e) => setEditName(e.target.value)}
                  className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-[length:var(--text-body-md)] p-3 outline-none transition-colors" />
              </div>
              <div className="flex flex-col gap-2">
                <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Classification</label>
                <select value={editClassification} onChange={(e) => setEditClassification(e.target.value)}
                  className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-[length:var(--text-body-md)] p-3 outline-none transition-colors">
                  {classificationOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              <div className="flex flex-col gap-2 md:col-span-2">
                <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Description</label>
                <textarea value={editDescription} onChange={(e) => setEditDescription(e.target.value)} rows={3}
                  className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-[length:var(--text-body-md)] p-3 outline-none transition-colors resize-none" />
              </div>
            </div>
          </section>
        ) : (
          <section className="w-full lg:flex-1 flex items-center justify-center py-24">
            <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant">Select an event to edit.</p>
          </section>
        )}
      </div>
    </div>
  );
}
