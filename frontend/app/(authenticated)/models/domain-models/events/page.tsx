"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { CreationStepper } from "@/components/domain-modeler/creation-stepper";
import { useDomainModelerStore } from "@/stores/domain-modeler-store";
import { useModelCreationStore } from "@/stores/model-creation-store";
import type { DomainEvent } from "@/lib/mock/generators";
import { mockId } from "@/lib/mock/generators/helpers";

const classificationOptions = [
  { value: "business", label: "Domain Event" },
  { value: "system", label: "System Event" },
  { value: "integration", label: "Integration Event" },
  { value: "compliance", label: "Compliance Event" },
];

const operatorOptions = ["EQUALS", "NOT EQUALS", "CONTAINS", "GREATER THAN", "LESS THAN", "ACTION IS"];
const valueOptions = ["Inpatient", "Outpatient", "Emergency", "created", "updated", "deleted", "active", "inactive"];

interface TriggerRow {
  id: string;
  entity: string;
  field: string;
  operator: string;
  value: string;
}

export default function EventsPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const isNewMode = searchParams.get("mode") === "new";
  const isEditMode = searchParams.get("mode") === "edit";
  const isWizardMode = isNewMode || isEditMode;

  // Existing model store (view mode)
  const allModels = useDomainModelerStore((s) => s.data);
  const addEventToModel = useDomainModelerStore((s) => s.addEventToModel);
  const updateEventInModel = useDomainModelerStore((s) => s.updateEventInModel);
  const removeEventFromModel = useDomainModelerStore((s) => s.removeEventFromModel);
  const activeModel = allModels[0] ?? null;
  const existingEvents = activeModel?.events ?? [];
  const entityNames = activeModel?.entities.map((e) => e.name) ?? [];

  // Creation store (new mode)
  const creationEvents = useModelCreationStore((s) => s.events);
  const creationSelectedId = useModelCreationStore((s) => s.selectedEventId);
  const cAddEvent = useModelCreationStore((s) => s.addEvent);
  const cUpdateEvent = useModelCreationStore((s) => s.updateEvent);
  const cRemoveEvent = useModelCreationStore((s) => s.removeEvent);
  const cSelectEvent = useModelCreationStore((s) => s.selectEvent);
  const cAddTrigger = useModelCreationStore((s) => s.addTriggerToEvent);
  const cUpdateTrigger = useModelCreationStore((s) => s.updateTrigger);
  const cRemoveTrigger = useModelCreationStore((s) => s.removeTrigger);

  // Unified state
  const events = isWizardMode ? creationEvents : existingEvents;
  const [viewSelectedId, setViewSelectedId] = useState<string | null>(existingEvents[0]?.id ?? null);
  const selectedEventId = isWizardMode ? creationSelectedId : viewSelectedId;

  const selectedEvent = useMemo(() => {
    if (isWizardMode) return creationEvents.find((e) => e.id === selectedEventId) ?? null;
    return existingEvents.find((e) => e.id === selectedEventId) ?? null;
  }, [isWizardMode, creationEvents, existingEvents, selectedEventId]);

  const editName = isWizardMode && selectedEvent ? (selectedEvent as any).name : "";
  const editClassification = isWizardMode && selectedEvent ? (selectedEvent as any).classification : "business";
  const editDescription = isWizardMode && selectedEvent ? (selectedEvent as any).description : "";
  const triggerRows = isWizardMode && selectedEvent ? (selectedEvent as any).triggers ?? [] : [];

  // View mode local editing state
  const [viewEditName, setViewEditName] = useState("");
  const [viewEditClassification, setViewEditClassification] = useState("business");
  const [viewEditDescription, setViewEditDescription] = useState("");
  const [viewTriggerRows, setViewTriggerRows] = useState<TriggerRow[]>([]);

  const lastSelectedId = useRef(viewSelectedId);
  if (!isWizardMode && viewSelectedId !== lastSelectedId.current) {
    lastSelectedId.current = viewSelectedId;
    const evt = existingEvents.find((e) => e.id === viewSelectedId);
    if (evt) {
      setViewEditName(evt.name);
      setViewEditClassification(evt.classification);
      setViewEditDescription(evt.description);
      setViewTriggerRows([]);
    }
  }

  const handleSelectEvent = useCallback((id: string) => {
    if (isWizardMode) cSelectEvent(id);
    else setViewSelectedId(id);
  }, [isWizardMode, cSelectEvent]);

  const handleNewEvent = useCallback(() => {
    if (isWizardMode) {
      cAddEvent();
    } else if (activeModel) {
      const newEvent: DomainEvent = {
        id: mockId("evt"), name: "NewEvent", classification: "business",
        description: "", version: "1.0", dataSelection: [],
        triggerLogic: { id: mockId("cg"), logicalOperator: "AND", conditions: [] },
        actions: [],
      };
      addEventToModel(activeModel.id, newEvent);
      setViewSelectedId(newEvent.id);
    }
  }, [isWizardMode, cAddEvent, activeModel, addEventToModel]);

  const handleSave = useCallback(() => {
    if (isWizardMode && selectedEventId) {
      // Already auto-saved via store
    } else if (activeModel && viewSelectedId) {
      updateEventInModel(activeModel.id, viewSelectedId, {
        name: viewEditName, classification: viewEditClassification as DomainEvent["classification"],
        description: viewEditDescription,
      });
    }
  }, [isWizardMode, selectedEventId, activeModel, viewSelectedId, viewEditName, viewEditClassification, viewEditDescription, updateEventInModel]);

  const handleDiscard = useCallback(() => {
    if (!isWizardMode) {
      const evt = existingEvents.find((e) => e.id === viewSelectedId);
      if (evt) {
        setViewEditName(evt.name);
        setViewEditClassification(evt.classification);
        setViewEditDescription(evt.description);
        setViewTriggerRows([]);
      }
    }
  }, [isWizardMode, existingEvents, viewSelectedId]);

  // Trigger handlers for new mode
  const addTriggerRow = useCallback(() => {
    if (isWizardMode && selectedEventId) cAddTrigger(selectedEventId);
    else setViewTriggerRows((prev) => [...prev, { id: mockId("tr"), entity: "", field: "", operator: "EQUALS", value: "" }]);
  }, [isWizardMode, selectedEventId, cAddTrigger]);

  const updateTriggerRow = useCallback((triggerId: string, field: string, value: string) => {
    if (isWizardMode && selectedEventId) cUpdateTrigger(selectedEventId, triggerId, field, value);
    else setViewTriggerRows((prev) => prev.map((r) => (r.id === triggerId ? { ...r, [field]: value } : r)));
  }, [isWizardMode, selectedEventId, cUpdateTrigger]);

  const removeTriggerRow = useCallback((triggerId: string) => {
    if (isWizardMode && selectedEventId) cRemoveTrigger(selectedEventId, triggerId);
    else setViewTriggerRows((prev) => prev.filter((r) => r.id !== triggerId));
  }, [isWizardMode, selectedEventId, cRemoveTrigger]);

  return (
    <div className="p-[var(--content-padding)]">
      {/* Stepper — wizard mode only, above everything */}
      {isWizardMode && <CreationStepper currentStep={2} />}

      {/* Header */}
      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6 border-b border-outline-variant/15 pb-6 mb-8">
        <div>
          <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-2">Domain Events</h1>
          <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant max-w-2xl">
            Define and manage the events that orchestrate state changes within the {activeModel?.name ?? "Domain Model"}.
          </p>
        </div>
        <button type="button" onClick={handleNewEvent}
          className="flex items-center gap-2 bg-primary text-on-primary px-5 py-3 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist shrink-0">
          <Icon name="add" size={18} /> New Event
        </button>
      </header>

      {/* List / Detail Layout */}
      <div className="flex flex-col lg:flex-row gap-8 items-start">
        {/* Left: Registered Events */}
        <section className="w-full lg:w-72 shrink-0 flex flex-col gap-3">
          <h3 className="font-label text-[length:var(--text-label-sm)] font-bold uppercase tracking-widest text-on-surface-variant mb-2">
            Registered Events
          </h3>
          {events.map((event) => {
            const isActive = event.id === selectedEventId;
            return (
              <button key={event.id} type="button" onClick={() => handleSelectEvent(event.id)}
                className={`w-full text-left p-4 transition-all cursor-pointer relative ${
                  isActive ? "bg-surface-container-lowest border border-outline-variant/40 shadow-brutalist"
                    : "bg-surface-container-lowest border border-outline-variant/15 hover:border-outline-variant/40"
                }`}>
                {isActive && <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary" />}
                <div className="flex justify-between items-start gap-2 mb-2">
                  <h4 className={`font-bold text-sm truncate min-w-0 ${isActive ? "text-primary" : "text-on-surface"}`}>{event.name}</h4>
                  {"version" in event && <span className="px-2 py-0.5 bg-surface-container-high font-label text-[10px] font-bold uppercase tracking-wider text-on-surface shrink-0">v{event.version}</span>}
                </div>
                <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant line-clamp-2">{event.description || "No description"}</p>
              </button>
            );
          })}
          {events.length === 0 && (
            <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant py-8 text-center">
              No events yet. Click "New Event" to create one.
            </p>
          )}
        </section>

        {/* Right: Event Builder */}
        {selectedEvent ? (
          <section className="w-full lg:flex-1 bg-surface-container-lowest p-6 lg:p-8 shadow-brutalist border border-outline-variant/15 flex flex-col gap-8">
            {/* Builder header */}
            <header className="flex justify-between items-center border-b border-outline-variant/15 pb-4">
              <h3 className="font-headline font-bold text-[length:var(--text-headline-md)] text-on-surface">Edit Event Definition</h3>
              <div className="flex gap-3">
                <button type="button" onClick={handleDiscard}
                  className="border border-outline-variant/15 text-on-surface px-4 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest hover:bg-surface-container-low transition-colors">Discard</button>
                <button type="button" onClick={handleSave}
                  className="bg-primary text-on-primary px-6 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest">Save Changes</button>
              </div>
            </header>

            {/* Form fields */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="flex flex-col gap-2">
                <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Event Name</label>
                <input type="text" value={isWizardMode ? editName : viewEditName}
                  onChange={(e) => { if (isWizardMode && selectedEventId) cUpdateEvent(selectedEventId, { name: e.target.value }); else setViewEditName(e.target.value); }}
                  className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-[length:var(--text-body-md)] p-3 outline-none transition-colors" />
              </div>
              <div className="flex flex-col gap-2">
                <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Classification</label>
                <select value={isWizardMode ? editClassification : viewEditClassification}
                  onChange={(e) => { if (isWizardMode && selectedEventId) cUpdateEvent(selectedEventId, { classification: e.target.value }); else setViewEditClassification(e.target.value); }}
                  className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-[length:var(--text-body-md)] p-3 outline-none transition-colors">
                  {classificationOptions.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                </select>
              </div>
              <div className="flex flex-col gap-2 md:col-span-2">
                <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Description</label>
                <textarea value={isWizardMode ? editDescription : viewEditDescription}
                  onChange={(e) => { if (isWizardMode && selectedEventId) cUpdateEvent(selectedEventId, { description: e.target.value }); else setViewEditDescription(e.target.value); }}
                  rows={3}
                  className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-[length:var(--text-body-md)] p-3 outline-none transition-colors resize-none" />
              </div>
            </div>

            {/* Trigger Conditions */}
            <div className="bg-surface-container-lowest flex flex-col gap-6">
              <div className="flex justify-between items-center">
                <h2 className="font-headline text-[length:var(--text-title-lg)] font-bold text-on-surface">Trigger Conditions</h2>
                <button type="button" onClick={addTriggerRow}
                  className="bg-surface-container-high px-4 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface hover:bg-surface-dim transition-colors flex items-center gap-2">
                  <Icon name="add" size={16} /> Add Rule
                </button>
              </div>

              {(isWizardMode ? triggerRows : viewTriggerRows).length > 0 ? (
                <div className="bg-surface-container-low p-6 flex flex-col gap-4 border border-outline-variant/15 relative">
                  <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary" />
                  {(isWizardMode ? triggerRows : viewTriggerRows).map((row: any, index: number) => (
                    <div key={row.id}>
                      {index > 0 && (
                        <div className="flex items-center gap-4 my-3">
                          <div className="h-px bg-outline-variant flex-1" />
                          <div className="bg-surface-container-high px-3 py-1 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface">AND</div>
                          <div className="h-px bg-outline-variant flex-1" />
                        </div>
                      )}
                      <div className="flex gap-4 items-center overflow-hidden">
                        <span className={`font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant w-6 shrink-0 ${index > 0 ? "opacity-0" : ""}`}>IF</span>
                        <div className="flex-1 min-w-0 grid grid-cols-4 gap-3">
                          {/* Entity select */}
                          <select value={row.entity} onChange={(e) => updateTriggerRow(row.id, "entity", e.target.value)}
                            className="w-full bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary py-2 px-3 font-body text-on-surface text-sm outline-none">
                            <option value="">Entity…</option>
                            {entityNames.map((n) => <option key={n} value={n}>{n}</option>)}
                          </select>
                          {/* Field */}
                          <select value={row.field} onChange={(e) => updateTriggerRow(row.id, "field", e.target.value)}
                            className="w-full bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary py-2 px-3 font-body text-on-surface text-sm outline-none">
                            <option value="">Field…</option>
                            <option value="encounter_type">encounter_type</option>
                            <option value="patient_status">patient_status</option>
                            <option value="claim_status">claim_status</option>
                            <option value="encounter">encounter</option>
                          </select>
                          {/* Operator */}
                          <select value={row.operator} onChange={(e) => updateTriggerRow(row.id, "operator", e.target.value)}
                            className="w-full bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary py-2 px-3 font-body text-on-surface text-sm outline-none">
                            {operatorOptions.map((op) => <option key={op} value={op}>{op}</option>)}
                          </select>
                          {/* Value */}
                          <select value={row.value} onChange={(e) => updateTriggerRow(row.id, "value", e.target.value)}
                            className="w-full bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary py-2 px-3 font-body text-on-surface text-sm outline-none">
                            <option value="">Value…</option>
                            {valueOptions.map((v) => <option key={v} value={v}>{v}</option>)}
                          </select>
                        </div>
                        <button type="button" onClick={() => removeTriggerRow(row.id)} className="text-on-surface-variant hover:text-error transition-colors p-2 shrink-0">
                          <Icon name="delete" size={18} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="border-2 border-dashed border-outline-variant/30 p-8 text-center">
                  <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant">No trigger conditions defined. Click "Add Rule" to start.</p>
                </div>
              )}
            </div>
          </section>
        ) : (
          <section className="w-full lg:flex-1 flex items-center justify-center py-24">
            <div className="text-center">
              <Icon name="bolt" size={48} className="text-on-surface-variant/40 mb-4 mx-auto" />
              <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant">Select an event from the list or create a new one.</p>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
