"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { useSemanticModelStore } from "@/stores/semantic-model-store";
import { SemanticWizardStepper } from "@/components/semantic-architect/semantic-wizard-stepper";

export default function SemanticWizardValidationPage() {
  const searchParams = useSearchParams();
  const urlMode = searchParams.get("mode");

  const wizardModelId = useSemanticModelStore((s) => s.wizardModelId);
  const wizardActive = useSemanticModelStore((s) => s.wizardActive);
  const wizardModelName = useSemanticModelStore((s) => s.wizardModelName);
  const id = wizardModelId ?? "";

  const data = useSemanticModelStore((s) => s.data);
  const setSelected = useSemanticModelStore((s) => s.setSelected);
  const selectedItem = useSemanticModelStore((s) => s.selectedItem);
  const create = useSemanticModelStore((s) => s.create);
  const modelTables = useSemanticModelStore((s) => s.modelTables);
  const modelMappings = useSemanticModelStore((s) => s.modelMappings);
  const modelRelations = useSemanticModelStore((s) => s.modelRelations);
  const modelRules = useSemanticModelStore((s) => s.modelRules);

  useEffect(() => {
    if (!wizardActive || !id) return;
    let model = data.find((m) => m.id === id);
    if (!model) {
      create({ id, name: wizardModelName });
      model = useSemanticModelStore.getState().data.find((m) => m.id === id) ?? undefined;
    }
    if (model) setSelected(model);
  }, [id, wizardActive, wizardModelName, data, create, setSelected]);

  const model = selectedItem;

  const tablesCount = (modelTables[id] ?? []).length;
  const mappingsCount = (modelMappings[id] ?? []).length;
  const relationsCount = (modelRelations[id] ?? []).length;
  const rulesCount = (modelRules[id] ?? []).length;

  const allStepsHaveData = tablesCount > 0 && mappingsCount > 0 && relationsCount > 0 && rulesCount > 0;
  const validationStatus = allStepsHaveData ? "Passed" : "Pending";

  if (!model) return <div className="p-8 text-on-surface-variant">Loading...</div>;

  const stats = [
    { label: "Tables", count: tablesCount, icon: "table_chart", color: "text-primary" },
    { label: "Mappings", count: mappingsCount, icon: "schema", color: "text-primary" },
    { label: "Relations", count: relationsCount, icon: "link", color: "text-primary" },
    { label: "Rules", count: rulesCount, icon: "rule", color: "text-primary" },
  ];

  return (
    <div className="flex flex-col h-[calc(100vh-var(--topbar-height))] overflow-hidden">
      <div className="px-8 pt-4 shrink-0">
        <SemanticWizardStepper currentStep={7} />
      </div>
      <div className="flex-1 overflow-y-auto">
        <div className="p-[var(--content-padding)]">
          {/* Header */}
          <div className="mb-8">
            <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-2">
              Model Blueprint Preview
            </h1>
            <p className="font-body text-sm text-on-surface-variant">
              Review your semantic model configuration before deploying. Ensure all steps have been completed.
            </p>
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-4 gap-6 mb-8">
            {stats.map((stat) => (
              <div
                key={stat.label}
                className="bg-surface-container-lowest border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.15)] p-6"
              >
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 bg-surface-container-low flex items-center justify-center border border-outline-variant/15">
                    <Icon name={stat.icon} size={22} className={stat.color} />
                  </div>
                  <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                    {stat.label}
                  </span>
                </div>
                <p className="font-headline text-[length:var(--text-display-md)] text-on-surface">
                  {stat.count}
                </p>
                <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mt-1">
                  {stat.count === 0 ? "Not configured" : `${stat.count} defined`}
                </p>
              </div>
            ))}
          </div>

          {/* Validation Status */}
          <div className="bg-surface-container-lowest border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.15)] p-6 mb-8">
            <div className="flex items-center gap-3 mb-4">
              <Icon
                name={allStepsHaveData ? "check_circle" : "pending"}
                size={24}
                className={allStepsHaveData ? "text-primary" : "text-on-surface-variant"}
              />
              <h3 className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface">
                Validation Status
              </h3>
            </div>
            <div className="flex items-center gap-4">
              <span
                className={`px-4 py-2 font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest ${
                  allStepsHaveData
                    ? "bg-primary/10 text-primary"
                    : "bg-surface-container-high text-on-surface-variant"
                }`}
              >
                {validationStatus}
              </span>
              <p className="font-body text-sm text-on-surface-variant">
                {allStepsHaveData
                  ? "All steps have been configured. Your model is ready to deploy."
                  : "Some steps are missing data. Complete all steps before deploying."}
              </p>
            </div>

            {/* Step checklist */}
            <div className="mt-6 grid grid-cols-2 gap-3">
              {[
                { label: "Tables selected", done: tablesCount > 0 },
                { label: "Business mappings defined", done: mappingsCount > 0 },
                { label: "Relationships configured", done: relationsCount > 0 },
                { label: "Validation rules set", done: rulesCount > 0 },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex items-center gap-3 p-3 border border-outline-variant/15"
                >
                  <Icon
                    name={item.done ? "check_circle" : "radio_button_unchecked"}
                    size={18}
                    className={item.done ? "text-primary" : "text-on-surface-variant/40"}
                  />
                  <span
                    className={`font-body text-sm ${
                      item.done ? "text-on-surface" : "text-on-surface-variant"
                    }`}
                  >
                    {item.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Model Info */}
          <div className="bg-surface-container-lowest border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.15)] p-6">
            <h3 className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-4">
              Model Information
            </h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant block mb-1">
                  Model Name
                </label>
                <p className="font-body text-sm text-on-surface">{model.name}</p>
              </div>
              <div>
                <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant block mb-1">
                  Model ID
                </label>
                <p className="font-mono text-sm text-on-surface-variant">{id}</p>
              </div>
              <div>
                <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant block mb-1">
                  Status
                </label>
                <p className="font-body text-sm text-on-surface">{model.status}</p>
              </div>
              <div>
                <label className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant block mb-1">
                  Version
                </label>
                <p className="font-body text-sm text-on-surface">{model.version}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
