"use client";

import { useState } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { Icon } from "@/components/ui/icon";
import { ruleSchema, type RuleInput } from "@/lib/schemas/rule";

const operators = ["equals", "not_equals", "contains", "greater_than", "less_than", "is_null", "is_not_null", "regex"];
const actionTypes = ["reject", "flag", "transform", "notify", "route"];

export default function RuleBuilderPage() {
  const [logicOperator, setLogicOperator] = useState<"AND" | "OR">("AND");

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<RuleInput>({
    resolver: zodResolver(ruleSchema),
    defaultValues: {
      name: "",
      type: "validation",
      priority: 100,
      conditions: [{ field: "", operator: "equals", value: "" }],
      actions: [{ type: "reject", config: {} }],
    },
  });

  const { fields: conditionFields, append: addCondition, remove: removeCondition } = useFieldArray({ control, name: "conditions" });
  const { fields: actionFields, append: addAction, remove: removeAction } = useFieldArray({ control, name: "actions" });

  const onSubmit = (data: RuleInput) => {
    console.log("Rule created:", { ...data, logicOperator });
  };

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">
        Rule Builder
      </h1>

      <form onSubmit={handleSubmit(onSubmit)} className="max-w-4xl space-y-6">
        {/* Basic info */}
        <div className="bg-surface-container-lowest shadow-brutalist p-6 space-y-4">
          <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface">
            Rule Configuration
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">
                Rule Name
              </label>
              <input
                {...register("name")}
                className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
                placeholder="e.g. Null Check Required Fields"
              />
              {errors.name && <p className="text-error font-label text-[length:var(--text-label-sm)] mt-1">{errors.name.message}</p>}
            </div>
            <div>
              <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">
                Type
              </label>
              <select
                {...register("type")}
                className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
              >
                <option value="validation">Validation</option>
                <option value="transformation">Transformation</option>
                <option value="routing">Routing</option>
                <option value="alerting">Alerting</option>
              </select>
            </div>
            <div>
              <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">
                Priority (0–1000)
              </label>
              <input
                type="number"
                {...register("priority", { valueAsNumber: true })}
                className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
              />
              {errors.priority && <p className="text-error font-label text-[length:var(--text-label-sm)] mt-1">{errors.priority.message}</p>}
            </div>
          </div>
        </div>

        {/* Conditions */}
        <div className="bg-surface-container-lowest shadow-brutalist p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface">
              Conditions
            </h2>
            <div className="flex gap-1">
              {(["AND", "OR"] as const).map((op) => (
                <button
                  key={op}
                  type="button"
                  onClick={() => setLogicOperator(op)}
                  className={`px-3 py-1 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest border-2 transition-colors ${
                    logicOperator === op ? "border-primary bg-primary text-on-primary" : "border-outline-variant text-on-surface-variant hover:border-outline"
                  }`}
                >
                  {op}
                </button>
              ))}
            </div>
          </div>
          {errors.conditions?.root && <p className="text-error font-label text-[length:var(--text-label-sm)]">{errors.conditions.root.message}</p>}

          {conditionFields.map((field, idx) => (
            <div key={field.id} className="flex items-end gap-3">
              {idx > 0 && (
                <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-primary pb-2">
                  {logicOperator}
                </span>
              )}
              <div className="flex-1">
                <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">Field</label>
                <input
                  {...register(`conditions.${idx}.field`)}
                  className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
                  placeholder="e.g. email"
                />
              </div>
              <div className="flex-1">
                <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">Operator</label>
                <select
                  {...register(`conditions.${idx}.operator`)}
                  className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
                >
                  {operators.map((op) => (
                    <option key={op} value={op}>{op.replace(/_/g, " ")}</option>
                  ))}
                </select>
              </div>
              <div className="flex-1">
                <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">Value</label>
                <input
                  {...register(`conditions.${idx}.value`)}
                  className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
                />
              </div>
              <button type="button" onClick={() => removeCondition(idx)} className="p-2 text-error hover:bg-error-container transition-colors" aria-label="Remove condition">
                <Icon name="close" size={18} />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => addCondition({ field: "", operator: "equals", value: "" })}
            className="flex items-center gap-1 text-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest hover:underline"
          >
            <Icon name="add" size={16} /> Add Condition
          </button>
        </div>

        {/* Actions */}
        <div className="bg-surface-container-lowest shadow-brutalist p-6 space-y-4">
          <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface">
            Actions
          </h2>
          {errors.actions?.root && <p className="text-error font-label text-[length:var(--text-label-sm)]">{errors.actions.root.message}</p>}

          {actionFields.map((field, idx) => (
            <div key={field.id} className="flex items-end gap-3">
              <div className="flex-1">
                <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">Action Type</label>
                <select
                  {...register(`actions.${idx}.type`)}
                  className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
                >
                  {actionTypes.map((at) => (
                    <option key={at} value={at}>{at}</option>
                  ))}
                </select>
              </div>
              <button type="button" onClick={() => removeAction(idx)} className="p-2 text-error hover:bg-error-container transition-colors" aria-label="Remove action">
                <Icon name="close" size={18} />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => addAction({ type: "reject", config: {} })}
            className="flex items-center gap-1 text-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest hover:underline"
          >
            <Icon name="add" size={16} /> Add Action
          </button>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="bg-primary text-on-primary px-6 py-2.5 font-label text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
          >
            Create Rule
          </button>
        </div>
      </form>
    </div>
  );
}
