"use client";

import { useEffect, useRef, useState } from "react";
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
  description: string;
  icon: string;
  badge: string;
}

const templates: PipelineTemplate[] = [
  {
    id: "etl-standard",
    name: "Standard ETL Pipeline",
    description:
      "Extract data from sources, apply transformations, and load into your target warehouse. Includes deduplication, type-casting, and null-handling steps.",
    icon: "swap_horiz",
    type: "ETL",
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
  {
    id: "databricks",
    name: "Databricks",
    description: "Large-scale Spark workloads with ML integration.",
    icon: "electric_bolt",
    badge: "Spark",
  },
  {
    id: "snowflake",
    name: "Snowflake",
    description: "Native SQL inside your cloud data warehouse.",
    icon: "ac_unit",
    badge: "SQL",
  },
  {
    id: "dataagentx",
    name: "DataAgentX",
    description: "AI-native pipeline execution with autonomous agents.",
    icon: "smart_toy",
    badge: "AI",
  },
];

// ── Runtime Dropdown ─────────────────────────────────────────────────────────

interface RuntimeDropdownProps {
  value: string | null;
  onChange: (id: string) => void;
}

function RuntimeDropdown({ value, onChange }: RuntimeDropdownProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const selected = runtimes.find((r) => r.id === value) ?? null;

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  return (
    <div className="mt-8" ref={ref}>
      <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1.5 block">
        Runtime
      </label>

      {/* Trigger */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`flex items-center justify-between gap-3 w-full px-4 py-3 border-2 bg-surface-container-lowest transition-colors text-left ${
          open ? "border-primary" : "border-outline-variant/40 hover:border-outline-variant"
        }`}
      >
        {selected ? (
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 flex-shrink-0 bg-surface-container-low border border-outline-variant/15 flex items-center justify-center">
              <Icon name={selected.icon} size={18} className="text-primary" filled />
            </div>
            <span className="font-body text-[length:var(--text-body-md)] text-on-surface truncate">
              {selected.name}
            </span>
            <span className="flex-shrink-0 px-2 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider bg-surface-container-high text-on-surface">
              {selected.badge}
            </span>
          </div>
        ) : (
          <span className="font-body text-[length:var(--text-body-md)] text-on-surface-variant/60">
            Select a runtime…
          </span>
        )}
        <Icon
          name="expand_more"
          size={20}
          className={`flex-shrink-0 text-on-surface-variant transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {/* Dropdown list */}
      {open && (
        <div className="border-2 border-t-0 border-primary bg-surface-container-lowest shadow-brutalist">
          {runtimes.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => { onChange(r.id); setOpen(false); }}
              className={`flex items-start gap-4 w-full px-4 py-3 text-left transition-colors border-b border-outline-variant/20 last:border-b-0 ${
                value === r.id ? "bg-primary/5" : "hover:bg-surface-container-low"
              }`}
            >
              <div className="w-8 h-8 flex-shrink-0 mt-0.5 bg-surface-container-low border border-outline-variant/15 flex items-center justify-center">
                <Icon name={r.icon} size={18} className="text-primary" filled />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="font-headline text-[length:var(--text-label-lg)] text-on-surface tracking-tight">
                    {r.name}
                  </span>
                  <span className="px-2 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider bg-surface-container-high text-on-surface">
                    {r.badge}
                  </span>
                  {value === r.id && (
                    <Icon name="check" size={16} className="text-primary ml-auto" />
                  )}
                </div>
                <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
                  {r.description}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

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
                ? "border-primary bg-primary/5 shadow-brutalist"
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

      {/* Runtime dropdown — shown only after a template is selected */}
      {selectedTemplate && (
        <RuntimeDropdown value={selectedRuntime} onChange={setSelectedRuntime} />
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
          className="bg-primary text-on-primary font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest px-8 py-3 shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform disabled:opacity-50 disabled:pointer-events-none"
        >
          Go
        </button>
      </div>
    </div>
  );
}
