"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { CreationStepper } from "@/components/domain-modeler/creation-stepper";
import { useModelCreationStore, type ActionStep, type RuleCondition } from "@/stores/model-creation-store";

const actionLibrary = [
  { type: "apply_rule", icon: "rule", label: "Apply Rule" },
  { type: "update_query", icon: "database", label: "Update Query" },
  { type: "trigger_event", icon: "notifications_active", label: "Trigger Event" },
  { type: "execute_python", icon: "code", label: "Execute Python" },
  { type: "call_webhook", icon: "webhook", label: "Call Webhook" },
];

const operatorOptions = ["EQUALS", "NOT EQUALS", "CONTAINS", "GREATER THAN", "LESS THAN", "IN", "NOT IN"];

// ── Type-specific config component ──────────────────────────────────────────

function StepConfig({ step, index }: { step: ActionStep; index: number }) {
  const updateAction = useModelCreationStore((s) => s.updateAction);
  const removeAction = useModelCreationStore((s) => s.removeAction);
  const addRuleCondition = useModelCreationStore((s) => s.addRuleCondition);
  const updateRuleCondition = useModelCreationStore((s) => s.updateRuleCondition);
  const removeRuleCondition = useModelCreationStore((s) => s.removeRuleCondition);
  const addWebhookHeader = useModelCreationStore((s) => s.addWebhookHeader);
  const updateWebhookHeader = useModelCreationStore((s) => s.updateWebhookHeader);
  const removeWebhookHeader = useModelCreationStore((s) => s.removeWebhookHeader);
  const creationEvents = useModelCreationStore((s) => s.events);
  const entityNames = creationEvents.map((e) => e.name);

  return (
    <div className="relative z-10 flex gap-6">
      <div className="w-12 h-12 shrink-0 bg-surface-container-lowest border border-outline-variant/30 flex items-center justify-center shadow-brutalist">
        <Icon name={step.icon} size={20} className="text-secondary" />
      </div>
      <div className="flex-1 min-w-0 bg-surface-container-lowest p-6 border border-outline-variant/15 hover:border-outline-variant/40 transition-colors overflow-hidden">
        <div className="flex justify-between items-start mb-4">
          <div className="flex items-center gap-3">
            <span className="font-label text-[10px] font-bold bg-surface-container-high px-2 py-1 text-on-surface-variant uppercase tracking-wider">Step {index + 1}</span>
            <h3 className="font-bold text-[length:var(--text-body-md)]">{step.label}</h3>
          </div>
          <button type="button" onClick={() => removeAction(step.id)} className="text-on-surface-variant hover:text-error transition-colors">
            <Icon name="delete" size={18} />
          </button>
        </div>

        {/* ── Apply Rule: trigger conditions builder ── */}
        {step.type === "apply_rule" && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1 mb-2">
              <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">Rule Name</label>
              <input type="text" value={step.ruleName ?? ""} onChange={(e) => updateAction(step.id, { ruleName: e.target.value })}
                placeholder="e.g. ValidatePremiumStatus"
                className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors" />
            </div>
            <div className="flex justify-between items-center">
              <span className="font-label text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Conditions</span>
              <button type="button" onClick={() => addRuleCondition(step.id)}
                className="font-label text-[10px] uppercase tracking-widest text-primary flex items-center gap-1">
                <Icon name="add" size={14} /> Add Rule
              </button>
            </div>
            {(step.ruleConditions ?? []).length > 0 && (
              <div className="bg-surface-container-low p-4 border border-outline-variant/15 relative flex flex-col gap-3">
                <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary" />
                {(step.ruleConditions ?? []).map((cond, ci) => (
                  <div key={cond.id}>
                    {ci > 0 && (
                      <div className="flex items-center gap-4 my-2">
                        <div className="h-px bg-outline-variant flex-1" />
                        <span className="bg-surface-container-high px-2 py-0.5 font-label text-[10px] uppercase tracking-widest text-on-surface">AND</span>
                        <div className="h-px bg-outline-variant flex-1" />
                      </div>
                    )}
                    <div className="flex gap-3 items-center overflow-hidden">
                      <span className={`font-label text-[10px] uppercase tracking-widest text-on-surface-variant w-5 shrink-0 ${ci > 0 ? "opacity-0" : ""}`}>IF</span>
                      <select value={cond.field} onChange={(e) => updateRuleCondition(step.id, cond.id, "field", e.target.value)}
                        className="flex-1 min-w-0 bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary py-1.5 px-2 font-body text-sm outline-none">
                        <option value="">Field…</option>
                        <option value="encounter_type">encounter_type</option><option value="patient_status">patient_status</option>
                        <option value="claim_status">claim_status</option><option value="context.tier">context.tier</option>
                      </select>
                      <select value={cond.operator} onChange={(e) => updateRuleCondition(step.id, cond.id, "operator", e.target.value)}
                        className="flex-1 min-w-0 bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary py-1.5 px-2 font-body text-sm outline-none">
                        {operatorOptions.map((op) => <option key={op} value={op}>{op}</option>)}
                      </select>
                      <input type="text" value={cond.value} onChange={(e) => updateRuleCondition(step.id, cond.id, "value", e.target.value)}
                        placeholder="Value"
                        className="flex-1 min-w-0 bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary py-1.5 px-2 font-body text-sm outline-none" />
                      <button type="button" onClick={() => removeRuleCondition(step.id, cond.id)} className="text-on-surface-variant hover:text-error p-1 shrink-0">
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
        {step.type === "update_query" && (
          <div className="flex flex-col gap-1">
            <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">SQL Query</label>
            <textarea value={step.query ?? ""} onChange={(e) => updateAction(step.id, { query: e.target.value })}
              placeholder="UPDATE patients SET status = 'admitted' WHERE id = :patient_id" rows={3}
              className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-mono text-sm p-2 outline-none transition-colors resize-none" />
          </div>
        )}

        {/* ── Trigger Event: select from current model events ── */}
        {step.type === "trigger_event" && (
          <div className="flex flex-col gap-1">
            <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">Select Event</label>
            <select value={step.eventName ?? ""} onChange={(e) => updateAction(step.id, { eventName: e.target.value })}
              className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors">
              <option value="">Choose an event…</option>
              {creationEvents.map((ev) => <option key={ev.id} value={ev.name}>{ev.name}</option>)}
            </select>
            {creationEvents.length === 0 && (
              <p className="font-label text-[10px] text-on-surface-variant mt-1">No events defined yet. Go back to Events step to create some.</p>
            )}
          </div>
        )}

        {/* ── Execute Python ── */}
        {step.type === "execute_python" && (
          <div className="flex flex-col gap-1">
            <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">Python Code</label>
            <textarea value={step.pythonCode ?? ""} onChange={(e) => updateAction(step.id, { pythonCode: e.target.value })}
              placeholder={"def handler(event):\n    return process(event.data)"} rows={4}
              className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-mono text-sm p-2 outline-none transition-colors resize-none" />
          </div>
        )}

        {/* ── Call Webhook: full config ── */}
        {step.type === "call_webhook" && (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-3 gap-4">
              <div className="col-span-2 flex flex-col gap-1">
                <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">Webhook URL *</label>
                <input type="text" value={step.webhookUrl ?? ""} onChange={(e) => updateAction(step.id, { webhookUrl: e.target.value })}
                  placeholder="https://api.example.com/webhook"
                  className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">Method *</label>
                <select value={step.webhookMethod ?? "POST"} onChange={(e) => updateAction(step.id, { webhookMethod: e.target.value })}
                  className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors">
                  <option value="POST">POST</option><option value="PUT">PUT</option><option value="PATCH">PATCH</option><option value="DELETE">DELETE</option>
                </select>
              </div>
            </div>

            {/* Auth */}
            <div className="grid grid-cols-2 gap-4">
              <div className="flex flex-col gap-1">
                <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">Authentication</label>
                <select value={step.webhookAuthType ?? "none"} onChange={(e) => updateAction(step.id, { webhookAuthType: e.target.value as any })}
                  className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors">
                  <option value="none">None</option><option value="bearer">Bearer Token</option><option value="basic">Basic Auth</option><option value="api_key">API Key</option>
                </select>
              </div>
              {step.webhookAuthType && step.webhookAuthType !== "none" && (
                <div className="flex flex-col gap-1">
                  <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
                    {step.webhookAuthType === "bearer" ? "Token" : step.webhookAuthType === "basic" ? "Username:Password" : "API Key"}
                  </label>
                  <input type="text" value={step.webhookAuthValue ?? ""} onChange={(e) => updateAction(step.id, { webhookAuthValue: e.target.value })}
                    placeholder={step.webhookAuthType === "bearer" ? "eyJhbGci..." : step.webhookAuthType === "basic" ? "user:pass" : "x-api-key-value"}
                    className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-mono text-sm p-2 outline-none transition-colors" />
                </div>
              )}
            </div>

            {/* Headers */}
            <div className="flex flex-col gap-2">
              <div className="flex justify-between items-center">
                <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">Custom Headers</label>
                <button type="button" onClick={() => addWebhookHeader(step.id)}
                  className="font-label text-[10px] uppercase tracking-widest text-primary flex items-center gap-1">
                  <Icon name="add" size={14} /> Add Header
                </button>
              </div>
              {(step.webhookHeaders ?? []).map((h, i) => (
                <div key={i} className="flex gap-3 items-center overflow-hidden">
                  <input type="text" value={h.key} onChange={(e) => updateWebhookHeader(step.id, i, e.target.value, h.value)}
                    placeholder="Header name" className="flex-1 min-w-0 bg-surface-container-low border-0 border-b border-outline focus:border-primary text-on-surface font-body text-sm p-1.5 outline-none" />
                  <input type="text" value={h.value} onChange={(e) => updateWebhookHeader(step.id, i, h.key, e.target.value)}
                    placeholder="Header value" className="flex-1 min-w-0 bg-surface-container-low border-0 border-b border-outline focus:border-primary text-on-surface font-body text-sm p-1.5 outline-none" />
                  <button type="button" onClick={() => removeWebhookHeader(step.id, i)} className="text-on-surface-variant hover:text-error p-1 shrink-0">
                    <Icon name="delete" size={16} />
                  </button>
                </div>
              ))}
            </div>

            {/* Body */}
            <div className="flex flex-col gap-1">
              <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">Request Body (JSON)</label>
              <textarea value={step.webhookBody ?? ""} onChange={(e) => updateAction(step.id, { webhookBody: e.target.value })}
                placeholder={'{\n  "event": "{{event.name}}",\n  "data": "{{event.payload}}"\n}'} rows={4}
                className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-mono text-sm p-2 outline-none transition-colors resize-none" />
            </div>

            {/* Timeout & Retries */}
            <div className="grid grid-cols-2 gap-4">
              <div className="flex flex-col gap-1">
                <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">Timeout (seconds)</label>
                <input type="number" value={step.webhookTimeout ?? 30} onChange={(e) => updateAction(step.id, { webhookTimeout: Number(e.target.value) })}
                  className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">Retries</label>
                <input type="number" value={step.webhookRetries ?? 3} min={0} max={10}
                  onChange={(e) => updateAction(step.id, { webhookRetries: Number(e.target.value) })}
                  className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors" />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Main Page ───────────────────────────────────────────────────────────────

export default function ActionsPage() {
  const searchParams = useSearchParams();
  const isNewMode = searchParams.get("mode") === "new";
  const isEditMode = searchParams.get("mode") === "edit";
  const isWizardMode = isNewMode || isEditMode;

  const actions = useModelCreationStore((s) => s.actions);
  const addAction = useModelCreationStore((s) => s.addAction);
  const [actionSearch, setActionSearch] = useState("");

  const filteredLibrary = actionSearch
    ? actionLibrary.filter((a) => a.label.toLowerCase().includes(actionSearch.toLowerCase()))
    : actionLibrary;

  return (
    <div className="p-[var(--content-padding)]">
      {isWizardMode && <CreationStepper currentStep={3} />}

      <header className="border-b border-outline-variant/15 pb-6 mb-8">
        <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-2">Define Actions</h1>
        <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant max-w-2xl">
          Construct the execution sequence. Add discrete steps to process the incoming event data.
        </p>
      </header>

      <div className="grid grid-cols-12 gap-8">
        {/* Left: Execution Sequence */}
        <div className="col-span-12 lg:col-span-8 min-w-0 flex flex-col gap-6">
          <h2 className="font-label text-[length:var(--text-label-sm)] font-bold uppercase tracking-widest text-on-surface-variant border-b border-outline-variant/15 pb-2">
            Execution Sequence
          </h2>
          <div className="flex flex-col gap-4 relative">
            {actions.length > 1 && <div className="absolute left-6 top-8 bottom-8 w-[2px] bg-outline-variant/20 z-0" />}
            {actions.map((step, index) => (
              <StepConfig key={step.id} step={step} index={index} />
            ))}
            <div className="relative z-10 flex gap-6 mt-2">
              <div className="w-12 h-12 shrink-0 bg-surface-container border border-outline-variant/30 border-dashed flex items-center justify-center text-on-surface-variant">
                <Icon name="add" size={20} />
              </div>
              <div className="flex-1 border-2 border-dashed border-outline-variant/30 p-6 flex items-center justify-center bg-surface-container-lowest/50">
                <span className="font-body text-[length:var(--text-body-md)] text-on-surface-variant">
                  Select an action from the library to add →
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Action Library */}
        <div className="col-span-12 lg:col-span-4">
          <div className="lg:sticky lg:top-4 flex flex-col gap-6">
          <h2 className="font-label text-[length:var(--text-label-sm)] font-bold uppercase tracking-widest text-on-surface-variant border-b border-outline-variant/15 pb-2">
            Action Library
          </h2>
          <div className="bg-surface-container-lowest p-6 shadow-brutalist border border-outline-variant/15">
            <div className="relative mb-6">
              <Icon name="search" size={18} className="absolute left-0 top-1/2 -translate-y-1/2 text-on-surface-variant" />
              <input type="text" value={actionSearch} onChange={(e) => setActionSearch(e.target.value)}
                placeholder="Filter actions…"
                className="w-full bg-transparent border-b-2 border-outline-variant/30 focus:border-primary pl-7 py-2 text-sm font-body outline-none transition-colors" />
            </div>
            <div className="flex flex-col gap-3">
              {filteredLibrary.map((action) => (
                <button key={action.type} type="button"
                  onClick={() => addAction(action.type, action.icon, action.label)}
                  className="flex items-center gap-4 p-3 bg-surface-container-low border border-outline-variant/20 hover:border-primary hover:shadow-brutalist cursor-pointer transition-all text-left w-full">
                  <Icon name={action.icon} size={20} className="text-on-surface-variant shrink-0" />
                  <span className="font-bold text-[length:var(--text-body-md)] truncate">{action.label}</span>
                  <Icon name="drag_indicator" size={16} className="ml-auto text-on-surface-variant shrink-0" />
                </button>
              ))}
            </div>
          </div>
          </div>
        </div>
      </div>
    </div>
  );
}
