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

interface PipelineOnboardingProps {
  onSelect: (templateId: string) => void;
  onBlank: () => void;
}

export function PipelineOnboarding({ onSelect, onBlank }: PipelineOnboardingProps) {
  const [selected, setSelected] = useState<string | null>(null);

  const handleGo = () => {
    if (selected) onSelect(selected);
  };

  return (
    <div className="p-[var(--content-padding)] max-w-4xl mx-auto">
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
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
        {templates.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSelected(t.id)}
            className={`text-left p-8 border-2 transition-all ${
              selected === t.id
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

      {/* Actions */}
      <div className="flex items-center justify-center gap-4">
        <button
          type="button"
          onClick={onBlank}
          className="border border-outline-variant text-on-surface font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest px-6 py-3 hover:bg-surface-container-low transition-colors"
        >
          Start Blank
        </button>
        <button
          type="button"
          onClick={handleGo}
          disabled={!selected}
          className="bg-primary text-on-primary font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest px-8 py-3 shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform disabled:opacity-50 disabled:pointer-events-none"
        >
          Go
        </button>
      </div>
    </div>
  );
}
