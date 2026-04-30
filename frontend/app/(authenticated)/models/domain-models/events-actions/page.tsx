"use client";

import { useState, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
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
  const entityNames = useModelCreationStore((s) => s.selectedTableNames);

  // Actions — managed inline within the event editor
  const actions = useModelCreationStore((s) => s.actions);
  const addAction = useModelCreationStore((s) => s.addAction);
  const removeAction = useModelCreationStore((s) => s.removeAction);
  const updateAction = useModelCreationStore((s) => s.updateAction);
  const addRuleCondition = useModelCreationStore((s) => s.addRuleCondition);
  const updateRuleCondition = useModelCreationStore((s) => s.updateRuleCondition);
  const removeRuleCondition = useModelCreationStore((s) => s.removeRuleCondition);
  const addWebhookHeader = useModelCreationStore((s) => s.addWebhookHeader);
  const updateWebhookHeader = useModelCreationStore((s) => s.updateWebhookHeader);
  const removeWebhookHeader = useModelCreationStore((s) => s.removeWebhookHeader);
  const creationEvents = useModelCreationStore((s) => s.events);

  const [showActionPicker, setShowActionPicker] = useState(false);
  const [activeTab, setActiveTab] = useState<"visual" | "sql" | "ai">("visual");
  const [sqlExpression, setSqlExpression] = useState("");

  const handleAddAction = useCallback(
    (type: string, icon: string, label: string) => {
      addAction(type, icon, label);
      setShowActionPicker(false);
    },
    [addAction]
  );

  return (
    <div className="bg-surface-container-lowest border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.15)]">
      <div className="p-6">
        {/* Event header */}
        <h3 className="font-headline font-bold text-[length:var(--text-headline-sm)] text-on-surface mb-4">
          Edit Event
        </h3>

        {/* Form fields — always visible */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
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
      </div>{/* close first p-6 */}

      {/* Tab bar — above Trigger Conditions only */}
      <div className="flex items-center justify-center border-t border-b border-outline-variant/15 px-4">
        {([
          { key: "visual" as const, label: "Visual Editor", icon: "tune" },
          { key: "sql" as const, label: "SQL Editor", icon: "code" },
          { key: "ai" as const, label: "AI Assistant", icon: "auto_awesome" },
        ]).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`flex items-center gap-1.5 px-4 py-3 font-label text-[10px] uppercase tracking-widest border-b-2 -mb-px transition-colors ${
              activeTab === tab.key
                ? "border-primary text-primary"
                : "border-transparent text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <Icon name={tab.icon} size={14} /> {tab.label}
          </button>
        ))}
      </div>

      <div className="p-6 pt-4">
      {/* Trigger Conditions — visual tab */}
      {activeTab === "visual" && (
      <div className="flex flex-col gap-3">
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
                      {entityNames.map((name) => (
                        <option key={name} value={name}>{name}</option>
                      ))}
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
      )}

      {/* SQL Editor tab — trigger conditions only */}
      {activeTab === "sql" && (
        <div>
          <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant block mb-2">
            Trigger Conditions — SQL
          </label>
          <textarea
            value={sqlExpression}
            onChange={(e) => setSqlExpression(e.target.value)}
            placeholder={"-- Write your trigger condition as SQL\n-- Example:\nSELECT * FROM events\nWHERE entity = 'patients'\n  AND field = 'status'\n  AND value = 'admitted'"}
            className="w-full bg-[#1e1e2e] text-[#cdd6f4] font-mono text-sm p-4 outline-none min-h-[200px] border border-outline-variant/15 resize-none"
          />
        </div>
      )}

      {/* AI Assistant tab — trigger conditions only */}
      {activeTab === "ai" && (
        <div className="bg-surface-container-low border border-outline-variant/15 p-6 text-center">
          <Icon name="auto_awesome" size={32} className="text-primary mb-2 mx-auto" />
          <h4 className="font-headline font-bold text-sm text-on-surface mb-1">AI Assistant</h4>
          <p className="font-body text-xs text-on-surface-variant mb-3 max-w-md mx-auto">
            Describe your trigger conditions in natural language and let AI build them.
          </p>
          <div className="max-w-lg mx-auto">
            <textarea
              placeholder="e.g. When a patient is admitted to the emergency department and their status changes to active..."
              className="w-full bg-surface-container-lowest border border-outline-variant/30 focus:border-primary text-on-surface font-body text-sm p-3 outline-none transition-colors resize-none min-h-[80px] mb-3"
            />
            <button
              type="button"
              className="px-4 py-1.5 bg-primary/10 text-primary border border-primary/20 font-label text-[10px] uppercase tracking-widest hover:bg-primary/20 transition-colors flex items-center gap-1.5 mx-auto"
            >
              <Icon name="auto_awesome" size={14} /> Generate
            </button>
          </div>
        </div>
      )}

      {/* ── Actions — always visible regardless of tab ── */}
      <div className="flex flex-col gap-3 mt-4 border-t border-outline-variant/15 pt-6">
        <div className="flex justify-between items-center">
          <h4 className="font-headline text-[length:var(--text-title-sm)] font-bold text-on-surface">
            Actions
          </h4>
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowActionPicker(!showActionPicker)}
              className="bg-surface-container-high px-3 py-1.5 font-label text-[10px] uppercase tracking-widest text-on-surface hover:bg-surface-dim transition-colors flex items-center gap-1"
            >
              <Icon name="add" size={14} /> Add Action
            </button>
            {showActionPicker && (
              <div className="absolute top-full right-0 mt-1 bg-surface-container-lowest border border-outline-variant/30 shadow-lg z-30 flex flex-col w-48">
                {actionLibrary.map((item) => (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() => handleAddAction(item.type, item.icon, item.label)}
                    className="flex items-center gap-2 py-2 px-3 text-left hover:bg-surface-container-low transition-colors"
                  >
                    <Icon name={item.icon} size={14} className="text-on-surface-variant" />
                    <span className="font-label text-xs">{item.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {actions.length > 0 ? (
          <div className="flex flex-col gap-4">
            {actions.map((action) => (
              <div key={action.id} className="bg-surface-container-low p-4 border border-outline-variant/15 relative">
                <div className="absolute left-0 top-0 bottom-0 w-1 bg-secondary" />
                {/* Action header */}
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Icon name={action.icon} size={16} className="text-secondary" />
                    <span className="font-label text-xs font-bold uppercase tracking-widest text-on-surface">{action.label}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeAction(action.id)}
                    className="text-on-surface-variant hover:text-error transition-colors p-0.5"
                  >
                    <Icon name="delete" size={14} />
                  </button>
                </div>

                {/* ── Apply Rule ── */}
                {action.type === "apply_rule" && (
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-col gap-1">
                      <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">Rule Name</label>
                      <input type="text" value={action.ruleName ?? ""} onChange={(e) => updateAction(action.id, { ruleName: e.target.value })}
                        placeholder="e.g. ValidatePremiumStatus"
                        className="bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors" />
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="font-label text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Conditions</span>
                      <button type="button" onClick={() => addRuleCondition(action.id)}
                        className="font-label text-[10px] uppercase tracking-widest text-primary flex items-center gap-1">
                        <Icon name="add" size={14} /> Add Rule
                      </button>
                    </div>
                    {(action.ruleConditions ?? []).map((cond, ci) => (
                      <div key={cond.id} className="flex gap-3 items-center overflow-hidden">
                        <span className={`font-label text-[10px] uppercase tracking-widest text-on-surface-variant w-5 shrink-0 ${ci > 0 ? "opacity-0" : ""}`}>IF</span>
                        <select value={cond.field} onChange={(e) => updateRuleCondition(action.id, cond.id, "field", e.target.value)}
                          className="flex-1 min-w-0 bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary py-1.5 px-2 font-body text-sm outline-none">
                          <option value="">Field…</option>
                          <option value="encounter_type">encounter_type</option>
                          <option value="patient_status">patient_status</option>
                          <option value="claim_status">claim_status</option>
                          <option value="context.tier">context.tier</option>
                        </select>
                        <select value={cond.operator} onChange={(e) => updateRuleCondition(action.id, cond.id, "operator", e.target.value)}
                          className="flex-1 min-w-0 bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary py-1.5 px-2 font-body text-sm outline-none">
                          {ruleOperatorOptions.map((op) => <option key={op} value={op}>{op}</option>)}
                        </select>
                        <input type="text" value={cond.value} onChange={(e) => updateRuleCondition(action.id, cond.id, "value", e.target.value)}
                          placeholder="Value"
                          className="flex-1 min-w-0 bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary py-1.5 px-2 font-body text-sm outline-none" />
                        <button type="button" onClick={() => removeRuleCondition(action.id, cond.id)}
                          className="text-on-surface-variant hover:text-error p-1 shrink-0"><Icon name="delete" size={14} /></button>
                      </div>
                    ))}
                  </div>
                )}

                {/* ── Update Query ── */}
                {action.type === "update_query" && (
                  <div className="flex flex-col gap-1">
                    <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">SQL Query</label>
                    <textarea value={action.query ?? ""} onChange={(e) => updateAction(action.id, { query: e.target.value })}
                      placeholder="UPDATE patients SET status = 'admitted' WHERE id = :patient_id" rows={3}
                      className="bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary text-on-surface font-mono text-sm p-2 outline-none transition-colors resize-none" />
                  </div>
                )}

                {/* ── Trigger Event ── */}
                {action.type === "trigger_event" && (
                  <div className="flex flex-col gap-1">
                    <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">Select Event</label>
                    <select value={action.eventName ?? ""} onChange={(e) => updateAction(action.id, { eventName: e.target.value })}
                      className="bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors">
                      <option value="">Choose an event…</option>
                      {creationEvents.map((ev) => <option key={ev.id} value={ev.name}>{ev.name}</option>)}
                    </select>
                  </div>
                )}

                {/* ── Execute Python ── */}
                {action.type === "execute_python" && (
                  <div className="flex flex-col gap-1">
                    <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">Python Code</label>
                    <textarea value={action.pythonCode ?? ""} onChange={(e) => updateAction(action.id, { pythonCode: e.target.value })}
                      placeholder={"def handler(event):\n    return process(event.data)"} rows={4}
                      className="bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary text-on-surface font-mono text-sm p-2 outline-none transition-colors resize-none" />
                  </div>
                )}

                {/* ── Call Webhook ── */}
                {action.type === "call_webhook" && (
                  <div className="flex flex-col gap-3">
                    <div className="grid grid-cols-3 gap-3">
                      <div className="col-span-2 flex flex-col gap-1">
                        <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">Webhook URL</label>
                        <input type="text" value={action.webhookUrl ?? ""} onChange={(e) => updateAction(action.id, { webhookUrl: e.target.value })}
                          placeholder="https://api.example.com/webhook"
                          className="bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors" />
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">Method</label>
                        <select value={action.webhookMethod ?? "POST"} onChange={(e) => updateAction(action.id, { webhookMethod: e.target.value })}
                          className="bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors">
                          <option value="POST">POST</option><option value="PUT">PUT</option><option value="PATCH">PATCH</option><option value="DELETE">DELETE</option>
                        </select>
                      </div>
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">Request Body (JSON)</label>
                      <textarea value={action.webhookBody ?? ""} onChange={(e) => updateAction(action.id, { webhookBody: e.target.value })}
                        placeholder={'{\n  "event": "{{event.name}}"\n}'} rows={3}
                        className="bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary text-on-surface font-mono text-sm p-2 outline-none transition-colors resize-none" />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="border-2 border-dashed border-outline-variant/30 p-6 text-center">
            <p className="font-body text-sm text-on-surface-variant">
              No actions defined. Click &quot;Add Action&quot; to attach actions to this event.
            </p>
          </div>
        )}
      </div>

      </div>{/* close p-6 body */}
    </div>
  );
}

// ── Main Page ───────────────────────────────────────────────────────────────

export default function EventsActionsPage() {
  const router = useRouter();
  // Events state
  const events = useModelCreationStore((s) => s.events);
  const selectedEventId = useModelCreationStore((s) => s.selectedEventId);
  const addEvent = useModelCreationStore((s) => s.addEvent);
  const removeEvent = useModelCreationStore((s) => s.removeEvent);
  const selectEvent = useModelCreationStore((s) => s.selectEvent);
  const saveDraft = useModelCreationStore((s) => s.saveDraft);
  const reset = useModelCreationStore((s) => s.reset);

  const selectedEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) ?? null,
    [events, selectedEventId]
  );

  const handleAddEvent = useCallback(() => {
    addEvent();
  }, [addEvent]);

  const handleRemoveEvent = useCallback(
    (id: string) => {
      removeEvent(id);
    },
    [removeEvent]
  );

  const handleResetToStart = useCallback(() => {
    reset();
    router.push("/models/domain-models/entities?mode=new");
  }, [reset, router]);

  const handleSaveDraft = useCallback(() => {
    saveDraft();
    handleResetToStart();
  }, [saveDraft, handleResetToStart]);

  return (
    <div className="flex flex-col h-[calc(100vh-var(--topbar-height))] overflow-hidden -mx-[var(--content-padding)] -mb-[var(--content-padding)]">
      {/* Compact stepper bar */}
      <div className="shrink-0 flex items-center justify-between gap-3 pr-3">
        <CreationStepper currentStep={2} />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSaveDraft}
            className="px-3 py-1.5 border border-outline-variant/30 text-on-surface font-label font-bold text-[10px] uppercase tracking-widest hover:bg-surface-container-low transition-colors"
          >
            Save
          </button>
          <button
            type="button"
            onClick={handleResetToStart}
            className="px-3 py-1.5 border border-outline-variant/30 text-on-surface-variant font-label font-bold text-[10px] uppercase tracking-widest hover:bg-surface-container-low transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>

      {/* Left-right split */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left panel: Events only */}
        <aside className="w-64 border-r border-outline-variant/15 bg-surface-container-lowest flex flex-col overflow-y-auto shrink-0">
          <div className="p-4 border-b border-outline-variant/15 sticky top-0 bg-surface-container-lowest z-10">
            <h2 className="font-headline text-base font-bold mb-3 text-on-surface">Events</h2>
            <button
              type="button"
              onClick={handleAddEvent}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-primary/10 text-primary hover:bg-primary/20 transition-colors border border-primary/20 font-label text-xs uppercase tracking-wider"
            >
              <Icon name="add" size={16} /> Add Event
            </button>
          </div>

          <div className="flex flex-col p-3 gap-1.5">
            {events.map((event) => {
              const isActive = event.id === selectedEventId;
              return (
                <div
                  key={event.id}
                  onClick={() => selectEvent(event.id)}
                  className={`flex items-start gap-2 p-3 cursor-pointer relative transition-colors border ${
                    isActive ? "border-primary/40 bg-primary/5" : "border-outline-variant/20 hover:bg-surface-container-low"
                  }`}
                >
                  {isActive && <div className="absolute left-0 top-0 bottom-0 w-0.5 bg-primary" />}
                  <div className="flex-1 min-w-0">
                    <div className="font-mono text-xs font-semibold text-on-surface truncate">
                      {event.name}
                    </div>
                    {event.description && (
                      <p className="font-body text-[9px] text-gray-400 line-clamp-1 mt-1">
                        {event.description}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); handleRemoveEvent(event.id); }}
                    className="text-gray-300 hover:text-red-400 transition-colors p-0.5 shrink-0"
                  >
                    <Icon name="close" size={12} />
                  </button>
                </div>
              );
            })}
            {events.length === 0 && (
              <div className="py-6 text-center">
                <Icon name="bolt" size={24} className="text-on-surface-variant/30 mb-2 mx-auto" />
                <p className="font-body text-xs text-on-surface-variant">No events yet</p>
              </div>
            )}
          </div>
        </aside>

        {/* Right panel: Event editor (includes actions inline) */}
        <div className="flex-1 overflow-auto bg-[#FAFAFC]">
          {selectedEvent ? (
            <div className="p-8 md:p-12 max-w-5xl mx-auto w-full">
              <EventEditor event={selectedEvent} />
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center h-full">
              <div className="text-center">
                <Icon name="bolt" size={56} className="text-on-surface-variant/20 mb-4 mx-auto" />
                <p className="font-body text-base text-on-surface-variant mb-1">No event selected</p>
                <p className="font-body text-xs text-on-surface-variant/60 mb-4">Click an event in the sidebar or add a new one</p>
                <button
                  type="button"
                  onClick={handleAddEvent}
                  className="px-5 py-2 bg-primary text-on-primary font-label text-xs uppercase tracking-wider"
                >
                  + Add Event
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
