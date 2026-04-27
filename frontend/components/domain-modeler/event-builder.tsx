"use client";

import type { DomainEvent, ConditionGroup, DataSelectionRow } from "@/lib/mock/generators";
import { mockId } from "@/lib/mock/generators/helpers";
import { useDomainModelerStore } from "@/stores/domain-modeler-store";
import { EventDefinitionForm } from "./event-definition-form";
import { DataSelectionBuilder } from "./data-selection-builder";
import { TriggerLogicBuilder } from "./trigger-logic-builder";
import { ActionBuilder } from "./action-builder";
import { useState, useRef } from "react";
import { Icon } from "@/components/ui/icon";
import type { EventInput } from "@/lib/schemas/domain-model";

interface EventBuilderProps {
  event: DomainEvent | null;
}

export function EventBuilder({ event }: EventBuilderProps) {
  const eventBuilderStep = useDomainModelerStore((s) => s.eventBuilderStep);
  const setEventBuilderStep = useDomainModelerStore((s) => s.setEventBuilderStep);
  const selectedModel = useDomainModelerStore((s) => s.selectedItem);
  const addEventToModel = useDomainModelerStore((s) => s.addEventToModel);
  const updateEventInModel = useDomainModelerStore((s) => s.updateEventInModel);
  const setEditingEvent = useDomainModelerStore((s) => s.setEditingEvent);
  const actionSequence = useDomainModelerStore((s) => s.actionSequence);

  const [dataSelection, setDataSelection] = useState<DataSelectionRow[]>(event?.dataSelection ?? []);
  const [triggerLogic, setTriggerLogic] = useState<ConditionGroup>(
    event?.triggerLogic ?? { id: mockId("cg"), logicalOperator: "AND", conditions: [] },
  );
  const [formData, setFormData] = useState<EventInput | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const entityNames = selectedModel?.entities.map((e) => e.name) ?? [];

  const handleFormSubmit = (data: EventInput) => {
    setFormData(data);
    setEventBuilderStep(2);
  };

  const handleSave = () => {
    if (!selectedModel) return;
    const data = formData;
    if (!data && !event) return;

    if (event && !data) {
      // Save trigger logic / actions only
      updateEventInModel(selectedModel.id, event.id, { dataSelection, triggerLogic, actions: actionSequence });
    } else if (event && data) {
      updateEventInModel(selectedModel.id, event.id, {
        name: data.name, classification: data.classification, description: data.description ?? "",
        dataSelection, triggerLogic, actions: actionSequence,
      });
    } else if (data) {
      const newEvent: DomainEvent = {
        id: mockId("evt"), name: data.name, classification: data.classification,
        description: data.description ?? "", version: "1.0", dataSelection, triggerLogic, actions: actionSequence,
      };
      addEventToModel(selectedModel.id, newEvent);
      setEditingEvent(newEvent);
    }
    setEventBuilderStep(1);
  };

  const handleDirectSave = () => {
    if (formRef.current) {
      // Trigger form validation then save
      formRef.current.requestSubmit();
    }
  };

  const handleDiscard = () => {
    setEditingEvent(event);
    setEventBuilderStep(1);
  };

  return (
    <div className="pl-6">
      {/* Step 1: Event Definition */}
      {eventBuilderStep === 1 && (
        <>
          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <h3 className="font-headline text-[length:var(--text-title-lg)] text-on-surface">
              {event ? "Edit Event Definition" : "New Event Definition"}
            </h3>
            <div className="flex items-center gap-3">
              <button type="button" onClick={handleDiscard}
                className="px-4 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface border-2 border-outline hover:border-primary transition-colors">
                DISCARD
              </button>
              <button type="button" onClick={handleDirectSave}
                className="px-4 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest bg-primary text-on-primary shadow-brutalist">
                SAVE CHANGES
              </button>
            </div>
          </div>

          {/* Form */}
          <EventDefinitionForm
            defaultValues={event ? { name: event.name, classification: event.classification, description: event.description } : undefined}
            onSubmit={(data) => { setFormData(data); handleSave(); }}
            formRef={formRef}
          />

          {/* Data Selection */}
          <DataSelectionBuilder rows={dataSelection} onChange={setDataSelection} entities={entityNames} />

          {/* Trigger Logic */}
          <TriggerLogicBuilder conditionGroup={triggerLogic} onChange={setTriggerLogic} />

          {/* Bottom actions */}
          <div className="flex justify-end gap-3 mt-8 pt-6 border-t border-outline-variant">
            <button type="button" onClick={handleDiscard}
              className="px-6 py-2.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest border-2 border-outline text-on-surface">
              CANCEL
            </button>
            <button type="button" onClick={() => formRef.current?.requestSubmit()}
              className="px-6 py-2.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest bg-primary text-on-primary shadow-brutalist flex items-center gap-2">
              NEXT: ACTION BUILDER
              <Icon name="arrow_forward" size={16} />
            </button>
          </div>
        </>
      )}

      {/* Step 2: Action Builder */}
      {eventBuilderStep === 2 && (
        <>
          {/* Breadcrumb */}
          <div className="flex items-center gap-2 mb-2">
            <button type="button" onClick={() => setEventBuilderStep(1)}
              className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-primary">
              1 EVENT BUILDER
            </button>
            <Icon name="chevron_right" size={16} className="text-on-surface-variant" />
            <span className="flex items-center gap-1">
              <span className="w-5 h-5 bg-primary text-on-primary flex items-center justify-center font-label text-[length:var(--text-label-sm)]">2</span>
              <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface font-bold">ACTION BUILDER</span>
            </span>
          </div>

          <h3 className="font-headline text-[length:var(--text-title-lg)] text-on-surface mb-1">
            Define Actions
          </h3>
          <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant mb-6">
            Construct the execution sequence. Add discrete steps to process the incoming event data.
          </p>

          <ActionBuilder />

          <div className="mt-8 pt-6 border-t border-outline-variant">
            <button type="button" onClick={handleSave}
              className="w-full py-3 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest bg-primary text-on-primary shadow-brutalist flex items-center justify-center gap-2">
              SAVE ACTION PLAN
              <Icon name="save" size={18} />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
