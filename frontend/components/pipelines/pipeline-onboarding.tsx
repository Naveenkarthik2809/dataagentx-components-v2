"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { useSystemRuntimesStore, type SystemRuntime } from "@/stores/system-runtimes-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { usePipelineProjectsStore, type PipelineProject } from "@/stores/pipeline-projects-store";

// ── Template definitions ─────────────────────────────────────────────────────

interface PipelineTemplate {
  id: string;
  name: string;
  description: string;
  icon: string;
  type: string;
  pipelineType: "orchestration" | "transformation";
}

const templates: PipelineTemplate[] = [
  {
    id: "elt-standard",
    name: "Standard ELT Pipeline",
    description:
      "Extract data from sources, load into your target warehouse, then apply transformations. Includes deduplication, type-casting, and null-handling steps.",
    icon: "swap_horiz",
    type: "ELT",
    pipelineType: "orchestration",
  },
  {
    id: "streaming-realtime",
    name: "Real-Time Streaming",
    description:
      "Ingest streaming events from Kafka or similar sources, apply real-time transformations, and route to multiple destinations with low latency.",
    icon: "stream",
    type: "Streaming",
    pipelineType: "orchestration",
  },
];

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Map runtime type to a Material Symbol icon name */
function getRuntimeIcon(runtimeType: SystemRuntime["runtimeType"]): string {
  switch (runtimeType) {
    case "snowflake":
      return "ac_unit";
    case "databricks":
      return "electric_bolt";
    case "dataagentx":
      return "smart_toy";
    default:
      return "memory";
  }
}

/** Map runtime type to a short badge label */
function getRuntimeBadge(runtimeType: SystemRuntime["runtimeType"]): string {
  switch (runtimeType) {
    case "snowflake":
      return "SQL";
    case "databricks":
      return "Spark";
    case "dataagentx":
      return "AI";
    default:
      return runtimeType;
  }
}

/** Generate a URL-friendly slug from a name */
function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

// ── Main component ───────────────────────────────────────────────────────────

interface PipelineOnboardingProps {
  /** Optional: pre-selected pipeline project (e.g. from project context) */
  selectedProject?: PipelineProject | null;
}

export function PipelineOnboarding({ selectedProject: propProject }: PipelineOnboardingProps = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // ── Store hooks ──────────────────────────────────────────────────────────
  const { fetchRuntimes, getActiveRuntimes, loading: runtimesLoading, error: runtimesError } =
    useSystemRuntimesStore();
  const { createPipeline, loading: creatingPipeline } = usePipelineBuilderStore();
  const { createProject, data: projects, fetchProjects } = usePipelineProjectsStore();

  // ── Local state ──────────────────────────────────────────────────────────
  const [selectedTemplate, setSelectedTemplate] = useState<string | null>(null);
  const [selectedRuntimeId, setSelectedRuntimeId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Check if we have a projectId from URL (coming from dashboard)
  const projectIdFromUrl = searchParams.get("projectId");
  const existingProject = projectIdFromUrl
    ? projects.find((p) => p.id === projectIdFromUrl) ?? null
    : propProject ?? null;

  // ── Fetch runtimes and projects on mount ─────────────────────────────────
  useEffect(() => {
    fetchRuntimes();
    fetchProjects();
  }, [fetchRuntimes, fetchProjects]);

  // ── Pre-select runtime from project's default_runtime_id ─────────────────
  useEffect(() => {
    if (existingProject?.default_runtime_id && !selectedRuntimeId) {
      setSelectedRuntimeId(existingProject.default_runtime_id);
    }
  }, [existingProject, selectedRuntimeId]);

  // ── Derived data ─────────────────────────────────────────────────────────
  const activeRuntimes = getActiveRuntimes();

  // ── Handlers ─────────────────────────────────────────────────────────────

  const handleCreate = async () => {
    if (!selectedRuntimeId) return;

    setCreating(true);
    setError(null);

    const selectedRuntimeObj = activeRuntimes.find((r) => r.id === selectedRuntimeId);
    const template = selectedTemplate
      ? templates.find((t) => t.id === selectedTemplate)
      : null;

    const projectName = template
      ? template.id === "elt-standard"
        ? "ELT Pipeline Project"
        : "Streaming Pipeline Project"
      : "Untitled Pipeline Project";

    const pipelineName = template
      ? template.id === "elt-standard"
        ? "Main Orchestration"
        : "Stream Orchestration"
      : "Main Orchestration";

    try {
      let projectId: string;

      if (existingProject) {
        // Use existing project from URL/prop
        projectId = existingProject.id;
      } else {
        // Step 1: Create the pipeline project first
        await createProject({
          name: projectName,
          slug: slugify(projectName) + "-" + Date.now(),
          description: template
            ? `Pipeline project for ${template.name.toLowerCase()}`
            : "Pipeline project",
          environment: "DEV",
          status: "draft",
          default_runtime_id: selectedRuntimeId,
          tags: template ? [template.type.toLowerCase()] : [],
        });

        // Get the newly created project from the store
        const updatedProjects = usePipelineProjectsStore.getState().data;
        const createdProject = updatedProjects
          .filter((p) => p.name === projectName)
          .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];

        if (!createdProject) {
          setError("Pipeline project created but could not be found. Please try again.");
          setCreating(false);
          return;
        }

        projectId = createdProject.id;
      }

      // Step 2: Create the initial orchestration pipeline inside the project
      const pipelineId = await createPipeline({
        name: pipelineName,
        pipelineType: template?.pipelineType ?? "orchestration",
        environment: existingProject?.environment ?? "DEV",
        pipelineProjectId: projectId,
        systemRuntimeId: selectedRuntimeId,
        runtime: selectedRuntimeObj?.runtimeType ?? "dataagentx",
      });

      if (pipelineId) {
        router.replace(`/pipelines/builder?mode=canvas&id=${projectId}`, { scroll: false });
      } else {
        setError("Failed to create the initial pipeline. The project was created successfully.");
        setCreating(false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "An unexpected error occurred");
      setCreating(false);
    }
  };

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="p-[var(--content-padding)] max-w-4xl mx-auto">
      {/* Header */}
      <header className="mb-12 text-center">
        <div className="w-16 h-16 bg-primary text-on-primary flex items-center justify-center font-headline font-bold text-2xl mx-auto mb-6">
          <Icon name="hub" size={32} />
        </div>
        <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface tracking-tight leading-none mb-4">
          Create a New Pipeline
        </h1>
        <p className="text-lg text-on-surface-variant font-body max-w-xl mx-auto">
          Choose a template to get started quickly, or start from scratch with a blank canvas.
        </p>
      </header>

      {/* Existing project context banner */}
      {existingProject && (
        <div className="mb-8 p-4 border border-primary/20 bg-primary/5 flex items-center gap-3">
          <Icon name="folder" size={20} className="text-primary" filled />
          <div>
            <p className="font-label text-sm font-semibold text-on-surface">
              Adding pipeline to: {existingProject.name}
            </p>
            <p className="font-body text-xs text-on-surface-variant">
              Environment: {existingProject.environment}
            </p>
          </div>
        </div>
      )}

      {/* Template cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {templates.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSelectedTemplate(t.id)}
            className={`text-left p-8 border-2 transition-all relative ${
              selectedTemplate === t.id
                ? "border-primary bg-primary/5 shadow-sm"
                : "border-outline-variant/30 bg-surface-container-lowest hover:border-outline-variant"
            }`}
          >
            {/* Radio indicator */}
            <div className={`absolute top-4 right-4 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors ${
              selectedTemplate === t.id
                ? "border-primary bg-primary"
                : "border-outline-variant"
            }`}>
              {selectedTemplate === t.id && (
                <div className="w-2 h-2 rounded-full bg-on-primary" />
              )}
            </div>
            <div className="w-12 h-12 bg-surface-container-low flex items-center justify-center mb-4 border border-outline-variant/15">
              <Icon name={t.icon} size={24} className="text-primary" filled />
            </div>
            <div className="flex items-center gap-2 mb-2">
              <h3 className="font-headline text-[length:var(--text-headline-md)] text-on-surface tracking-tight">
                {t.name}
              </h3>
              <span className="text-xs font-medium rounded-full px-3 py-1 bg-surface-container-high text-on-surface">
                {t.type}
              </span>
            </div>
            <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
              {t.description}
            </p>
          </button>
        ))}
      </div>

      {/* Runtime selector — dynamic from backend */}
      <div className="mt-8">
        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant mb-3 block">
          Runtime
        </span>

        {/* Loading state */}
        {runtimesLoading && (
          <div className="flex items-center gap-2 text-on-surface-variant text-sm py-4">
            <Icon name="hourglass_empty" size={18} className="animate-spin" />
            <span>Loading available runtimes…</span>
          </div>
        )}

        {/* Error state */}
        {runtimesError && !runtimesLoading && (
          <div className="flex items-center gap-2 text-error text-sm py-4">
            <Icon name="error" size={18} />
            <span>Failed to load runtimes: {runtimesError}</span>
          </div>
        )}

        {/* Empty state — no active runtimes configured */}
        {!runtimesLoading && !runtimesError && activeRuntimes.length === 0 && (
          <div className="border-2 border-dashed border-outline-variant/40 p-6 text-center">
            <Icon name="warning" size={24} className="text-on-surface-variant mx-auto mb-2" />
            <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
              No runtimes configured. Contact your administrator to set up a system runtime.
            </p>
          </div>
        )}

        {/* Runtime cards — rendered dynamically from backend data */}
        {!runtimesLoading && activeRuntimes.length > 0 && (
          <div className="flex items-center gap-3 flex-wrap" role="radiogroup" aria-label="Select runtime">
            {activeRuntimes.map((r) => {
              const isSelected = selectedRuntimeId === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => setSelectedRuntimeId(r.id)}
                  className={`flex items-center gap-2.5 px-4 py-2.5 border-2 transition-colors ${
                    isSelected
                      ? "border-primary bg-primary/5"
                      : "border-outline-variant/30 bg-surface-container-lowest hover:border-outline-variant"
                  }`}
                >
                  {/* Radio indicator */}
                  <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                    isSelected ? "border-primary bg-primary" : "border-outline-variant"
                  }`}>
                    {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-on-primary" />}
                  </div>
                  <Icon
                    name={getRuntimeIcon(r.runtimeType)}
                    size={18}
                    className={isSelected ? "text-primary" : "text-on-surface-variant"}
                    filled
                  />
                  <span
                    className={`font-headline text-[length:var(--text-label-lg)] tracking-tight ${
                      isSelected ? "text-primary" : "text-on-surface"
                    }`}
                  >
                    {r.name}
                  </span>
                  <span className="text-xs font-medium rounded-full px-3 py-1 bg-surface-container-high text-on-surface">
                    {getRuntimeBadge(r.runtimeType)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Error message */}
      {error && (
        <div className="mt-6 p-3 border border-error/30 bg-error/5 flex items-center gap-2">
          <Icon name="error" size={18} className="text-error shrink-0" />
          <p className="font-body text-sm text-error">{error}</p>
        </div>
      )}

      {/* Action */}
      <div className="flex items-center justify-center mt-8">
        <button
          type="button"
          onClick={handleCreate}
          disabled={!selectedRuntimeId || creating || creatingPipeline}
          className="bg-primary text-on-primary font-label font-medium text-[length:var(--text-label-sm)] rounded-full px-8 py-3 shadow-sm hover:shadow-md transition-shadow disabled:opacity-50 disabled:pointer-events-none"
        >
          {creating || creatingPipeline
            ? "Creating…"
            : selectedTemplate
              ? "Use Template"
              : "Start from Blank"}
        </button>
      </div>
    </div>
  );
}
