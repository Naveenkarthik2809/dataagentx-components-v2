"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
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

// ── Main component ───────────────────────────────────────────────────────────

interface PipelineOnboardingProps {
  /** Optional: pre-selected pipeline project (e.g. from project context) */
  selectedProject?: PipelineProject | null;
}

export function PipelineOnboarding({ selectedProject }: PipelineOnboardingProps = {}) {
  const router = useRouter();

  // ── Store hooks ──────────────────────────────────────────────────────────
  const { fetchRuntimes, getActiveRuntimes, loading: runtimesLoading, error: runtimesError } =
    useSystemRuntimesStore();
  const { createPipeline, loading: creating } = usePipelineBuilderStore();

  // ── Local state ──────────────────────────────────────────────────────────
  const [selectedTemplate, setSelectedTemplate] = useState<string | null>(null);
  const [selectedRuntimeId, setSelectedRuntimeId] = useState<string | null>(null);

  // ── Fetch runtimes on mount ──────────────────────────────────────────────
  useEffect(() => {
    fetchRuntimes();
  }, [fetchRuntimes]);

  // ── Pre-select runtime from project's default_runtime_id ─────────────────
  useEffect(() => {
    if (selectedProject?.default_runtime_id && !selectedRuntimeId) {
      setSelectedRuntimeId(selectedProject.default_runtime_id);
    }
  }, [selectedProject, selectedRuntimeId]);

  // ── Derived data ─────────────────────────────────────────────────────────
  const activeRuntimes = getActiveRuntimes();

  // ── Handlers ─────────────────────────────────────────────────────────────

  const handleCreate = async () => {
    if (!selectedRuntimeId) return;

    const selectedRuntimeObj = activeRuntimes.find((r) => r.id === selectedRuntimeId);
    const template = selectedTemplate
      ? templates.find((t) => t.id === selectedTemplate)
      : null;

    const name = template
      ? template.id === "elt-standard"
        ? "New ELT Pipeline"
        : "New Streaming Pipeline"
      : "Untitled Pipeline";

    const pipelineId = await createPipeline({
      name,
      pipelineType: template?.pipelineType ?? "orchestration",
      environment: selectedProject?.environment ?? "DEV",
      pipelineProjectId: selectedProject?.id,
      systemRuntimeId: selectedRuntimeId,
      runtime: selectedRuntimeObj?.runtimeType ?? "dataagentx",
    });

    if (pipelineId) {
      router.replace("/pipelines/builder?mode=canvas", { scroll: false });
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

      {/* Template cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {templates.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSelectedTemplate(t.id)}
            className={`text-left p-8 border-2 transition-all ${
              selectedTemplate === t.id
                ? "border-primary bg-primary/5 shadow-sm"
                : "border-outline-variant/30 bg-surface-container-lowest hover:border-outline-variant"
            }`}
          >
            <div className="w-12 h-12 bg-surface-container-low flex items-center justify-center mb-4 border border-outline-variant/15">
              <Icon name={t.icon} size={24} className="text-primary" filled />
            </div>
            <div className="flex items-center gap-2 mb-2">
              <h3 className="font-headline text-[length:var(--text-headline-md)] text-on-surface tracking-tight">
                {t.name}
              </h3>
              <span className="px-2 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider bg-surface-container-high text-on-surface">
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
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-3 block">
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
                  <span className="px-2 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider bg-surface-container-high text-on-surface">
                    {getRuntimeBadge(r.runtimeType)}
                  </span>
                  {isSelected && <Icon name="check_circle" size={16} className="text-primary" filled />}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Action */}
      <div className="flex items-center justify-center mt-8">
        <button
          type="button"
          onClick={handleCreate}
          disabled={!selectedRuntimeId || creating}
          className="bg-primary text-on-primary font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest px-8 py-3 shadow-sm hover:shadow-md transition-shadow disabled:opacity-50 disabled:pointer-events-none"
        >
          {creating
            ? "Creating…"
            : selectedTemplate
              ? "Use Template"
              : "Start from Blank"}
        </button>
      </div>
    </div>
  );
}
