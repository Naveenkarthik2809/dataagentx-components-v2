"use client";

import { useState, useCallback } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceSetupStore, type Workspace, type WorkspaceResource } from "@/stores/workspace-store";
import { IntegrationsSection } from "@/components/workspace-services/integrations-section";
import { MembersSection } from "@/components/workspace-members/members-section";
import { stripWorkspaceSuffix, displayWorkspaceName } from "@/lib/utils/workspace-name";

interface WorkspaceDetailViewProps {
  workspace: Workspace;
  onBack: () => void;
}

const RESOURCE_SECTIONS = [
  { key: "pipelines" as const, label: "Pipelines", icon: "hub", href: "/pipelines/dashboard" },
  { key: "agents" as const, label: "Agents", icon: "smart_toy", href: "/agents/library" },
  { key: "semanticModels" as const, label: "Semantic Models", icon: "schema", href: "/models/semantic" },
  { key: "domainModels" as const, label: "Domain Models", icon: "category", href: "/models/domain-models" },
] as const;

type SectionKey = (typeof RESOURCE_SECTIONS)[number]["key"];

const STATUS_CLASS: Record<string, string> = {
  ACTIVE: "bg-[#34c759]/10 text-[#34c759]",
  DRAFT: "bg-primary/10 text-primary",
  INACTIVE: "bg-surface-container-low text-on-surface-variant",
  ERROR: "bg-error/10 text-error",
};

// Deterministic color from name string
const AVATAR_COLORS = [
  "bg-primary text-on-primary",
  "bg-tertiary text-white",
  "bg-secondary text-white",
  "bg-error text-on-error",
  "bg-[#0891b2] text-white",
  "bg-[#7c3aed] text-white",
  "bg-[#059669] text-white",
  "bg-[#d97706] text-white",
];

function getAvatarColor(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

function getInitials(name: string) {
  return name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

function Avatar({ name, size = "sm" }: { name: string; size?: "sm" | "md" }) {
  const color = getAvatarColor(name);
  const dim = size === "md" ? "w-8 h-8" : "w-6 h-6";
  const text = size === "md" ? "text-[10px]" : "text-[8px]";
  return (
    <span
      className={`${dim} ${color} inline-flex items-center justify-center font-label ${text} font-bold shrink-0`}
      title={name}
    >
      {getInitials(name)}
    </span>
  );
}

function AvatarStack({ names, max = 3 }: { names: string[]; max?: number }) {
  const visible = names.slice(0, max);
  const overflow = names.length - max;
  return (
    <div className="flex items-center -space-x-1.5">
      {visible.map((name) => (
        <span key={name} className="ring-2 ring-surface-container-lowest rounded-none">
          <Avatar name={name} />
        </span>
      ))}
      {overflow > 0 && (
        <span
          className="w-6 h-6 bg-surface-container-high text-on-surface-variant inline-flex items-center justify-center font-label text-[8px] font-bold shrink-0 ring-2 ring-surface-container-lowest"
          title={names.slice(max).join(", ")}
        >
          +{overflow}
        </span>
      )}
    </div>
  );
}

// ── Inline Edit Form ────────────────────────────────────────────────────────

const editSchema = z.object({
  name: z.string().min(1, "Workspace name is required").max(100, "Max 100 characters"),
  slug: z.string().max(50, "Max 50 characters").regex(/^[a-z0-9-]*$/, "Only lowercase letters, numbers, and hyphens").optional().or(z.literal("")),
  description: z.string().max(500, "Max 500 characters").optional().or(z.literal("")),
  region: z.string().min(1, "Region is required"),
  timezone: z.string().min(1, "Timezone is required"),
});

type EditFormData = z.infer<typeof editSchema>;

const REGIONS = [
  { label: "US East (N. Virginia)", value: "us-east-1" },
  { label: "US West (Oregon)", value: "us-west-2" },
  { label: "EU (Ireland)", value: "eu-west-1" },
  { label: "EU (Frankfurt)", value: "eu-central-1" },
  { label: "Asia Pacific (Tokyo)", value: "ap-northeast-1" },
];

const TIMEZONES = [
  { label: "UTC", value: "UTC" },
  { label: "US/Eastern", value: "America/New_York" },
  { label: "US/Pacific", value: "America/Los_Angeles" },
  { label: "Europe/London", value: "Europe/London" },
  { label: "Europe/Berlin", value: "Europe/Berlin" },
  { label: "Asia/Tokyo", value: "Asia/Tokyo" },
];

function InlineEditForm({
  workspace,
  onSave,
  onCancel,
}: {
  workspace: Workspace;
  onSave: (data: EditFormData) => Promise<void>;
  onCancel: () => void;
}) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<EditFormData>({
    resolver: zodResolver(editSchema),
    defaultValues: {
      name: stripWorkspaceSuffix(workspace.name),
      slug: workspace.slug,
      description: workspace.description,
      region: workspace.region,
      timezone: workspace.timezone || "UTC",
    },
  });

  return (
    <form onSubmit={handleSubmit(onSave)} className="flex flex-col gap-5">
      {/* Name */}
      <div className="flex flex-col gap-1">
        <label htmlFor="edit-name" className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          Workspace Name *
        </label>
        <input
          id="edit-name"
          {...register("name")}
          placeholder="My Workspace"
          className="w-full bg-transparent border-b-2 border-outline py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors"
        />
        {errors.name && (
          <span role="alert" className="font-label text-[length:var(--text-label-sm)] text-error">
            {errors.name.message}
          </span>
        )}
      </div>

      {/* Slug */}
      <div className="flex flex-col gap-1">
        <label htmlFor="edit-slug" className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          Slug
        </label>
        <input
          id="edit-slug"
          {...register("slug")}
          placeholder="my-workspace (auto-generated if empty)"
          className="w-full bg-transparent border-b-2 border-outline py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors"
        />
        {errors.slug && (
          <span role="alert" className="font-label text-[length:var(--text-label-sm)] text-error">
            {errors.slug.message}
          </span>
        )}
      </div>

      {/* Description */}
      <div className="flex flex-col gap-1">
        <label htmlFor="edit-description" className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          Description
        </label>
        <textarea
          id="edit-description"
          {...register("description")}
          rows={3}
          placeholder="Optional workspace description…"
          className="w-full bg-transparent border-b-2 border-outline py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors resize-none"
        />
        {errors.description && (
          <span role="alert" className="font-label text-[length:var(--text-label-sm)] text-error">
            {errors.description.message}
          </span>
        )}
      </div>

      {/* Region */}
      <div className="flex flex-col gap-1">
        <label htmlFor="edit-region" className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          Region *
        </label>
        <select
          id="edit-region"
          {...register("region")}
          className="w-full bg-transparent border-b-2 border-outline py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none transition-colors"
        >
          <option value="">Select region…</option>
          {REGIONS.map((r) => (
            <option key={r.value} value={r.value}>{r.label}</option>
          ))}
        </select>
        {errors.region && (
          <span role="alert" className="font-label text-[length:var(--text-label-sm)] text-error">
            {errors.region.message}
          </span>
        )}
      </div>

      {/* Timezone */}
      <div className="flex flex-col gap-1">
        <label htmlFor="edit-timezone" className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          Default Timezone *
        </label>
        <select
          id="edit-timezone"
          {...register("timezone")}
          className="w-full bg-transparent border-b-2 border-outline py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none transition-colors"
        >
          {TIMEZONES.map((tz) => (
            <option key={tz.value} value={tz.value}>{tz.label}</option>
          ))}
        </select>
        {errors.timezone && (
          <span role="alert" className="font-label text-[length:var(--text-label-sm)] text-error">
            {errors.timezone.message}
          </span>
        )}
      </div>

      {/* Actions */}
      <div className="flex items-center gap-3 pt-2">
        <button
          type="submit"
          disabled={isSubmitting}
          className="px-5 py-2 bg-primary text-on-primary font-label text-[length:var(--text-label-md)] font-medium rounded-full shadow-card hover:shadow-lg transition-all disabled:opacity-50"
        >
          {isSubmitting ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={isSubmitting}
          className="px-5 py-2 text-primary font-medium font-label text-[length:var(--text-label-md)] hover:bg-surface-container-low rounded-lg transition-colors disabled:opacity-50"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

function ResourceRow({ resource, href, sectionIcon }: { resource: WorkspaceResource; href: string; sectionIcon: string }) {
  const statusClass = STATUS_CLASS[resource.status ?? ""] ?? "bg-surface-container-high text-on-surface-variant";

  return (
    <div className="group bg-surface-container-lowest border border-outline-variant/20 rounded-lg mb-2 mx-4 hover:shadow-lg transition-shadow">
      {/* Desktop */}
      <div className="hidden sm:grid sm:grid-cols-[1fr_auto_auto_auto_auto] gap-4 items-center px-4 py-3">
        {/* Name */}
        <div className="flex items-center gap-3 min-w-0">
          <Icon name={sectionIcon} size={16} className="text-on-surface-variant/50 shrink-0" />
          <span className="font-body text-[length:var(--text-body-md)] text-on-surface truncate">
            {resource.name}
          </span>
        </div>

        {/* Version */}
        {resource.version && (
          <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant shrink-0">
            {resource.version}
          </span>
        )}

        {/* Contributors */}
        <div className="shrink-0">
          {resource.contributors && resource.contributors.length > 0 ? (
            <AvatarStack names={resource.contributors} max={3} />
          ) : resource.owner ? (
            <Avatar name={resource.owner} />
          ) : null}
        </div>

        {/* Status */}
        {resource.status && (
          <span className={`px-2 py-0.5 font-label text-[length:var(--text-label-sm)] shrink-0 ${statusClass}`}>
            {resource.status}
          </span>
        )}

        {/* View */}
        <Link
          href={href}
          className="bg-primary text-on-primary font-label font-medium text-[length:var(--text-label-sm)] rounded-full px-3 py-1 hover:bg-primary/90 transition-colors shrink-0"
        >
          View
        </Link>
      </div>

      {/* Mobile */}
      <div className="sm:hidden px-4 py-3 flex flex-col gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Icon name={sectionIcon} size={16} className="text-on-surface-variant/50 shrink-0" />
          <span className="font-body text-[length:var(--text-body-md)] text-on-surface truncate flex-1">
            {resource.name}
          </span>
          {resource.status && (
            <span className={`px-2 py-0.5 font-label text-[length:var(--text-label-sm)] shrink-0 ${statusClass}`}>
              {resource.status}
            </span>
          )}
        </div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {resource.version && (
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                {resource.version}
              </span>
            )}
            {resource.contributors && resource.contributors.length > 0 ? (
              <AvatarStack names={resource.contributors} max={3} />
            ) : resource.owner ? (
              <Avatar name={resource.owner} />
            ) : null}
          </div>
          <Link
            href={href}
            className="bg-primary text-on-primary font-label font-medium text-[length:var(--text-label-sm)] rounded-full px-3 py-1 hover:bg-primary/90 transition-colors"
          >
            View
          </Link>
        </div>
      </div>
    </div>
  );
}

export function WorkspaceDetailView({ workspace, onBack }: WorkspaceDetailViewProps) {
  const [expanded, setExpanded] = useState<Set<SectionKey>>(
    new Set(RESOURCE_SECTIONS.map((s) => s.key)),
  );
  const [isEditing, setIsEditing] = useState(false);
  const update = useWorkspaceSetupStore((s) => s.update);

  const toggle = useCallback((key: SectionKey) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const handleSave = useCallback(
    async (data: EditFormData) => {
      await update(workspace.id, {
        name: data.name,
        slug: data.slug || "",
        description: data.description || "",
        region: data.region,
        timezone: data.timezone,
      });
      // Check if the store recorded an error
      const storeError = useWorkspaceSetupStore.getState().error;
      if (storeError) {
        toast.error(storeError || "Failed to update workspace");
      } else {
        toast.success("Workspace updated successfully");
        setIsEditing(false);
      }
    },
    [workspace.id, update],
  );

  const totalResources =
    workspace.resources.pipelines.length +
    workspace.resources.agents.length +
    workspace.resources.semanticModels.length +
    workspace.resources.domainModels.length;

  return (
    <div className="pt-6">
      {/* Back */}
      <button
        type="button"
        onClick={onBack}
        className="flex items-center gap-1 mb-6 font-label text-[length:var(--text-label-md)] text-on-surface-variant hover:text-primary transition-colors"
      >
        <Icon name="arrow_back" size={20} />
        <span className="text-sm font-medium">Back to Workspaces</span>
      </button>

      {/* Header card */}
      <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-lg shadow-card p-6 sm:p-8 mb-8 relative">
        {isEditing ? (
          <InlineEditForm
            workspace={workspace}
            onSave={handleSave}
            onCancel={() => setIsEditing(false)}
          />
        ) : (
          <>
            {/* Edit button top-right */}
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              className="absolute top-4 right-4 p-2 text-on-surface-variant hover:text-primary hover:bg-primary/5 transition-colors"
              aria-label="Edit workspace"
            >
              <Icon name="edit" size={20} />
            </button>

            <h1 className="font-headline text-[length:var(--text-headline-lg)] text-on-surface tracking-tight leading-tight mb-2 break-words pr-10">
              {displayWorkspaceName(workspace.name)}
            </h1>
            {workspace.description && (
              <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant mb-4 max-w-2xl">
                {workspace.description}
              </p>
            )}
            <div className="flex items-center gap-3 flex-wrap font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
              {workspace.region && workspace.region !== "—" && (
                <span className="px-2 py-0.5 bg-surface-container-high">{workspace.region}</span>
              )}
              {workspace.timezone && workspace.timezone !== "—" && (
                <span className="px-2 py-0.5 bg-surface-container-high">{workspace.timezone}</span>
              )}
              {workspace.sourceStorage && (
                <span className="flex items-center gap-1 px-2 py-0.5 bg-primary/10 text-primary">
                  <Icon name="check_circle" size={12} filled />
                  {workspace.sourceStorage === "github" ? "GitHub" : "GitLab"}
                </span>
              )}
              {totalResources > 0 && (
                <span className="px-2 py-0.5 bg-surface-container-high">{totalResources} resources</span>
              )}
            </div>
          </>
        )}
      </div>

      {/* Resource sections — stacked list */}
      <div className="flex flex-col gap-4">

         {/* Members Section */}
        <MembersSection />
        
        {/* Integrations Section — first */}
        <IntegrationsSection />

        {RESOURCE_SECTIONS.map((section) => {
          const items = workspace.resources[section.key];
          const isExpanded = expanded.has(section.key);

          return (
            <div
              key={section.key}
              className="bg-surface-container-lowest border border-outline-variant/30 rounded-lg shadow-card flex flex-col"
            >
              {/* Section header */}
              <button
                type="button"
                onClick={() => toggle(section.key)}
                className="flex items-center gap-3 px-5 py-4 text-left hover:bg-surface-container-low/40 transition-colors border-b border-outline-variant"
                aria-expanded={isExpanded}
              >
                <div className="w-8 h-8 bg-primary/10 flex items-center justify-center shrink-0">
                  <Icon name={section.icon} size={18} className="text-primary" filled />
                </div>
                <span className="flex-1 font-headline text-[length:var(--text-title-md)] font-bold text-on-surface">
                  {section.label}
                </span>
                <span className="inline-flex items-center justify-center min-w-[28px] h-7 px-2 bg-surface-container-high font-label text-[length:var(--text-label-sm)] font-bold text-on-surface-variant">
                  {items.length}
                </span>
                <Icon
                  name={isExpanded ? "expand_less" : "expand_more"}
                  size={20}
                  className="text-on-surface-variant shrink-0"
                />
              </button>

              {/* Items */}
              {isExpanded && (
                <div className="py-2 flex-1">
                  {items.length > 0 ? (
                    items.map((resource) => (
                      <ResourceRow
                        key={resource.id}
                        resource={resource}
                        href={section.href}
                        sectionIcon={section.icon}
                      />
                    ))
                  ) : (
                    <div className="flex items-center justify-center gap-2 px-5 py-8 text-on-surface-variant/60">
                      <Icon name="inbox" size={20} />
                      <span className="font-body text-[length:var(--text-body-sm)]">
                        No {section.label.toLowerCase()} yet
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Footer link */}
              {items.length > 0 && (
                <Link
                  href={section.href}
                  className="flex items-center justify-center gap-2 px-5 py-3 border-t border-outline-variant font-label text-[length:var(--text-label-sm)] text-primary hover:bg-primary/5 transition-colors"
                >
                  View all {section.label.toLowerCase()}
                  <Icon name="arrow_forward" size={14} />
                </Link>
              )}
            </div>
          );
        })}


      </div>
    </div>
  );
}
