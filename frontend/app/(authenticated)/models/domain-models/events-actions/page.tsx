"use client";

import { useState, useCallback, useMemo } from "react";
import { Icon } from "@/components/ui/icon";
import { CreationStepper } from "@/components/domain-modeler/creation-stepper";
import {
  useModelCreationStore,
  type ActionStep,
  type CreationEvent,
} from "@/stores/model-creation-store";

// ── Constants ───────────────────────────────────────────────────────────────

const classificationOptions = [
  { value: "business", label: "Domain Event" },
  { value: "system", label: "System Event" },
  { value: "integration", label: "Integration Event" },
  { value: "compliance", label: "Compliance Event" },
];

const operatorOptions = [
  "EQUALS",
  "NOT EQUALS",
  "CONTAINS",
  "GREATER THAN",
  "LESS THAN",
  "ACTION IS",
];

const valueOptions = [
  "Inpatient",
  "Outpatient",
  "Emergency",
  "created",
  "updated",
  "deleted",
  "active",
  "inactive",
];

const actionLibrary = [
  { type: "apply_rule", icon: "rule", label: "Apply Rule" },
  { type: "update_query", icon: "database", label: "Update Query" },
  { type: "trigger_event", icon: "notifications_active", label: "Trigger Event" },
  { type: "execute_python", icon: "code", label: "Execute Python" },
  { type: "call_webhook", icon: "webhook", label: "Call Webhook" },
];

const ruleOperatorOptions = [
  "EQUALS",
  "NOT EQUALS",
  "CONTAINS",
  "GREATER THAN",
  "LESS THAN",
  "IN",
  "NOT IN",
];

// ── Event Editor (right panel for Events sub-step) ──────────────────────────

function EventEditor({ event }: { event: CreationEvent }) {
  const updateEvent = useModelCreationStore((s) => s.updateEvent);
  const addTrigger = useModelCreationStore((s) => s.addTriggerToEvent);
  const updateTrigger = useModelCreationStore((s) => s.updateTrigger);
  const removeTrigger = useModelCreationStore((s) => s.removeTrigger);

  return (
    <div className="flex flex-col gap-4">
      <h3 className="font-headline font-bold text-[length:var(--text-headline-sm)] text-on-surface mb-4">
        Edit Event
      </h3>

      {/* Form fields */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="flex flex-col gap-1">
          <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
            Event Name
          </label>
          <input
            type="text"
            value={event.name}
            onChange={(e) => updateEvent(event.id, { name: e.target.value })}
            className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
            Classification
          </label>
          <select
            value={event.classification}
            onChange={(e) =>
              updateEvent(event.id, { classification: e.target.value })
            }
            className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
          >
            {classificationOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1 md:col-span-2">
          <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
            Description
          </label>
          <textarea
            value={event.description}
            onChange={(e) =>
              updateEvent(event.id, { description: e.target.value })
            }
            rows={3}
            className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors resize-none"
          />
        </div>
      </div>

      {/* Trigger Conditions */}
      <div className="flex flex-col gap-3 mt-2">
        <div className="flex justify-between items-center">
          <h4 className="font-headline text-[length:var(--text-title-sm)] font-bold text-on-surface">
            Trigger Conditions
          </h4>
          <button
            type="button"
            onClick={() => addTrigger(event.id)}
            className="bg-surface-container-high px-3 py-1.5 font-label text-[10px] uppercase tracking-widest text-on-surface hover:bg-surface-dim transition-colors flex items-center gap-1"
          >
            <Icon name="add" size={14} /> Add Rule
          </button>
        </div>

        {event.triggers.length > 0 ? (
          <div className="bg-surface-container-low p-4 flex flex-col gap-3 border border-outline-variant/15 relative">
            <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary" />
            {event.triggers.map((row, index) => (
              <div key={row.id}>
                {index > 0 && (
                  <div className="flex items-center gap-3 my-2">
                    <div className="h-px bg-outline-variant flex-1" />
                    <span className="bg-surface-container-high px-2 py-0.5 font-label text-[10px] uppercase tracking-widest text-on-surface">
                      AND
                    </span>
                    <div className="h-px bg-outline-variant flex-1" />
                  </div>
                )}
                <div className="flex gap-3 items-center overflow-hidden">
                  <span
                    className={`font-label text-[10px] uppercase tracking-widest text-on-surface-variant w-5 shrink-0 ${index > 0 ? "opacity-0" : ""}`}
                  >
                    IF
                  </span>
                  <div className="flex-1 min-w-0 grid grid-cols-4 gap-3">
                    <select
                      value={row.entity}
                      onChange={(e) =>
                        updateTrigger(event.id, row.id, "entity", e.target.value)
                      }
                      className="w-full bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary py-1.5 px-2 font-body text-on-surface text-sm outline-none"
                    >
                      <option value="">Entity…</option>
                    </select>
                    <select
                      value={row.field}
                      onChange={(e) =>
                        updateTrigger(event.id, row.id, "field", e.target.value)
                      }
                      className="w-full bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary py-1.5 px-2 font-body text-on-surface text-sm outline-none"
                    >
                      <option value="">Field…</option>
                      <option value="encounter_type">encounter_type</option>
                      <option value="patient_status">patient_status</option>
                      <option value="claim_status">claim_status</option>
                      <option value="encounter">encounter</option>
                    </select>
                    <select
                      value={row.operator}
                      onChange={(e) =>
                        updateTrigger(
                          event.id,
                          row.id,
                          "operator",
                          e.target.value
                        )
                      }
                      className="w-full bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary py-1.5 px-2 font-body text-on-surface text-sm outline-none"
                    >
                      {operatorOptions.map((op) => (
                        <option key={op} value={op}>
                          {op}
                        </option>
                      ))}
                    </select>
                    <select
                      value={row.value}
                      onChange={(e) =>
                        updateTrigger(event.id, row.id, "value", e.target.value)
                      }
                      className="w-full bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary py-1.5 px-2 font-body text-on-surface text-sm outline-none"
                    >
                      <option value="">Value…</option>
                      {valueOptions.map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeTrigger(event.id, row.id)}
                    className="text-on-surface-variant hover:text-error transition-colors p-1 shrink-0"
                  >
                    <Icon name="delete" size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="border-2 border-dashed border-outline-variant/30 p-6 text-center">
            <p className="font-body text-sm text-on-surface-variant">
              No trigger conditions defined. Click &quot;Add Rule&quot; to start.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Action Config (right panel for Actions sub-step) ────────────────────────

function ActionConfig({ action }: { action: ActionStep }) {
  const updateAction = useModelCreationStore((s) => s.updateAction);
  const addRuleCondition = useModelCreationStore((s) => s.addRuleCondition);
  const updateRuleCondition = useModelCreationStore((s) => s.updateRuleCondition);
  const removeRuleCondition = useModelCreationStore((s) => s.removeRuleCondition);
  const addWebhookHeader = useModelCreationStore((s) => s.addWebhookHeader);
  const updateWebhookHeader = useModelCreationStore((s) => s.updateWebhookHeader);
  const removeWebhookHeader = useModelCreationStore((s) => s.removeWebhookHeader);
  const creationEvents = useModelCreationStore((s) => s.events);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-10 h-10 shrink-0 bg-surface-container-lowest border border-outline-variant/30 flex items-center justify-center shadow-brutalist">
          <Icon name={action.icon} size={18} className="text-secondary" />
        </div>
        <h3 className="font-headline font-bold text-[length:var(--text-headline-sm)] text-on-surface">
          {action.label}
        </h3>
      </div>

      {/* ── Apply Rule ── */}
      {action.type === "apply_rule" && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
              Rule Name
            </label>
            <input
              type="text"
              value={action.ruleName ?? ""}
              onChange={(e) =>
                updateAction(action.id, { ruleName: e.target.value })
              }
              placeholder="e.g. ValidatePremiumStatus"
              className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
            />
          </div>
          <div className="flex justify-between items-center">
            <span className="font-label text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
              Conditions
            </span>
            <button
              type="button"
              onClick={() => addRuleCondition(action.id)}
              className="font-label text-[10px] uppercase tracking-widest text-primary flex items-center gap-1"
            >
              <Icon name="add" size={14} /> Add Rule
            </button>
          </div>
          {(action.ruleConditions ?? []).length > 0 && (
            <div className="bg-surface-container-low p-4 border border-outline-variant/15 relative flex flex-col gap-3">
              <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary" />
              {(action.ruleConditions ?? []).map((cond, ci) => (
                <div key={cond.id}>
                  {ci > 0 && (
                    <div className="flex items-center gap-3 my-2">
                      <div className="h-px bg-outline-variant flex-1" />
                      <span className="bg-surface-container-high px-2 py-0.5 font-label text-[10px] uppercase tracking-widest text-on-surface">
                        AND
                      </span>
                      <div className="h-px bg-outline-variant flex-1" />
                    </div>
                  )}
                  <div className="flex gap-3 items-center overflow-hidden">
                    <span
                      className={`font-label text-[10px] uppercase tracking-widest text-on-surface-variant w-5 shrink-0 ${ci > 0 ? "opacity-0" : ""}`}
                    >
                      IF
                    </span>
                    <select
                      value={cond.field}
                      onChange={(e) =>
                        updateRuleCondition(
                          action.id,
                          cond.id,
                          "field",
                          e.target.value
                        )
                      }
                      className="flex-1 min-w-0 bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary py-1.5 px-2 font-body text-sm outline-none"
                    >
                      <option value="">Field…</option>
                      <option value="encounter_type">encounter_type</option>
                      <option value="patient_status">patient_status</option>
                      <option value="claim_status">claim_status</option>
                      <option value="context.tier">context.tier</option>
                    </select>
                    <select
                      value={cond.operator}
                      onChange={(e) =>
                        updateRuleCondition(
                          action.id,
                          cond.id,
                          "operator",
                          e.target.value
                        )
                      }
                      className="flex-1 min-w-0 bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary py-1.5 px-2 font-body text-sm outline-none"
                    >
                      {ruleOperatorOptions.map((op) => (
                        <option key={op} value={op}>
                          {op}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={cond.value}
                      onChange={(e) =>
                        updateRuleCondition(
                          action.id,
                          cond.id,
                          "value",
                          e.target.value
                        )
                      }
                      placeholder="Value"
                      className="flex-1 min-w-0 bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary py-1.5 px-2 font-body text-sm outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => removeRuleCondition(action.id, cond.id)}
                      className="text-on-surface-variant hover:text-error p-1 shrink-0"
                    >
                      <Icon name="delete" size={16} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Update Query ── */}
      {action.type === "update_query" && (
        <div className="flex flex-col gap-1">
          <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
            SQL Query
          </label>
          <textarea
            value={action.query ?? ""}
            onChange={(e) => updateAction(action.id, { query: e.target.value })}
            placeholder="UPDATE patients SET status = 'admitted' WHERE id = :patient_id"
            rows={3}
            className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-mono text-sm p-2 outline-none transition-colors resize-none"
          />
        </div>
      )}

      {/* ── Trigger Event ── */}
      {action.type === "trigger_event" && (
        <div className="flex flex-col gap-1">
          <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
            Select Event
          </label>
          <select
            value={action.eventName ?? ""}
            onChange={(e) =>
              updateAction(action.id, { eventName: e.target.value })
            }
            className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
          >
            <option value="">Choose an event…</option>
            {creationEvents.map((ev) => (
              <option key={ev.id} value={ev.name}>
                {ev.name}
              </option>
            ))}
          </select>
          {creationEvents.length === 0 && (
            <p className="font-label text-[10px] text-on-surface-variant mt-1">
              No events defined yet. Switch to the Events tab to create some.
            </p>
          )}
        </div>
      )}

      {/* ── Execute Python ── */}
      {action.type === "execute_python" && (
        <div className="flex flex-col gap-1">
          <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
            Python Code
          </label>
          <textarea
            value={action.pythonCode ?? ""}
            onChange={(e) =>
              updateAction(action.id, { pythonCode: e.target.value })
            }
            placeholder={"def handler(event):\n    return process(event.data)"}
            rows={4}
            className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-mono text-sm p-2 outline-none transition-colors resize-none"
          />
        </div>
      )}

      {/* ── Call Webhook ── */}
      {action.type === "call_webhook" && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 flex flex-col gap-1">
              <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
                Webhook URL *
              </label>
              <input
                type="text"
                value={action.webhookUrl ?? ""}
                onChange={(e) =>
                  updateAction(action.id, { webhookUrl: e.target.value })
                }
                placeholder="https://api.example.com/webhook"
                className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
                Method *
              </label>
              <select
                value={action.webhookMethod ?? "POST"}
                onChange={(e) =>
                  updateAction(action.id, { webhookMethod: e.target.value })
                }
                className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
              >
                <option value="POST">POST</option>
                <option value="PUT">PUT</option>
                <option value="PATCH">PATCH</option>
                <option value="DELETE">DELETE</option>
              </select>
            </div>
          </div>

          {/* Auth */}
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
                Authentication
              </label>
              <select
                value={action.webhookAuthType ?? "none"}
                onChange={(e) =>
                  updateAction(action.id, {
                    webhookAuthType: e.target.value as ActionStep["webhookAuthType"],
                  })
                }
                className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
              >
                <option value="none">None</option>
                <option value="bearer">Bearer Token</option>
                <option value="basic">Basic Auth</option>
                <option value="api_key">API Key</option>
              </select>
            </div>
            {action.webhookAuthType && action.webhookAuthType !== "none" && (
              <div className="flex flex-col gap-1">
                <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
                  {action.webhookAuthType === "bearer"
                    ? "Token"
                    : action.webhookAuthType === "basic"
                      ? "Username:Password"
                      : "API Key"}
                </label>
                <input
                  type="text"
                  value={action.webhookAuthValue ?? ""}
                  onChange={(e) =>
                    updateAction(action.id, {
                      webhookAuthValue: e.target.value,
                    })
                  }
                  placeholder={
                    action.webhookAuthType === "bearer"
                      ? "eyJhbGci..."
                      : action.webhookAuthType === "basic"
                        ? "user:pass"
                        : "x-api-key-value"
                  }
                  className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-mono text-sm p-2 outline-none transition-colors"
                />
              </div>
            )}
          </div>

          {/* Headers */}
          <div className="flex flex-col gap-2">
            <div className="flex justify-between items-center">
              <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
                Custom Headers
              </label>
              <button
                type="button"
                onClick={() => addWebhookHeader(action.id)}
                className="font-label text-[10px] uppercase tracking-widest text-primary flex items-center gap-1"
              >
                <Icon name="add" size={14} /> Add Header
              </button>
            </div>
            {(action.webhookHeaders ?? []).map((h, i) => (
              <div key={i} className="flex gap-3 items-center overflow-hidden">
                <input
                  type="text"
                  value={h.key}
                  onChange={(e) =>
                    updateWebhookHeader(action.id, i, e.target.value, h.value)
                  }
                  placeholder="Header name"
                  className="flex-1 min-w-0 bg-surface-container-low border-0 border-b border-outline focus:border-primary text-on-surface font-body text-sm p-1.5 outline-none"
                />
                <input
                  type="text"
                  value={h.value}
                  onChange={(e) =>
                    updateWebhookHeader(action.id, i, h.key, e.target.value)
                  }
                  placeholder="Header value"
                  className="flex-1 min-w-0 bg-surface-container-low border-0 border-b border-outline focus:border-primary text-on-surface font-body text-sm p-1.5 outline-none"
                />
                <button
                  type="button"
                  onClick={() => removeWebhookHeader(action.id, i)}
                  className="text-on-surface-variant hover:text-error p-1 shrink-0"
                >
                  <Icon name="delete" size={16} />
                </button>
              </div>
            ))}
          </div>

          {/* Body */}
          <div className="flex flex-col gap-1">
            <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
              Request Body (JSON)
            </label>
            <textarea
              value={action.webhookBody ?? ""}
              onChange={(e) =>
                updateAction(action.id, { webhookBody: e.target.value })
              }
              placeholder={'{\n  "event": "{{event.name}}",\n  "data": "{{event.payload}}"\n}'}
              rows={4}
              className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-mono text-sm p-2 outline-none transition-colors resize-none"
            />
          </div>

          {/* Timeout & Retries */}
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
                Timeout (seconds)
              </label>
              <input
                type="number"
                value={action.webhookTimeout ?? 30}
                onChange={(e) =>
                  updateAction(action.id, {
                    webhookTimeout: Number(e.target.value),
                  })
                }
                className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
                Retries
              </label>
              <input
                type="number"
                value={action.webhookRetries ?? 3}
                min={0}
                max={10}
                onChange={(e) =>
                  updateAction(action.id, {
                    webhookRetries: Number(e.target.value),
                  })
                }
                className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Main Page ───────────────────────────────────────────────────────────────

export default function EventsActionsPage() {
  const activeSubStep = useModelCreationStore((s) => s.activeSubStep);
  const setActiveSubStep = useModelCreationStore((s) => s.setActiveSubStep);

  // Events state
  const events = useModelCreationStore((s) => s.events);
  const selectedEventId = useModelCreationStore((s) => s.selectedEventId);
  const addEvent = useModelCreationStore((s) => s.addEvent);
  const removeEvent = useModelCreationStore((s) => s.removeEvent);
  const selectEvent = useModelCreationStore((s) => s.selectEvent);

  // Actions state
  const actions = useModelCreationStore((s) => s.actions);
  const addAction = useModelCreationStore((s) => s.addAction);
  const removeAction = useModelCreationStore((s) => s.removeAction);

  const [selectedActionId, setSelectedActionId] = useState<string | null>(null);
  const [showActionPicker, setShowActionPicker] = useState(false);

  const selectedEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) ?? null,
    [events, selectedEventId]
  );

  const selectedAction = useMemo(
    () => actions.find((a) => a.id === selectedActionId) ?? null,
    [actions, selectedActionId]
  );

  const handleAddEvent = useCallback(() => {
    addEvent();
  }, [addEvent]);

  const handleAddAction = useCallback(
    (type: string, icon: string, label: string) => {
      addAction(type, icon, label);
      setShowActionPicker(false);
    },
    [addAction]
  );

  const handleRemoveEvent = useCallback(
    (id: string) => {
      removeEvent(id);
    },
    [removeEvent]
  );

  const handleRemoveAction = useCallback(
    (id: string) => {
      removeAction(id);
      if (selectedActionId === id) setSelectedActionId(null);
    },
    [removeAction, selectedActionId]
  );

  return (
    <div className="flex flex-col h-[calc(100vh-var(--topbar-height))] overflow-hidden">
      {/* Compact stepper bar */}
      <CreationStepper currentStep={2} />

      {/* Sub-step tabs */}
      <div className="flex gap-1 border-b border-outline-variant/15 px-3 py-1.5">
        <button
          type="button"
          onClick={() => setActiveSubStep("events")}
          className={`px-3 py-1.5 font-label text-[10px] font-bold uppercase tracking-widest transition-colors ${
            activeSubStep === "events"
              ? "bg-primary text-on-primary"
              : "bg-surface-container-high text-on-surface-variant hover:bg-surface-container-low"
          }`}
        >
          Events
        </button>
        <button
          type="button"
          onClick={() => setActiveSubStep("actions")}
          className={`px-3 py-1.5 font-label text-[10px] font-bold uppercase tracking-widest transition-colors ${
            activeSubStep === "actions"
              ? "bg-primary text-on-primary"
              : "bg-surface-container-high text-on-surface-variant hover:bg-surface-container-low"
          }`}
        >
          Actions
        </button>
      </div>

      {/* Left-right split */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* ── Events sub-step ── */}
        {activeSubStep === "events" && (
          <>
            {/* Left panel: event list */}
            <nav className="flex w-60 shrink-0 flex-col gap-1 overflow-auto border-r border-outline-variant bg-surface p-3">
              <h3 className="font-label text-[10px] font-bold uppercase tracking-widest text-on-surface-variant mb-4">
                Events
              </h3>
              {events.map((event) => {
                const isActive = event.id === selectedEventId;
                return (
                  <button
                    key={event.id}
                    type="button"
                    onClick={() => selectEvent(event.id)}
                    className={`w-full text-left py-2 px-3 transition-all cursor-pointer relative ${
                      isActive
                        ? "bg-surface-container-lowest border-l-2 border-primary text-primary"
                        : "text-on-surface hover:bg-surface-container-low border-l-2 border-transparent"
                    }`}
                  >
                    <div className="flex justify-between items-center gap-2">
                      <span className="font-label text-sm font-semibold truncate">
                        {event.name}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveEvent(event.id);
                        }}
                        className="text-on-surface-variant hover:text-error transition-colors shrink-0 p-0.5"
                      >
                        <Icon name="close" size={14} />
                      </button>
                    </div>
                    {event.description && (
                      <p className="font-body text-[11px] text-on-surface-variant line-clamp-1 mt-0.5">
                        {event.description}
                      </p>
                    )}
                  </button>
                );
              })}
              {events.length === 0 && (
                <p className="font-body text-[11px] text-on-surface-variant py-4 text-center">
                  No events yet.
                </p>
              )}
              <button
                type="button"
                onClick={handleAddEvent}
                className="mt-auto flex items-center gap-2 py-2 px-3 font-label text-[10px] font-bold uppercase tracking-widest text-primary hover:bg-surface-container-low transition-colors"
              >
                <Icon name="add" size={16} /> Add Event
              </button>
            </nav>

            {/* Right panel: event editor */}
            <div className="flex-1 overflow-auto p-4">
              {selectedEvent ? (
                <EventEditor event={selectedEvent} />
              ) : (
                <div className="flex items-center justify-center h-full">
                  <div className="text-center">
                    <Icon
                      name="bolt"
                      size={40}
                      className="text-on-surface-variant/40 mb-3 mx-auto"
                    />
                    <p className="font-body text-sm text-on-surface-variant">
                      Select an event or create a new one.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {/* ── Actions sub-step ── */}
        {activeSubStep === "actions" && (
          <>
            {/* Left panel: action list */}
            <nav className="flex w-60 shrink-0 flex-col gap-1 overflow-auto border-r border-outline-variant bg-surface p-3">
              <h3 className="font-label text-[10px] font-bold uppercase tracking-widest text-on-surface-variant mb-4">
                Actions
              </h3>
              {actions.map((action) => {
                const isActive = action.id === selectedActionId;
                return (
                  <button
                    key={action.id}
                    type="button"
                    onClick={() => setSelectedActionId(action.id)}
                    className={`w-full text-left py-2 px-3 transition-all cursor-pointer relative ${
                      isActive
                        ? "bg-surface-container-lowest border-l-2 border-primary text-primary"
                        : "text-on-surface hover:bg-surface-container-low border-l-2 border-transparent"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Icon
                        name={action.icon}
                        size={16}
                        className={
                          isActive
                            ? "text-primary"
                            : "text-on-surface-variant"
                        }
                      />
                      <span className="font-label text-sm font-semibold truncate flex-1">
                        {action.label}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveAction(action.id);
                        }}
                        className="text-on-surface-variant hover:text-error transition-colors shrink-0 p-0.5"
                      >
                        <Icon name="close" size={14} />
                      </button>
                    </div>
                  </button>
                );
              })}
              {actions.length === 0 && (
                <p className="font-body text-[11px] text-on-surface-variant py-4 text-center">
                  No actions yet.
                </p>
              )}

              {/* Add action button / picker */}
              <div className="mt-auto relative">
                <button
                  type="button"
                  onClick={() => setShowActionPicker(!showActionPicker)}
                  className="w-full flex items-center gap-2 py-2 px-3 font-label text-[10px] font-bold uppercase tracking-widest text-primary hover:bg-surface-container-low transition-colors"
                >
                  <Icon name="add" size={16} /> Add Action
                </button>
                {showActionPicker && (
                  <div className="absolute bottom-full left-0 right-0 mb-1 bg-surface-container-lowest border border-outline-variant/30 shadow-brutalist z-10 flex flex-col">
                    {actionLibrary.map((item) => (
                      <button
                        key={item.type}
                        type="button"
                        onClick={() =>
                          handleAddAction(item.type, item.icon, item.label)
                        }
                        className="flex items-center gap-2 py-2 px-3 text-left hover:bg-surface-container-low transition-colors"
                      >
                        <Icon
                          name={item.icon}
                          size={16}
                          className="text-on-surface-variant"
                        />
                        <span className="font-label text-sm">
                          {item.label}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </nav>

            {/* Right panel: action config */}
            <div className="flex-1 overflow-auto p-4">
              {selectedAction ? (
                <ActionConfig action={selectedAction} />
              ) : (
                <div className="flex items-center justify-center h-full">
                  <div className="text-center">
                    <Icon
                      name="play_circle"
                      size={40}
                      className="text-on-surface-variant/40 mb-3 mx-auto"
                    />
                    <p className="font-body text-sm text-on-surface-variant">
                      Select an action or add a new one.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
