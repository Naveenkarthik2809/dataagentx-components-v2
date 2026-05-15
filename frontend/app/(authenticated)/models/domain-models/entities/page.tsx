"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { SourceTableCard } from "@/components/domain-modeler/source-table-card";
import { SemanticModelCard } from "@/components/domain-modeler/semantic-model-card";
import { useDomainModelerStore } from "@/stores/domain-modeler-store";
import type { SourceTable } from "@/lib/mock/generators/domain-models";
import { useSearchParams, useRouter } from "next/navigation";
import {
  useModelCreationStore,
  type CreationEvent,
} from "@/stores/model-creation-store";
import { useSemanticModelStore } from "@/stores/semantic-model-store";
import { apiClient } from "@/lib/api/client";
import { toast } from "sonner";
import {
  classificationOptions,
  operatorOptions,
  actionLibrary,
  ruleOperatorOptions,
} from "@/lib/domain-modeler/constants";

// ── EventEditor ──────────────────────────────────────────────────────────────

function EventEditor({ event, fieldsByEntity, entityNames, onSave, saving }: { event: CreationEvent; fieldsByEntity: Record<string, string[]>; entityNames: string[]; onSave: () => void; saving: boolean }) {
  const updateEvent = useModelCreationStore((s) => s.updateEvent);
  const addTrigger = useModelCreationStore((s) => s.addTriggerToEvent);
  const updateTrigger = useModelCreationStore((s) => s.updateTrigger);
  const removeTrigger = useModelCreationStore((s) => s.removeTrigger);

  // Auto-resolve entity for trigger rows that were saved before entity was stored,
  // or restored from edit mode without entity. Runs whenever fieldsByEntity is populated.
  useEffect(() => {
    if (Object.keys(fieldsByEntity).length === 0) return;
    event.triggers.forEach((row) => {
      if (row.entity || !row.field) return;
      // Find the first entity whose columns include this field
      const matchedEntity = Object.entries(fieldsByEntity).find(
        ([, cols]) => cols.includes(row.field),
      );
      if (matchedEntity) {
        updateTrigger(event.id, row.id, "entity", matchedEntity[0]);
      }
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fieldsByEntity]);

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
    [addAction],
  );

  return (
    <div className="bg-surface-container-lowest border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.15)]">
      <div className="p-6">
        <h3 className="font-headline font-bold text-[length:var(--text-headline-sm)] text-on-surface mb-4">
          Edit Event
        </h3>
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
              onChange={(e) => updateEvent(event.id, { classification: e.target.value })}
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
              onChange={(e) => updateEvent(event.id, { description: e.target.value })}
              rows={3}
              className="bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-body text-sm p-2 outline-none transition-colors resize-none"
            />
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end border-t border-b border-outline-variant/15 px-4">
        {(
          [
            { key: "visual" as const, label: "Visual Editor", icon: "tune" },
            { key: "sql" as const, label: "SQL Editor", icon: "code" },
            { key: "ai" as const, label: "AI Assistant", icon: "auto_awesome" },
          ] as const
        ).map((tab) => (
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
                          onChange={(e) => updateTrigger(event.id, row.id, "entity", e.target.value)}
                          className="w-full bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary py-1.5 px-2 font-body text-on-surface text-sm outline-none"
                        >
                          <option value="">Entity…</option>
                          {row.entity && !entityNames.includes(row.entity) && (
                            <option key={row.entity} value={row.entity}>{row.entity}</option>
                          )}
                          {entityNames.map((name) => (
                            <option key={name} value={name}>{name}</option>
                          ))}
                        </select>
                        <select
                          value={row.field}
                          onChange={(e) => updateTrigger(event.id, row.id, "field", e.target.value)}
                          className="w-full bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary py-1.5 px-2 font-body text-on-surface text-sm outline-none"
                        >
                          <option value="">Field…</option>
                          {row.field && !(fieldsByEntity[row.entity] ?? []).includes(row.field) && (
                            <option key={row.field} value={row.field}>{row.field}</option>
                          )}
                          {(fieldsByEntity[row.entity] ?? []).map((f) => (
                            <option key={f} value={f}>{f}</option>
                          ))}
                        </select>
                        <select
                          value={row.operator}
                          onChange={(e) => updateTrigger(event.id, row.id, "operator", e.target.value)}
                          className="w-full bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary py-1.5 px-2 font-body text-on-surface text-sm outline-none"
                        >
                          {operatorOptions.map((op) => (
                            <option key={op} value={op}>{op}</option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={row.value}
                          onChange={(e) => updateTrigger(event.id, row.id, "value", e.target.value)}
                          placeholder="Value…"
                          className="w-full bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary py-1.5 px-2 font-body text-on-surface text-sm outline-none"
                        />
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
                            {Object.values(fieldsByEntity).flat().filter((f, i, arr) => arr.indexOf(f) === i).map((f) => (
                              <option key={f} value={f}>{f}</option>
                            ))}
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

                  {action.type === "update_query" && (
                    <div className="flex flex-col gap-1">
                      <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">SQL Query</label>
                      <textarea value={action.query ?? ""} onChange={(e) => updateAction(action.id, { query: e.target.value })}
                        placeholder="UPDATE patients SET status = 'admitted' WHERE id = :patient_id" rows={3}
                        className="bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary text-on-surface font-mono text-sm p-2 outline-none transition-colors resize-none" />
                    </div>
                  )}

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

                  {action.type === "execute_python" && (
                    <div className="flex flex-col gap-1">
                      <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">Python Code</label>
                      <textarea value={action.pythonCode ?? ""} onChange={(e) => updateAction(action.id, { pythonCode: e.target.value })}
                        placeholder={"def handler(event):\n    return process(event.data)"} rows={4}
                        className="bg-surface-container-lowest border-0 border-b-2 border-outline focus:border-primary text-on-surface font-mono text-sm p-2 outline-none transition-colors resize-none" />
                    </div>
                  )}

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
      </div>

      {/* Save button at the bottom of the form */}
      <div className="flex justify-end px-6 py-4 border-t border-outline-variant/15">
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          className="px-6 py-2.5 bg-primary text-on-primary font-label font-bold text-[10px] uppercase tracking-widest shadow-[3px_3px_0px_0px_rgba(196,197,216,0.4)] hover:shadow-none hover:translate-x-0.5 hover:translate-y-0.5 transition-all flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Icon name={saving ? "sync" : "save"} size={14} className={saving ? "animate-spin" : ""} />
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
    </div>
  );
}

// ── Main Page ────────────────────────────────────────────────────────────────

export default function EntitiesPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const isNewModel = searchParams.get("mode") === "new";
  const isEditModel = searchParams.get("mode") === "edit";
  const isWizardMode = isNewModel || isEditModel;

  const allModels = useDomainModelerStore((s) => s.data);
  const removeSourceTableFromModel = useDomainModelerStore((s) => s.removeSourceTableFromModel);

  // Creation store
  const creationStore = useModelCreationStore();
  const storeModelName = useModelCreationStore((s) => s.modelName);
  const storeTableIds = useModelCreationStore((s) => s.selectedTableIds);
  const setSelectedTableIds = useModelCreationStore((s) => s.setSelectedTableIds);
  const setSelectedTableNames = useModelCreationStore((s) => s.setSelectedTableNames);

  const [tableSearch, setTableSearch] = useState("");
  const [localTableIds, setLocalTableIds] = useState<Set<string>>(new Set());
  const [selectedSemanticModelId, setSelectedSemanticModelId] = useState<string | null>(null);

  const selectedTableIds = isWizardMode ? storeTableIds : localTableIds;
  const modelName = isWizardMode ? storeModelName : "New Domain Model";

  const creationActive = useModelCreationStore((s) => s.active);
  const creationMode = useModelCreationStore((s) => s.mode);
  useEffect(() => {
    if (isNewModel && !creationActive) {
      creationStore.startCreation();
    }
  }, [isNewModel, creationActive, creationStore]);

  // In edit mode, load full semantic model metadata for all linked models
  // so fieldsByEntity is populated without requiring re-selection.
  const { loadModelForEdit: loadSemanticForEdit } = useSemanticModelStore.getState
    ? { loadModelForEdit: useSemanticModelStore.getState().loadModelForEdit }
    : { loadModelForEdit: null };
  useEffect(() => {
    if (!isEditModel || creationMode !== "edit") return;
    const semanticIds = semanticModels.map((m) => m.id);
    semanticIds.forEach((smId) => {
      useSemanticModelStore.getState().loadModelForEdit(smId);
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEditModel, creationMode]);

  const activeModel = allModels[0] ?? null;

  // Semantic models
  const semanticModels = useSemanticModelStore((s) => s.data);
  const deployedSemanticModels = useMemo(
    () => semanticModels.filter((m) => m.status === "active"),
    [semanticModels],
  );

  const selectedSemanticModel = useMemo(
    () => deployedSemanticModels.find((m) => m.id === selectedSemanticModelId) ?? null,
    [deployedSemanticModels, selectedSemanticModelId],
  );

  // Fetch real tables from the backend when a semantic model is selected
  const [semanticModelTables, setSemanticModelTables] = useState<
    { id: string; schema: string; name: string; columns: number; columnNames: string[] }[]
  >([]);
  const [loadingTables, setLoadingTables] = useState(false);

  useEffect(() => {
    if (!selectedSemanticModel) {
      setSemanticModelTables([]);
      return;
    }
    let cancelled = false;
    setLoadingTables(true);
    apiClient
      .get<{ tables?: { name: string; schema_name?: string; columns?: { name: string }[] }[] }>(
        `/semantic-models/${selectedSemanticModel.id}`,
      )
      .then((res) => {
        if (cancelled) return;
        const raw = (res.data as Record<string, unknown>)?.tables;
        const tables = Array.isArray(raw) ? raw : [];
        setSemanticModelTables(
          tables.map((t: { name: string; schema_name?: string; columns?: { name: string }[] }, idx: number) => ({
            id: `sm-table-${selectedSemanticModel.id}-${idx}`,
            schema: t.schema_name ?? "public",
            name: t.name,
            columns: Array.isArray(t.columns) ? t.columns.length : 0,
            columnNames: Array.isArray(t.columns) ? t.columns.map((c: { name: string }) => c.name) : [],
          })),
        );
      })
      .catch(() => {
        if (!cancelled) setSemanticModelTables([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingTables(false);
      });
    return () => { cancelled = true; };
  }, [selectedSemanticModel]);

  const filteredSemanticTables = useMemo(() => {
    if (!tableSearch) return semanticModelTables;
    const q = tableSearch.toLowerCase();
    return semanticModelTables.filter(
      (t) => t.name.toLowerCase().includes(q) || t.schema.toLowerCase().includes(q),
    );
  }, [semanticModelTables, tableSearch]);

  const selectedTableKey = useMemo(() => Array.from(selectedTableIds).sort().join(","), [selectedTableIds]);

  useEffect(() => {
    if (!selectedSemanticModel || semanticModelTables.length === 0) return;
    const semanticTableIds = semanticModelTables.map((t) => t.id).sort();
    const semanticTableKey = semanticTableIds.join(",");
    if (semanticTableKey === selectedTableKey) return;
    if (isWizardMode) {
      setSelectedTableIds(semanticTableIds);
      setSelectedTableNames(semanticModelTables.map((t) => t.name));
    } else {
      setLocalTableIds(new Set(semanticTableIds));
    }
  }, [
    selectedSemanticModel,
    semanticModelTables,
    isWizardMode,
    selectedTableKey,
    setSelectedTableIds,
    setSelectedTableNames,
  ]);

  // Create a draft domain model in the backend once tables are selected from a semantic model.
  // This ensures the "Saved" timestamp works and the draft banner appears on the listing page.
  const backendId = useModelCreationStore((s) => s.backendId);
  const selectedTableNamesForCreate = useModelCreationStore((s) => s.selectedTableNames);
  useEffect(() => {
    if (!isWizardMode || backendId) return;
    if (selectedTableNamesForCreate.length === 0) return;
    useModelCreationStore.getState().createInBackend();
  }, [isWizardMode, backendId, selectedTableNamesForCreate]);

  const toggleTable = useCallback(
    (id: string) => {
      if (selectedSemanticModelId) return;
      if (isWizardMode) {
        creationStore.toggleTable(id);
      } else {
        setLocalTableIds((prev) => {
          const next = new Set(prev);
          if (next.has(id)) next.delete(id);
          else next.add(id);
          return next;
        });
      }
    },
    [isWizardMode, creationStore, selectedSemanticModelId],
  );

  // Events state
  const events = useModelCreationStore((s) => s.events);
  const selectedEventId = useModelCreationStore((s) => s.selectedEventId);
  const addEvent = useModelCreationStore((s) => s.addEvent);
  const removeEvent = useModelCreationStore((s) => s.removeEvent);
  const selectEvent = useModelCreationStore((s) => s.selectEvent);

  const selectedEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) ?? null,
    [events, selectedEventId],
  );

  // Build fieldsByEntity map from real table data (table name → column names).
  // In edit mode before a semantic model is re-selected, fall back to columns
  // from the semantic model store (loaded via `fetch()` in loadForEdit).
  const semanticModelTables_store = useSemanticModelStore((s) => s.modelTables);
  const fieldsByEntity = useMemo(() => {
    const map: Record<string, string[]> = {};
    // Primary: from the currently-selected semantic model's tables (wizard)
    for (const table of semanticModelTables) {
      map[table.name] = table.columnNames;
    }
    // Fallback in edit mode: columns from any loaded semantic model store tables
    if (Object.keys(map).length === 0) {
      for (const tables of Object.values(semanticModelTables_store)) {
        for (const table of tables) {
          if (!map[table.name]) {
            map[table.name] = table.columns ?? [];
          }
        }
      }
    }
    return map;
  }, [semanticModelTables, semanticModelTables_store]);

  // Entity names for trigger condition dropdowns:
  // prefer semantic model tables (loaded when model is selected), fall back to
  // the table names that were persisted when the model was created/loaded for edit.
  const storeTableNames = useModelCreationStore((s) => s.selectedTableNames);
  const derivedEntityNames = useMemo(
    () =>
      semanticModelTables.length > 0
        ? semanticModelTables.map((t) => t.name)
        : storeTableNames,
    [semanticModelTables, storeTableNames],
  );

  // Deploy state
  const mode = useModelCreationStore((s) => s.mode);
  const modelId = useModelCreationStore((s) => s.modelId);
  const deploy = useModelCreationStore((s) => s.deploy);
  const reset = useModelCreationStore((s) => s.reset);
  const setDeployVersion = useModelCreationStore((s) => s.setDeployVersion);
  const draftSavedAt = useModelCreationStore((s) => s.draftSavedAt);

  const handleSaveDraft = useCallback(async () => {
    await creationStore.saveDraft();
    toast.success("Draft saved!");
  }, [creationStore]);

  const isEdit = mode === "edit";
  const [showVersionPanel, setShowVersionPanel] = useState(false);
  const [version, setVersion] = useState("1.0.0");
  const panelRef = useRef<HTMLDivElement>(null);
  const versionInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!showVersionPanel) return;
    const handleOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setShowVersionPanel(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [showVersionPanel]);

  useEffect(() => {
    if (showVersionPanel && versionInputRef.current) {
      versionInputRef.current.focus();
      versionInputRef.current.select();
    }
  }, [showVersionPanel]);

  const handleConfirmDeploy = async () => {
    if (!version.trim()) return;
    // Prevent double-click / duplicate deploy
    if (useModelCreationStore.getState().saving) return;
    setDeployVersion(version.trim());
    const result = await deploy();
    if (!result.valid) {
      toast.error(result.message, { duration: 4000 });
      return;
    }

    // Create a version record after successful deploy
    const currentModelId = useModelCreationStore.getState().backendId;
    if (currentModelId) {
      const state = useModelCreationStore.getState();
      const snapshot = {
        entities: state.selectedTableNames.map((name) => ({ name })),
        events: state.events.map((e) => ({
          id: e.id,
          name: e.name,
          classification: e.classification,
          description: e.description,
          triggers: e.triggers,
        })),
        rules: [],
      };

      try {
        await apiClient.post("/versions", {
          model_id: currentModelId,
          model_type: "domain",
          version_number: version.trim(),
          description: isEdit ? `Saved version ${version.trim()}` : `Deployed version ${version.trim()}`,
          snapshot,
        });
      } catch {
        // Version creation is non-blocking — deploy already succeeded
      }
    }

    setShowVersionPanel(false);
    toast.success(isEdit ? `Model saved as ${version}!` : `Model deployed as ${version}!`);
    router.push("/models/domain-models");
  };

  const handleExit = () => {
    reset();
    router.push("/models/domain-models");
  };

  // Existing model source tables (view mode)
  const existingSourceTables: SourceTable[] = useMemo(() => {
    if (!activeModel) return [];
    return activeModel.entities.flatMap((e) => e.sourceTables);
  }, [activeModel]);

  const handleDeleteTable = useCallback(
    (tableId: string) => {
      if (!activeModel) return;
      removeSourceTableFromModel(activeModel.id, tableId);
    },
    [activeModel, removeSourceTableFromModel],
  );

  // ── VIEW MODE ─────────────────────────────────────────────────────────────
  if (!isWizardMode) {
    return (
      <div className="p-[var(--content-padding)]">
        <header className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6 border-b border-outline-variant/30 pb-6 mb-8">
          <div>
            <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-primary block mb-1">
              Domain Model Detail
            </span>
            <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface">
              {activeModel?.name ?? "Entity Map"}
            </h1>
          </div>
          <span className="bg-surface-container-high px-3 py-1.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant flex items-center gap-2">
            <Icon name="commit" size={16} />
            v{activeModel?.version ?? "1.0.0"}
          </span>
        </header>

        <div className="grid grid-cols-12 gap-8">
          <div className="col-span-12 xl:col-span-8 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface">Source Tables</h3>
              <button
                type="button"
                onClick={() => router.push("/models/domain-models/entities?mode=new")}
                className="flex items-center gap-1 bg-primary text-on-primary px-4 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest"
              >
                <Icon name="add" size={16} />
                Add Table
              </button>
            </div>
            <div className="bg-surface-container-lowest shadow-brutalist p-4 flex flex-col gap-3 border border-outline-variant/15">
              {existingSourceTables.map((table) => (
                <SourceTableCard key={table.id} table={table} onDelete={() => handleDeleteTable(table.id)} />
              ))}
              {existingSourceTables.length === 0 && (
                <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant py-8 text-center">
                  No source tables yet. Click &quot;Add Table&quot; to select from your connections.
                </p>
              )}
            </div>
          </div>
          <div className="col-span-12 xl:col-span-4 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface">Semantic Models</h3>
              <button type="button" className="flex items-center gap-1 border border-outline-variant text-on-surface px-4 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest hover:border-primary hover:text-primary transition-colors">
                <Icon name="link" size={16} />
                Link
              </button>
            </div>
            <div className="flex flex-col gap-3">
              {activeModel?.semanticModels.map((sm) => (
                <SemanticModelCard key={sm.id} model={sm} />
              ))}
              {(!activeModel || activeModel.semanticModels.length === 0) && (
                <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant py-8 text-center">No semantic models linked.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── WIZARD MODE (single screen: entities + events & actions) ──────────────
  return (
    <div className="flex flex-col h-[calc(100vh-var(--topbar-height))] overflow-hidden -mx-[var(--content-padding)] -mb-[var(--content-padding)]">
      {/* Header: model name + deploy/exit actions */}
      <div className="px-4 py-3 border-b border-outline-variant/15 bg-surface-container-lowest shrink-0 flex items-center gap-4">
        <div className="flex-1 min-w-0">
          <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">
            Model Name
          </label>
          <input
            type="text"
            value={modelName}
            onChange={(e) => creationStore.setModelName(e.target.value)}
            className="font-headline text-[length:var(--text-display-lg)] text-on-surface bg-transparent border-0 border-b-2 border-outline-variant focus:border-primary outline-none w-full max-w-2xl p-0 pb-1 transition-colors"
          />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {draftSavedAt && (
            <span className="font-label text-[9px] text-on-surface-variant whitespace-nowrap hidden sm:block">
              Saved {new Date(draftSavedAt).toLocaleTimeString()}
            </span>
          )}

          {/* Deploy button + version panel */}
          <div className="relative" ref={panelRef}>
            <button
              type="button"
              onClick={() => setShowVersionPanel((v) => !v)}
              className="px-3 py-1.5 bg-primary text-on-primary font-label font-bold text-[10px] uppercase tracking-widest shadow-brutalist flex items-center gap-1"
            >
              <Icon name={isEdit ? "save" : "rocket_launch"} size={12} />
              {isEdit ? "Save" : "Deploy"}
            </button>

            {showVersionPanel && (
              <div className="absolute top-full right-0 mt-1 z-50 bg-surface-container-lowest border border-outline-variant/30 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.4)] w-72">
                <div className="flex items-center justify-between px-4 py-2.5 border-b border-outline-variant/15 bg-surface-container-low">
                  <div className="flex items-center gap-2">
                    <Icon name={isEdit ? "save" : "rocket_launch"} size={14} className="text-primary" />
                    <span className="font-label text-[10px] uppercase tracking-widest font-bold text-on-surface">
                      {isEdit ? "Save Version" : "Deploy Model"}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowVersionPanel(false)}
                    className="text-on-surface-variant hover:text-on-surface transition-colors"
                  >
                    <Icon name="close" size={14} />
                  </button>
                </div>
                <div className="px-4 py-4 flex flex-col gap-3">
                  <div>
                    <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant block mb-1.5">
                      Version
                    </label>
                    <input
                      ref={versionInputRef}
                      type="text"
                      value={version}
                      onChange={(e) => setVersion(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleConfirmDeploy();
                        if (e.key === "Escape") setShowVersionPanel(false);
                      }}
                      placeholder="e.g. 1.0.0"
                      className="w-full bg-surface-container-low border-0 border-b-2 border-outline focus:border-primary text-on-surface font-mono text-sm px-2 py-1.5 outline-none transition-colors"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleConfirmDeploy}
                      disabled={!version.trim() || creationStore.saving}
                      className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-primary text-on-primary font-label text-[10px] uppercase tracking-widest font-bold shadow-[2px_2px_0px_0px_rgba(196,197,216,0.4)] hover:shadow-none hover:translate-x-0.5 hover:translate-y-0.5 transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:translate-x-0 disabled:translate-y-0"
                    >
                      <Icon name={isEdit ? "save" : "rocket_launch"} size={12} />
                      {isEdit ? "Save" : "Deploy"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowVersionPanel(false)}
                      className="px-3 py-2 border border-outline-variant/30 text-on-surface-variant font-label text-[10px] uppercase tracking-widest hover:bg-surface-container-low transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleExit}
            className="p-1.5 text-on-surface-variant hover:text-error hover:bg-error/5 transition-colors border border-outline-variant/30"
            title="Exit"
          >
            <Icon name="close" size={14} />
          </button>
        </div>
      </div>

      {/* Two-column layout */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left sidebar: Semantic Models + Events */}
        <aside className="w-64 border-r border-outline-variant/15 bg-surface-container-lowest flex flex-col overflow-y-auto shrink-0">
          {/* Semantic Models section */}
          <div className="p-4 border-b border-outline-variant/15 sticky top-0 bg-surface-container-lowest z-10">
            <h2 className="font-headline text-base font-bold text-on-surface">Semantic Models</h2>
          </div>

          <div className="flex flex-col p-3 gap-1.5">
            {selectedSemanticModel ? (
              /* When a model is selected: show only that model with Selected badge + deselect button */
              <div
                className="border border-primary/40 bg-primary/5 relative p-3 cursor-pointer"
                onClick={() => selectEvent(null)}
                title="Click to view tables"
              >
                <div className="absolute left-0 top-0 bottom-0 w-0.5 bg-primary" />
                <div className="flex items-start gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <Icon name="schema" size={14} className="text-primary" />
                      <span className="font-mono text-xs font-semibold text-on-surface truncate">
                        {selectedSemanticModel.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="bg-primary text-on-primary px-1.5 py-0.5 font-label text-[8px] font-bold uppercase tracking-wider">
                        Selected
                      </span>
                      <span className="font-label text-[9px] uppercase text-gray-400">{selectedSemanticModel.version}</span>
                      <span className="font-mono text-[8px] text-gray-400">{selectedSemanticModel.entityCount} entities</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    title="Change model"
                    onClick={() => {
                      setSelectedSemanticModelId(null);
                      selectEvent(null);
                      setTableSearch("");
                    }}
                    className="text-gray-400 hover:text-error transition-colors p-0.5 shrink-0"
                  >
                    <Icon name="close" size={12} />
                  </button>
                </div>
              </div>
            ) : (
              /* No model selected: show full list */
              <>
                {deployedSemanticModels.map((sm) => (
                  <div
                    key={sm.id}
                    onClick={() => {
                      setSelectedSemanticModelId(sm.id);
                      selectEvent(null);
                      setTableSearch("");
                    }}
                    className="flex items-start gap-2 p-3 cursor-pointer border border-outline-variant/20 hover:bg-surface-container-low transition-colors"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <Icon name="schema" size={14} className="text-tertiary" />
                        <span className="font-mono text-xs font-semibold text-on-surface truncate">{sm.name}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="bg-purple-100 text-purple-700 px-1.5 py-0.5 font-label text-[8px] font-bold uppercase tracking-wider">
                          Semantic
                        </span>
                        <span className="font-label text-[9px] uppercase text-gray-400">{sm.version}</span>
                        <span className="font-mono text-[8px] text-gray-400">{sm.entityCount} entities</span>
                      </div>
                    </div>
                  </div>
                ))}
                {deployedSemanticModels.length === 0 && (
                  <div className="py-4 text-center">
                    <Icon name="schema" size={20} className="text-on-surface-variant/30 mb-1 mx-auto" />
                    <p className="font-body text-xs text-on-surface-variant">No semantic models</p>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Events section — only visible when a semantic model is selected */}
          {selectedSemanticModel && (
          <div className="p-4 border-t border-b border-outline-variant/15 bg-surface-container-lowest">
            <h2 className="font-headline text-base font-bold mb-3 text-on-surface">Events</h2>
            <button
              type="button"
              onClick={() => addEvent()}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-primary/10 text-primary hover:bg-primary/20 transition-colors border border-primary/20 font-label text-xs uppercase tracking-wider"
            >
              <Icon name="add" size={16} /> Add Event
            </button>
          </div>
          )}

          {selectedSemanticModel && (
          <div className="flex flex-col p-3 gap-1.5">
            {events.map((event) => {
              const isActive = event.id === selectedEventId;
              return (
                <div
                  key={event.id}
                  onClick={() => selectEvent(event.id)}
                  className={`flex items-start gap-2 p-3 cursor-pointer relative transition-colors border ${
                    isActive
                      ? "border-primary/40 bg-primary/5"
                      : "border-outline-variant/20 hover:bg-surface-container-low"
                  }`}
                >
                  {isActive && <div className="absolute left-0 top-0 bottom-0 w-0.5 bg-primary" />}
                  <div className="flex-1 min-w-0">
                    <div className="font-mono text-xs font-semibold text-on-surface truncate">{event.name}</div>
                    {event.description && (
                      <p className="font-body text-[9px] text-gray-400 line-clamp-1 mt-1">{event.description}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeEvent(event.id);
                    }}
                    className="text-gray-300 hover:text-red-400 transition-colors p-0.5 shrink-0"
                  >
                    <Icon name="close" size={12} />
                  </button>
                </div>
              );
            })}
            {events.length === 0 && (
              <div className="py-4 text-center">
                <Icon name="bolt" size={20} className="text-on-surface-variant/30 mb-1 mx-auto" />
                <p className="font-body text-xs text-on-surface-variant">No events yet</p>
              </div>
            )}
          </div>
          )}
        </aside>

        {/* Main content: table grid or event editor */}
        <section className="flex-1 overflow-y-auto bg-[#FAFAFC]">
          <div className="w-full p-4 md:p-6 flex flex-col gap-6">
            {selectedEvent ? (
              <EventEditor event={selectedEvent} fieldsByEntity={fieldsByEntity} entityNames={derivedEntityNames} onSave={handleSaveDraft} saving={creationStore.saving} />
            ) : selectedSemanticModel ? (
              <>
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-4">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="bg-purple-100 text-purple-700 px-2 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider">
                        Semantic
                      </span>
                      <span className="font-label text-[9px] uppercase text-gray-400">{selectedSemanticModel.version}</span>
                    </div>
                    <h2 className="font-headline text-[length:var(--text-headline-md)] text-on-surface mb-1">
                      {selectedSemanticModel.name}
                    </h2>
                    <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                      {semanticModelTables.length} tables included
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="relative bg-surface-container-lowest border-b-2 border-outline-variant focus-within:border-primary transition-colors flex items-center px-4 py-2.5 w-72">
                      <Icon name="search" size={18} className="text-on-surface-variant mr-3" />
                      <input
                        type="text"
                        value={tableSearch}
                        onChange={(e) => setTableSearch(e.target.value)}
                        placeholder="Filter tables…"
                        className="bg-transparent border-none outline-none w-full text-sm font-body text-on-surface p-0 focus:ring-0"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3">
                  {loadingTables ? (
                    <div className="col-span-full flex items-center justify-center py-12">
                      <Icon name="sync" size={24} className="text-primary animate-spin" />
                      <span className="ml-2 font-body text-sm text-on-surface-variant">Loading tables…</span>
                    </div>
                  ) : filteredSemanticTables.length === 0 ? (
                    <div className="col-span-full flex items-center justify-center py-12">
                      <p className="font-body text-sm text-on-surface-variant">No tables found in this semantic model.</p>
                    </div>
                  ) : (
                    filteredSemanticTables.map((table) => (
                      <div
                        key={table.id}
                        className="bg-surface-container-lowest p-3 relative border border-primary shadow-[4px_4px_0px_0px_rgba(47,84,235,0.2)]"
                      >
                        <div className="absolute top-3 right-3">
                          <Icon
                            name="check_box"
                            size={18}
                            className="text-primary"
                          />
                        </div>
                        <div className="mb-3 pr-6">
                          <span className="inline-block px-1.5 py-0.5 bg-surface-container-low font-label text-[8px] font-bold uppercase tracking-wider text-on-surface-variant mb-1.5 truncate max-w-full">
                            Schema: {table.schema}
                          </span>
                          <h3 className="font-headline font-bold text-sm text-on-surface flex items-center gap-1.5 truncate">
                            <Icon
                              name="table"
                              size={14}
                              className="shrink-0 text-primary"
                            />
                            <span className="truncate">{table.name}</span>
                          </h3>
                        </div>
                        <div className="pt-2.5 border-t border-outline-variant/15">
                          <p className="font-label text-[8px] uppercase tracking-widest text-on-surface-variant mb-0.5">Columns</p>
                          <p className="font-bold text-on-surface text-xs">{table.columns}</p>
                        </div>
                        {table.columnNames.length > 0 && (
                          <div className="mt-2.5 flex flex-wrap gap-1">
                            {table.columnNames.slice(0, 4).map((col) => (
                              <span key={col} className="px-1.5 py-0.5 bg-surface-container-high font-label text-[8px] text-on-surface truncate">
                                {col}
                              </span>
                            ))}
                            {table.columnNames.length > 4 && (
                              <span className="px-1.5 py-0.5 bg-surface-container-high font-label text-[8px] text-on-surface-variant">
                                +{table.columnNames.length - 4} more
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </>
            ) : (
              <div className="flex items-center justify-center py-24">
                <div className="text-center">
                  <Icon name="touch_app" size={48} className="text-on-surface-variant/40 mb-4 mx-auto" />
                  <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant">
                    Select a semantic model from the left to get started.
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
