"use client";

import { useState, useCallback } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Icon } from "@/components/ui/icon";
import { GitHubIcon, GitLabIcon } from "@/components/ui/brand-icons";
import { useWorkspaceSetupStore, type Workspace } from "@/stores/workspace-store";

const workspaceSchema = z.object({
  name: z.string().min(1, "Workspace name is required").max(100, "Max 100 characters"),
  slug: z.string().max(50, "Max 50 characters").regex(/^[a-z0-9-]*$/, "Only lowercase letters, numbers, and hyphens").optional().or(z.literal("")),
  description: z.string().max(500, "Max 500 characters").optional().or(z.literal("")),
  region: z.string().min(1, "Region is required"),
  timezone: z.string().min(1, "Timezone is required"),
});

type FormData = z.infer<typeof workspaceSchema>;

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

interface WorkspaceSetupFormProps {
  editingWorkspace?: Workspace | null;
  onCancel?: () => void;
}

export function WorkspaceSetupForm({ editingWorkspace, onCancel }: WorkspaceSetupFormProps) {
  const addWorkspace = useWorkspaceSetupStore((s) => s.addWorkspace);
  const updateWorkspace = useWorkspaceSetupStore((s) => s.updateWorkspace);

  const [sourceStorage, setSourceStorage] = useState<"github" | "gitlab" | null>(
    editingWorkspace?.sourceStorage ?? null,
  );
  const [connecting, setConnecting] = useState<"github" | "gitlab" | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(workspaceSchema),
    defaultValues: {
      name: editingWorkspace?.name ?? "",
      slug: editingWorkspace?.slug ?? "",
      description: editingWorkspace?.description ?? "",
      region: editingWorkspace?.region ?? "",
      timezone: editingWorkspace?.timezone ?? "UTC",
    },
  });

  const handleConnect = useCallback((provider: "github" | "gitlab") => {
    setConnecting(provider);
    // Mock connection delay
    setTimeout(() => {
      setSourceStorage(provider);
      setConnecting(null);
    }, 1200);
  }, []);

  const onSubmit = useCallback(
    async (data: FormData) => {
      await new Promise((r) => setTimeout(r, 400));
      if (editingWorkspace) {
        updateWorkspace(editingWorkspace.id, {
          name: data.name,
          slug: data.slug ?? "",
          description: data.description ?? "",
          region: data.region,
          timezone: data.timezone,
        }, sourceStorage);
        toast.success(`Workspace "${data.name}" updated successfully`);
      } else {
        addWorkspace({
          name: data.name,
          slug: data.slug ?? "",
          description: data.description ?? "",
          region: data.region,
          timezone: data.timezone,
        }, sourceStorage);
        toast.success(`Workspace "${data.name}" setup complete`);
      }
    },
    [editingWorkspace, addWorkspace, updateWorkspace, sourceStorage],
  );

  return (
    <div className="max-w-2xl pt-6">
      {onCancel && (
        <button
          type="button"
          onClick={onCancel}
          className="flex items-center gap-1 mb-6 font-label text-[length:var(--text-label-md)] text-on-surface-variant hover:text-primary transition-colors"
        >
          <Icon name="arrow_back" size={20} />
          <span className="uppercase tracking-widest">Back to Workspaces</span>
        </button>
      )}
      <div className="mb-10">
        <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface tracking-tight leading-none mb-4">
          {editingWorkspace ? "Edit Workspace" : "Workspace Setup"}
        </h1>
        <p className="text-lg text-on-surface-variant font-body border-l-4 border-primary pl-4">
          {editingWorkspace
            ? "Update your workspace configuration and source storage settings."
            : "Configure your workspace details and connect your source storage to get started."}
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-6">

        {/* Name (mandatory) */}
        <FieldGroup label="Workspace Name *" error={errors.name?.message} fieldId="ws-name">
          <input
            id="ws-name"
            {...register("name")}
            placeholder="My Workspace"
            className="w-full bg-transparent border-b-2 border-outline py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors"
          />
        </FieldGroup>

        {/* Slug (optional) */}
        <FieldGroup label="Slug" error={errors.slug?.message} fieldId="ws-slug">
          <input
            id="ws-slug"
            {...register("slug")}
            placeholder="my-workspace (auto-generated if empty)"
            className="w-full bg-transparent border-b-2 border-outline py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors"
          />
        </FieldGroup>

        {/* Description (optional) */}
        <FieldGroup label="Description" error={errors.description?.message} fieldId="ws-description">
          <textarea
            id="ws-description"
            {...register("description")}
            rows={3}
            placeholder="Optional workspace description…"
            className="w-full bg-transparent border-b-2 border-outline py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors resize-none"
          />
        </FieldGroup>

        {/* Region (mandatory) */}
        <FieldGroup label="Region *" error={errors.region?.message} fieldId="ws-region">
          <select
            id="ws-region"
            {...register("region")}
            className="w-full bg-transparent border-b-2 border-outline py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none transition-colors"
          >
            <option value="">Select region…</option>
            {regions.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
        </FieldGroup>

        {/* Timezone (mandatory) */}
        <FieldGroup label="Default Timezone *" error={errors.timezone?.message} fieldId="ws-timezone">
          <select
            id="ws-timezone"
            {...register("timezone")}
            className="w-full bg-transparent border-b-2 border-outline py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none transition-colors"
          >
            {timezones.map((tz) => (
              <option key={tz.value} value={tz.value}>{tz.label}</option>
            ))}
          </select>
        </FieldGroup>

        {/* Source Storage */}
        <div className="flex flex-col gap-3">
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
            Source Storage
          </span>
          <div className="grid grid-cols-2 gap-4">
            {/* GitHub */}
            <button
              type="button"
              onClick={() => sourceStorage !== "github" && handleConnect("github")}
              disabled={connecting !== null}
              className={`flex flex-col items-center gap-3 p-6 border transition-all ${
                sourceStorage === "github"
                  ? "border-primary bg-primary/5 shadow-brutalist"
                  : "border-outline-variant hover:border-primary hover:bg-surface-container-low"
              } ${connecting === "github" ? "opacity-70" : ""}`}
            >
              <GitHubIcon size={36} className={sourceStorage === "github" ? "text-primary" : "text-on-surface-variant"} />
              <span className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-on-surface">
                GitHub
              </span>
              {connecting === "github" && (
                <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant animate-pulse">
                  Connecting…
                </span>
              )}
              {sourceStorage === "github" && connecting !== "github" && (
                <span className="flex items-center gap-1 font-label text-[length:var(--text-label-sm)] text-primary">
                  <Icon name="check_circle" size={16} filled />
                  Connected
                </span>
              )}
            </button>

            {/* GitLab */}
            <button
              type="button"
              onClick={() => sourceStorage !== "gitlab" && handleConnect("gitlab")}
              disabled={connecting !== null}
              className={`flex flex-col items-center gap-3 p-6 border transition-all ${
                sourceStorage === "gitlab"
                  ? "border-primary bg-primary/5 shadow-brutalist"
                  : "border-outline-variant hover:border-primary hover:bg-surface-container-low"
              } ${connecting === "gitlab" ? "opacity-70" : ""}`}
            >
              <GitLabIcon size={36} className={sourceStorage === "gitlab" ? "text-[#E24329]" : "text-on-surface-variant"} />
              <span className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-on-surface">
                GitLab
              </span>
              {connecting === "gitlab" && (
                <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant animate-pulse">
                  Connecting…
                </span>
              )}
              {sourceStorage === "gitlab" && connecting !== "gitlab" && (
                <span className="flex items-center gap-1 font-label text-[length:var(--text-label-sm)] text-primary">
                  <Icon name="check_circle" size={16} filled />
                  Connected
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-3 pt-4">
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-6 py-3 bg-primary text-on-primary font-headline text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform disabled:opacity-50"
          >
            {isSubmitting ? "Saving…" : editingWorkspace ? "Update Workspace" : "Save Configuration"}
          </button>
        </div>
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
