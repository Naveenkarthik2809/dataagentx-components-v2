"use client";

import { useCallback } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { toast } from "sonner";

const workspaceSchema = z.object({
  name: z.string().min(1, "Workspace name is required").max(100, "Max 100 characters"),
  slug: z
    .string()
    .min(1, "Slug is required")
    .max(50, "Max 50 characters")
    .regex(/^[a-z0-9-]+$/, "Only lowercase letters, numbers, and hyphens"),
  description: z.string().max(500, "Max 500 characters").optional(),
  region: z.string().min(1, "Region is required"),
  defaultTimezone: z.string().min(1, "Timezone is required"),
});

type WorkspaceFormData = z.infer<typeof workspaceSchema>;

const regions = [
  { label: "US East (N. Virginia)", value: "us-east-1" },
  { label: "US West (Oregon)", value: "us-west-2" },
  { label: "EU (Ireland)", value: "eu-west-1" },
  { label: "EU (Frankfurt)", value: "eu-central-1" },
  { label: "Asia Pacific (Tokyo)", value: "ap-northeast-1" },
];

const timezones = [
  { label: "UTC", value: "UTC" },
  { label: "US/Eastern", value: "America/New_York" },
  { label: "US/Pacific", value: "America/Los_Angeles" },
  { label: "Europe/London", value: "Europe/London" },
  { label: "Europe/Berlin", value: "Europe/Berlin" },
  { label: "Asia/Tokyo", value: "Asia/Tokyo" },
];

export default function WorkspaceSetupPage() {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<WorkspaceFormData>({
    resolver: zodResolver(workspaceSchema),
    defaultValues: {
      name: "",
      slug: "",
      description: "",
      region: "",
      defaultTimezone: "UTC",
    },
  });

  const onSubmit = useCallback(async (data: WorkspaceFormData) => {
    // Simulate save
    await new Promise((r) => setTimeout(r, 500));
    toast.success(`Workspace "${data.name}" configured successfully`);
  }, []);

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />

      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-8">
        Workspace Setup
      </h1>

      <form onSubmit={handleSubmit(onSubmit)} className="max-w-xl flex flex-col gap-6">
        {/* Name */}
        <FieldGroup label="Workspace Name" error={errors.name?.message} fieldId="workspace-name">
          <input
            id="workspace-name"
            {...register("name")}
            placeholder="My Workspace"
            aria-describedby={errors.name ? "workspace-name-error" : undefined}
            className="w-full bg-transparent border-b-2 border-outline py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors"
          />
        </FieldGroup>

        {/* Slug */}
        <FieldGroup label="Slug" error={errors.slug?.message} fieldId="slug">
          <input
            id="slug"
            {...register("slug")}
            placeholder="my-workspace"
            aria-describedby={errors.slug ? "slug-error" : undefined}
            className="w-full bg-transparent border-b-2 border-outline py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors"
          />
        </FieldGroup>

        {/* Description */}
        <FieldGroup label="Description" error={errors.description?.message} fieldId="description">
          <textarea
            id="description"
            {...register("description")}
            rows={3}
            placeholder="Optional workspace description…"
            aria-describedby={errors.description ? "description-error" : undefined}
            className="w-full bg-transparent border-b-2 border-outline py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors resize-none"
          />
        </FieldGroup>

        {/* Region */}
        <FieldGroup label="Region" error={errors.region?.message} fieldId="region">
          <select
            id="region"
            {...register("region")}
            aria-describedby={errors.region ? "region-error" : undefined}
            className="w-full bg-transparent border-b-2 border-outline py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none transition-colors"
          >
            <option value="">Select region…</option>
            {regions.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
        </FieldGroup>

        {/* Timezone */}
        <FieldGroup label="Default Timezone" error={errors.defaultTimezone?.message} fieldId="default-timezone">
          <select
            id="default-timezone"
            {...register("defaultTimezone")}
            aria-describedby={errors.defaultTimezone ? "default-timezone-error" : undefined}
            className="w-full bg-transparent border-b-2 border-outline py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none transition-colors"
          >
            {timezones.map((tz) => (
              <option key={tz.value} value={tz.value}>{tz.label}</option>
            ))}
          </select>
        </FieldGroup>

        <button
          type="submit"
          disabled={isSubmitting}
          className="self-start px-6 py-3 bg-primary text-on-primary font-headline text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform disabled:opacity-50"
        >
          {isSubmitting ? "Saving…" : "Save Configuration"}
        </button>
      </form>
    </div>
  );
}

function FieldGroup({
  label,
  error,
  children,
  fieldId,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
  fieldId?: string;
}) {
  const id = fieldId ?? label.toLowerCase().replace(/\s+/g, "-");
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
        {label}
      </label>
      {children}
      {error && (
        <span id={errorId} role="alert" className="font-label text-[length:var(--text-label-sm)] text-error">
          {error}
        </span>
      )}
    </div>
  );
}
