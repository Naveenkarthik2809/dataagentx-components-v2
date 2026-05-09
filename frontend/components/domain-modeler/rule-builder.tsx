"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ruleSchema, type RuleInput } from "@/lib/schemas/domain-model";
import type { DomainRule, ConditionGroup } from "@/lib/mock/generators";
import { ConditionGroupComponent } from "./condition-group";
import { Icon } from "@/components/ui/icon";
import { useDomainModelerStore } from "@/stores/domain-modeler-store";

interface RuleBuilderProps {
  rule: DomainRule;
  modelName: string;
}

const dependencyIconMap: Record<string, string> = {
  rule: "arrow_forward",
  trigger: "subdirectory_arrow_right",
  event: "bolt",
};

export function RuleBuilder({ rule, modelName }: RuleBuilderProps) {
  const ruleJsonViewOpen = useDomainModelerStore((s) => s.ruleJsonViewOpen);
  const toggleRuleJsonView = useDomainModelerStore((s) => s.toggleRuleJsonView);
  const updateRuleInModel = useDomainModelerStore((s) => s.updateRuleInModel);
  const selectedModel = useDomainModelerStore((s) => s.selectedItem);
  const [conditionGroup, setConditionGroup] = useState<ConditionGroup>(rule.conditionGroup);
  const [saved, setSaved] = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm<RuleInput>({
    resolver: zodResolver(ruleSchema) as never,
    defaultValues: {
      name: rule.name, description: rule.description,
      failureMessage: rule.failureMessage, priority: rule.priority, timeoutSeconds: rule.timeoutSeconds,
    },
  });

  const onSubmit = (data: RuleInput) => {
    if (!selectedModel) return;
    updateRuleInModel(selectedModel.id, rule.id, {
      name: data.name, description: data.description ?? "",
      failureMessage: data.failureMessage, priority: data.priority,
      timeoutSeconds: data.timeoutSeconds, conditionGroup,
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="p-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 mb-2">
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
          {modelName}
        </span>
        <span className="bg-surface-container-high px-2 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase">
          V{rule.version}
        </span>
        <span className="flex items-center gap-1 text-tertiary font-label text-[length:var(--text-label-sm)]">
          <Icon name="check_circle" size={14} />
          ACTIVE
        </span>
      </div>

      {/* Header */}
      <div className="flex items-start justify-between mb-2">
        <div>
          <h2 className="font-headline text-[length:var(--text-headline-md)] text-on-surface">
            {rule.name}
          </h2>
          <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant mt-1 max-w-xl">
            {rule.description}
          </p>
        </div>
        <div className="flex gap-3 shrink-0">
          <button type="button"
            className="px-4 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest border-2 border-outline text-on-surface hover:border-primary transition-colors">
            TEST RULE
          </button>
          <button type="button" onClick={handleSubmit(onSubmit)}
            className="px-4 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest bg-primary text-on-primary shadow-brutalist">
            {saved ? "✓ SAVED" : "SAVE & DEPLOY"}
          </button>
        </div>
      </div>

      {/* Main content */}
      <div className="flex gap-6 mt-6">
        {/* Left: Query Builder + Execution Params */}
        <div className="flex-1">
          {/* Query Builder */}
          <div className="bg-surface-container-lowest shadow-brutalist p-6 mb-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface">
                Query Builder
              </h3>
              <button type="button" onClick={toggleRuleJsonView}
                className="flex items-center gap-1 text-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest hover:underline">
                <Icon name="code" size={16} />
                {ruleJsonViewOpen ? "VIEW BUILDER" : "VIEW JSON"}
              </button>
            </div>
            {ruleJsonViewOpen ? (
              <pre className="font-mono text-[length:var(--text-body-sm)] text-on-surface overflow-auto bg-surface-container-low p-4">
                {JSON.stringify(conditionGroup, null, 2)}
              </pre>
            ) : (
              <ConditionGroupComponent conditionGroup={conditionGroup} onChange={setConditionGroup} />
            )}
          </div>

          {/* Execution Parameters */}
          <div className="bg-surface-container-lowest shadow-brutalist p-6">
            <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface mb-4">
              Execution Parameters
            </h3>
            <div className="flex flex-col gap-4">
              <div>
                <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">
                  FAILURE MESSAGE STRATEGY
                </label>
                <input type="text" {...register("failureMessage")}
                  className="w-full bg-transparent border-b-2 border-outline px-1 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none" />
                {errors.failureMessage && <p className="text-error font-label text-[length:var(--text-label-sm)] mt-1">{errors.failureMessage.message}</p>}
              </div>
              <div className="flex gap-6">
                <div className="flex-1">
                  <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">
                    PRIORITY LEVEL
                  </label>
                  <select {...register("priority", { valueAsNumber: true })}
                    className="w-full bg-transparent border-b-2 border-outline px-1 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none">
                    {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>{n === 1 ? "High (Pre-auth)" : n <= 3 ? "High" : n <= 7 ? "Medium" : "Low"} ({n})</option>
                    ))}
                  </select>
                  {errors.priority && <p className="text-error font-label text-[length:var(--text-label-sm)] mt-1">{errors.priority.message}</p>}
                </div>
                <div className="flex-1">
                  <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">
                    TIMEOUT (MS)
                  </label>
                  <input type="number" {...register("timeoutSeconds", { valueAsNumber: true })}
                    className="w-full bg-transparent border-b-2 border-outline px-1 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none" />
                  {errors.timeoutSeconds && <p className="text-error font-label text-[length:var(--text-label-sm)] mt-1">{errors.timeoutSeconds.message}</p>}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Dependencies */}
        <div className="w-72 shrink-0">
          <div className="bg-surface-container-lowest shadow-brutalist p-6">
            <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface mb-4">
              Rule Dependencies
            </h3>
            <div className="flex flex-col gap-3">
              {rule.dependencies.map((dep) => (
                <div key={dep.id} className="flex items-start gap-3">
                  <Icon name={dependencyIconMap[dep.type] ?? "help"} size={18} className="text-primary mt-0.5 shrink-0" />
                  <div>
                    <span className="font-headline text-[length:var(--text-body-md)] text-on-surface block">
                      {dep.name}
                    </span>
                    <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant uppercase">
                      {dep.type === "rule" ? "RULE ID: " + dep.id.slice(0, 7) : dep.type === "trigger" ? "Triggers Next: " + dep.name : dep.type}
                    </span>
                  </div>
                </div>
              ))}
              {rule.dependencies.length === 0 && (
                <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">No dependencies</p>
              )}
            </div>
            <button type="button"
              className="w-full mt-4 py-2 border-2 border-outline text-on-surface font-label text-[length:var(--text-label-sm)] uppercase tracking-widest hover:border-primary transition-colors">
              MANAGE GRAPH
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
