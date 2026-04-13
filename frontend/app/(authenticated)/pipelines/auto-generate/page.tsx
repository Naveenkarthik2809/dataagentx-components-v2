"use client";

import { useState } from "react";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { Icon } from "@/components/ui/icon";
import { sources } from "@/lib/mock/generators";

const destinationOptions = ["Snowflake Analytics", "BigQuery Prod", "Redshift Warehouse", "Databricks Lakehouse"];

const previewSteps = [
  { type: "extract", label: "Extract from source", icon: "download" },
  { type: "validate", label: "Validate schema", icon: "verified" },
  { type: "transform", label: "Normalize fields", icon: "transform" },
  { type: "dedupe", label: "Deduplicate records", icon: "filter_alt" },
  { type: "load", label: "Load to destination", icon: "cloud_upload" },
];

export default function AutoGeneratePage() {
  const [selectedSource, setSelectedSource] = useState("");
  const [selectedDest, setSelectedDest] = useState("");
  const [generated, setGenerated] = useState(false);

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">
        Auto-Generate Pipeline
      </h1>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Selection */}
        <div className="space-y-4">
          <div className="bg-surface-container-lowest shadow-brutalist p-6">
            <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
              Source
            </h2>
            <select
              value={selectedSource}
              onChange={(e) => setSelectedSource(e.target.value)}
              className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="">Select a source...</option>
              {sources.slice(0, 10).map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.connectorType})</option>
              ))}
            </select>
          </div>

          <div className="bg-surface-container-lowest shadow-brutalist p-6">
            <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
              Destination
            </h2>
            <select
              value={selectedDest}
              onChange={(e) => setSelectedDest(e.target.value)}
              className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="">Select a destination...</option>
              {destinationOptions.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setGenerated(true)}
            disabled={!selectedSource || !selectedDest}
            className="w-full flex items-center justify-center gap-2 bg-primary text-on-primary px-6 py-3 font-label text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform disabled:opacity-40 disabled:cursor-not-allowed disabled:transform-none"
          >
            <Icon name="auto_awesome" size={20} />
            Generate Pipeline
          </button>
        </div>

        {/* Preview */}
        <div className="bg-surface-container-lowest shadow-brutalist p-6">
          <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
            Generated Pipeline Preview
          </h2>
          {generated ? (
            <div className="space-y-3">
              {previewSteps.map((step, i) => (
                <div key={step.type} className="flex items-center gap-3">
                  <span className="flex items-center justify-center w-8 h-8 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)]">
                    {i + 1}
                  </span>
                  <Icon name={step.icon} size={20} className="text-on-surface-variant" />
                  <span className="font-body text-[length:var(--text-body-md)] text-on-surface">{step.label}</span>
                </div>
              ))}
              <div className="mt-4 p-3 bg-surface-container-low border border-outline-variant">
                <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-tertiary">
                  Pipeline ready for deployment
                </span>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-16 text-on-surface-variant">
              <Icon name="auto_awesome" size={48} className="opacity-40 mb-3" />
              <span className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest">
                Select source and destination to generate
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
