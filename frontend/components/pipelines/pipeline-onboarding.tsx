"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";

interface PipelineTemplate {
  id: string;
  name: string;
  description: string;
  icon: string;
  type: string;
}

interface RuntimeOption {
  id: string;
  name: string;
  icon: string;
  badge: string;
}

const templates: PipelineTemplate[] = [
  {
    id: "elt-standard",
    name: "Standard ELT Pipeline",
    description:
      "Extract data from sources, load into your target warehouse, then apply transformations. Includes deduplication, type-casting, and null-handling steps.",
    icon: "swap_horiz",
    type: "ELT",
  },
  {
    id: "streaming-realtime",
    name: "Real-Time Streaming",
    description:
      "Ingest streaming events from Kafka or similar sources, apply real-time transformations, and route to multiple destinations with low latency.",
    icon: "stream",
    type: "Streaming",
  },
];

const runtimes: RuntimeOption[] = [
  { id: "databricks", name: "Databricks", icon: "electric_bolt", badge: "Spark" },
  { id: "snowflake", name: "Snowflake", icon: "ac_unit", badge: "SQL" },
  { id: "dataagentx", name: "DataAgentX", icon: "smart_toy", badge: "AI" },
];

// ── Main component ───────────────────────────────────────────────────────────

interface PipelineOnboardingProps {
  onSelect: (templateId: string, runtime: string) => void;
  onBlank: (runtime: string) => void;
}

export function PipelineOnboarding({ onSelect, onBlank }: PipelineOnboardingProps) {
  const [selectedTemplate, setSelectedTemplate] = useState<string | null>(null);
  const [selectedRuntime, setSelectedRuntime] = useState<string | null>(null);

  const canGo = selectedTemplate !== null && selectedRuntime !== null;

  const handleGo = () => {
    if (canGo && selectedTemplate && selectedRuntime) {
      onSelect(selectedTemplate, selectedRuntime);
    }
  };

  const handleBlank = () => {
    if (selectedRuntime) onBlank(selectedRuntime);
  };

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
            onClick={() => {
              setSelectedTemplate(t.id);
              setSelectedRuntime(null);
            }}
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

      {/* Runtime selector — radio button group */}
      {selectedTemplate && (
        <div className="mt-8">
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-3 block">
            Runtime
          </span>
          <div className="flex items-center gap-3 flex-wrap" role="radiogroup" aria-label="Select runtime">
            {runtimes.map((r) => {
              const isSelected = selectedRuntime === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => setSelectedRuntime(r.id)}
                  className={`flex items-center gap-2.5 px-4 py-2.5 border-2 transition-colors ${
                    isSelected
                      ? "border-primary bg-primary/5"
                      : "border-outline-variant/30 bg-surface-container-lowest hover:border-outline-variant"
                  }`}
                >
                  <Icon name={r.icon} size={18} className={isSelected ? "text-primary" : "text-on-surface-variant"} filled />
                  <span className={`font-headline text-[length:var(--text-label-lg)] tracking-tight ${isSelected ? "text-primary" : "text-on-surface"}`}>
                    {r.name}
                  </span>
                  <span className="px-2 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider bg-surface-container-high text-on-surface">
                    {r.badge}
                  </span>
                  {isSelected && <Icon name="check_circle" size={16} className="text-primary" filled />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center justify-center gap-4 mt-8">
        <button
          type="button"
          onClick={handleBlank}
          disabled={!selectedRuntime}
          className="border border-outline-variant text-on-surface font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest px-6 py-3 hover:bg-surface-container-low transition-colors disabled:opacity-40 disabled:pointer-events-none"
        >
          Start Blank
        </button>
        <button
          type="button"
          onClick={handleGo}
          disabled={!canGo}
          className="bg-primary text-on-primary font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest px-8 py-3 shadow-sm hover:shadow-md transition-shadow disabled:opacity-50 disabled:pointer-events-none"
        >
          Go
        </button>
      </div>
    </div>
  );
}
