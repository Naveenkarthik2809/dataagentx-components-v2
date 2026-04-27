"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { CreationStepper } from "@/components/domain-modeler/creation-stepper";
import { useDomainModelerStore, type DataSelectionMode } from "@/stores/domain-modeler-store";
import type { DomainEvent, DataSelectionRow, ConditionGroup } from "@/lib/mock/generators";
import { mockId } from "@/lib/mock/generators/helpers";

const classificationOptions = [
  { value: "business", label: "Domain Event" },
  { value: "system", label: "System Event" },
  { value: "integration", label: "Integration Event" },
  { value: "compliance", label: "Compliance Event" },
];

const modeTabs: { key: DataSelectionMode; label: string; icon?: string }[] = [
  { key: "query-builder", label: "Query Builder" },
  { key: "sql", label: "SQL" },
  { key: "ai", label: "AI", icon: "auto_awesome" },
];

export default function EventsPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const isNewMode = searchParams.get("mode") === "new";

  const allModels = useDomainModelerStore((s) => s.data);
  const addEventToModel = useDomainModelerStore((s) => s.addEventToModel);
  const updateEventInModel = useDomainModelerStore((s) => s.updateEventInModel);
  const removeEventFromModel = useDomainModelerStore((s) => s.removeEventFromModel);

  const activeModel = allModels[0] ?? null;
  const allEvents = activeModel?.events ?? [];
  const entityNames = activeModel?.entities.map((e) => e.name) ?? [];

  // In new mode, only show events created in this session
  const [newEventIds, setNewEventIds] = useState<Set<string>>(new Set());
  const events = isNewMode ? allEvents.filter((e) => newEventIds.has(e.id)) : allEvents;

  // In new mode, start with nothing selected; in view mode, select first event
  const [selectedEventId, setSelectedEventId] = useState<string | null>(isNewMode ? null : (allEvents[0]?.id ?? null));
  const [dataSelectionMode, setDataSelectionMode] = useState<DataSelectionMode>("query-builder");

  // Editing state for the selected event
  const selectedEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) ?? null,
    [events, selectedEventId],
  );

  const [editName, setEditName] = useState(selectedEvent?.name ?? "");
  const [editClassification, setEditClassification] = useState(selectedEvent?.classification ?? "business");
  const [editDescription, setEditDescription] = useState(selectedEvent?.description ?? "");
  const [dataRows, setDataRows] = useState<DataSelectionRow[]>(selectedEvent?.dataSelection ?? []);

  // Sync form when selection changes
  const lastSelectedId = useRef(selectedEventId);
  if (selectedEventId !== lastSelectedId.current) {
    lastSelectedId.current = selectedEventId;
    if (selectedEvent) {
      setEditName(selectedEvent.name);
      setEditClassification(selectedEvent.classification);
      setEditDescription(selectedEvent.description);
      setDataRows(selectedEvent.dataSelection ?? []);
    }
  }

  const handleSelectEvent = useCallback((id: string) => {
    setSelectedEventId(id);
  }, []);

  const handleNewEvent = useCallback(() => {
    if (!activeModel) return;
    const newEvent: DomainEvent = {
      id: mockId("evt"),
      name: "NewEvent",
      classification: "business",
      description: "",
      version: "1.0",
      dataSelection: [],
      triggerLogic: { id: mockId("cg"), logicalOperator: "AND", conditions: [] },
      actions: [],
    };
    addEventToModel(activeModel.id, newEvent);
    setNewEventIds((prev) => new Set(prev).add(newEvent.id));
    setSelectedEventId(newEvent.id);
    setEditName(newEvent.name);
    setEditClassification(newEvent.classification);
    setEditDescription(newEvent.description);
    setDataRows([]);
  }, [activeModel, addEventToModel]);

  const handleSave = useCallback(() => {
    if (!activeModel || !selectedEventId) return;
    updateEventInModel(activeModel.id, selectedEventId, {
      name: editName,
      classification: editClassification as DomainEvent["classification"],
      description: editDescription,
      dataSelection: dataRows,
    });
  }, [activeModel, selectedEventId, editName, editClassification, editDescription, dataRows, updateEventInModel]);

  const handleDiscard = useCallback(() => {
    if (selectedEvent) {
      setEditName(selectedEvent.name);
      setEditClassification(selectedEvent.classification);
      setEditDescription(selectedEvent.description);
      setDataRows(selectedEvent.dataSelection ?? []);
    }
  }, [selectedEvent]);

  const handleRemoveEvent = useCallback((id: string) => {
    if (!activeModel) return;
    removeEventFromModel(activeModel.id, id);
    if (selectedEventId === id) {
      const remaining = events.filter((e) => e.id !== id);
      setSelectedEventId(remaining[0]?.id ?? null);
    }
  }, [activeModel, events, selectedEventId, removeEventFromModel]);

  // Data selection row handlers
  const handleRowChange = useCallback((index: number, field: keyof Omit<DataSelectionRow, "id">, value: string) => {
    setDataRows((prev) => prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  }, []);

  const handleRemoveRow = useCallback((index: number) => {
    setDataRows((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const handleAddAttribute = useCallback(() => {
    setDataRows((prev) => [...prev, { id: mockId("dsr"), sourceEntity: "", attribute: "", alias: "" }]);
  }, []);

  return (
    <div className="p-[var(--content-padding)]">
      {/* Stepper — new mode only, above everything */}
      {isNewMode && <CreationStepper currentStep={2} />}

      {/* Header */}
      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6 border-b border-outline-variant/15 pb-6 mb-8">
        <div>
          <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-2">
            Domain Events
          </h1>
          <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant max-w-2xl">
            Define and manage the events that orchestrate state changes within the {activeModel?.name ?? "Domain Model"}.
          </p>
        </div>
        <button
          type="button"
          onClick={handleNewEvent}
          className="flex items-center gap-2 bg-primary text-on-primary px-5 py-3 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist shrink-0"
        >
          <Icon name="add" size={18} />
          New Event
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
              <button
                key={event.id}
                type="button"
                onClick={() => handleSelectEvent(event.id)}
                className={`w-full text-left p-4 transition-all cursor-pointer relative ${
                  isActive
                    ? "bg-surface-container-lowest border border-outline-variant/40 shadow-brutalist"
                    : "bg-surface-container-lowest border border-outline-variant/15 hover:border-outline-variant/40"
                }`}
              >
                {isActive && <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary" />}
                <div className="flex justify-between items-start gap-2 mb-2">
                  <h4 className={`font-bold text-sm truncate min-w-0 ${isActive ? "text-primary" : "text-on-surface"} transition-colors`}>
                    {event.name}
                  </h4>
                  <span className="px-2 py-0.5 bg-surface-container-high font-label text-[10px] font-bold uppercase tracking-wider text-on-surface shrink-0">
                    v{event.version}
                  </span>
                </div>
                <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant line-clamp-2">
                  {event.description || "No description"}
                </p>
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
              <h3 className="font-headline font-bold text-[length:var(--text-headline-md)] text-on-surface">
                Edit Event Definition
              </h3>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={handleDiscard}
                  className="border border-outline-variant/15 text-on-surface px-4 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest hover:bg-surface-container-low transition-colors"
                >
                  Discard
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  className="bg-primary text-on-primary px-6 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest"
                >
                  Save Changes
                </button>
              </div>
            </header>

            {/* Form fields */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="flex flex-col gap-2">
                <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                  Event Name
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-[length:var(--text-body-md)] p-3 outline-none transition-colors"
                />
              </div>
              <div className="flex flex-col gap-2">
                <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                  Classification
                </label>
                <select
                  value={editClassification}
                  onChange={(e) => setEditClassification(e.target.value)}
                  className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-[length:var(--text-body-md)] p-3 outline-none transition-colors"
                >
                  {classificationOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-2 md:col-span-2">
                <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                  Description
                </label>
                <textarea
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  rows={3}
                  className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-[length:var(--text-body-md)] p-3 outline-none transition-colors resize-none"
                />
              </div>
            </div>

            {/* Data Selection */}
            <div className="flex flex-col gap-4 mt-4">
              <div className="flex justify-between items-center">
                <h4 className="font-label text-[length:var(--text-label-sm)] font-bold uppercase tracking-widest text-on-surface">
                  Data Selection
                </h4>
                <div className="flex bg-surface-container-high p-1">
                  {modeTabs.map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setDataSelectionMode(tab.key)}
                      className={`px-4 py-1.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest flex items-center gap-1 transition-colors ${
                        dataSelectionMode === tab.key
                          ? "bg-surface-container-lowest text-primary shadow-sm"
                          : "text-on-surface-variant hover:text-on-surface"
                      }`}
                    >
                      {tab.icon && <Icon name={tab.icon} size={14} />}
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Builder canvas */}
              <div className="bg-surface border border-outline-variant/15 p-4 min-h-[200px] flex flex-col gap-3">
                {dataRows.map((row, index) => (
                  <div key={row.id} className="flex items-center gap-4 bg-surface-container-lowest p-3 border border-outline-variant/15">
                    <Icon name="drag_indicator" size={18} className="text-on-surface-variant cursor-grab shrink-0" />
                    <div className="flex flex-col w-1/4">
                      <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mb-1">Source Entity</span>
                      <select
                        value={row.sourceEntity}
                        onChange={(e) => handleRowChange(index, "sourceEntity", e.target.value)}
                        className="bg-transparent border-0 border-b border-outline focus:border-primary text-on-surface font-body p-1 w-full outline-none text-sm"
                      >
                        <option value="">Select…</option>
                        {entityNames.map((name) => (
                          <option key={name} value={name}>{name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="flex flex-col w-1/4">
                      <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mb-1">Attribute</span>
                      <select
                        value={row.attribute}
                        onChange={(e) => handleRowChange(index, "attribute", e.target.value)}
                        className="bg-transparent border-0 border-b border-outline focus:border-primary text-on-surface font-body p-1 w-full outline-none text-sm"
                      >
                        <option value="">Select…</option>
                        <option value="claim_id">claim_id</option>
                        <option value="patient_id">patient_id</option>
                        <option value="admission_date">admission_date</option>
                        <option value="total_charges">total_charges</option>
                        <option value="status">status</option>
                      </select>
                    </div>
                    <div className="flex flex-col flex-1">
                      <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mb-1">Alias / Transformation</span>
                      <input
                        type="text"
                        value={row.alias}
                        onChange={(e) => handleRowChange(index, "alias", e.target.value)}
                        className="bg-transparent border-0 border-b border-outline focus:border-primary text-on-surface font-body p-1 w-full outline-none text-sm"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveRow(index)}
                      className="text-on-surface-variant hover:text-error transition-colors mt-4 shrink-0"
                    >
                      <Icon name="delete" size={18} />
                    </button>
                  </div>
                ))}

                {/* Action links */}
                <div className="flex gap-4 mt-2">
                  <button
                    type="button"
                    onClick={handleAddAttribute}
                    className="text-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest flex items-center gap-1"
                  >
                    <Icon name="add" size={16} /> Add Attribute
                  </button>
                  <button
                    type="button"
                    className="text-on-surface-variant font-label text-[length:var(--text-label-sm)] uppercase tracking-widest flex items-center gap-1 hover:text-on-surface transition-colors"
                  >
                    <Icon name="filter_list" size={16} /> Add Filter
                  </button>
                </div>
              </div>
            </div>
          </section>
        ) : (
          <section className="w-full lg:flex-1 flex items-center justify-center py-24">
            <div className="text-center">
              <Icon name="bolt" size={48} className="text-on-surface-variant/40 mb-4 mx-auto" />
              <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant">
                Select an event from the list or create a new one.
              </p>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
