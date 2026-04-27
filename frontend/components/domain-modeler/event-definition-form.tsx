"use client";

import React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { eventSchema, type EventInput } from "@/lib/schemas/domain-model";

interface EventDefinitionFormProps {
  defaultValues?: Partial<EventInput>;
  onSubmit: (data: EventInput) => void;
  formRef?: React.Ref<HTMLFormElement>;
}

const classificationOptions = [
  { value: "business", label: "Domain Event" },
  { value: "system", label: "System Event" },
  { value: "integration", label: "Integration Event" },
  { value: "compliance", label: "Compliance Event" },
] as const;

export function EventDefinitionForm({ defaultValues, onSubmit, formRef }: EventDefinitionFormProps) {
  const { register, handleSubmit, formState: { errors } } = useForm<EventInput>({
    resolver: zodResolver(eventSchema) as never,
    defaultValues: { name: "", description: "", ...defaultValues },
  });

  return (
    <form ref={formRef} onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
      {/* Name + Classification side by side */}
      <div className="flex gap-4">
        <div className="flex-1">
          <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">
            EVENT NAME
          </label>
          <input {...register("name")}
            className="w-full bg-surface-container-lowest border border-outline-variant px-3 py-2.5 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
            placeholder="e.g. ClaimSubmitted" />
          {errors.name && <p className="text-error font-label text-[length:var(--text-label-sm)] mt-1">{errors.name.message}</p>}
        </div>
        <div className="flex-1">
          <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">
            CLASSIFICATION
          </label>
          <select {...register("classification")}
            className="w-full bg-surface-container-lowest border border-outline-variant px-3 py-2.5 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none">
            <option value="">Select…</option>
            {classificationOptions.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
          </select>
          {errors.classification && <p className="text-error font-label text-[length:var(--text-label-sm)] mt-1">{errors.classification.message}</p>}
        </div>
      </div>

      {/* Description */}
      <div>
        <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">
          DESCRIPTION
        </label>
        <textarea {...register("description")} rows={3}
          className="w-full bg-surface-container-lowest border border-outline-variant px-3 py-2.5 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none resize-none"
          placeholder="Describe the event…" />
        {errors.description && <p className="text-error font-label text-[length:var(--text-label-sm)] mt-1">{errors.description.message}</p>}
      </div>
    </form>
  );
}
