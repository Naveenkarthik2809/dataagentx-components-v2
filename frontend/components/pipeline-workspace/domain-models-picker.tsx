"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import {
  searchDomainModels,
  getIndustryCategories,
} from "@/lib/pipeline-workspace/mock/mock-domain-models";
import type { IndustryCategory } from "@/lib/mock/generators/domain-models";

const industryIcons: Record<IndustryCategory, string> = {
  healthcare: "local_hospital",
  insurance: "shield",
  manufacturing: "precision_manufacturing",
  retail: "storefront",
  finance: "account_balance",
  logistics: "local_shipping",
  energy: "bolt",
  telecommunications: "cell_tower",
};

const industryColors: Record<IndustryCategory, string> = {
  healthcare: "bg-error-container text-on-error-container",
  insurance: "bg-tertiary-container text-on-tertiary-container",
  manufacturing: "bg-surface-container-high text-on-surface",
  retail: "bg-primary-container text-on-primary-container",
  finance: "bg-secondary-container text-on-secondary-container",
  logistics: "bg-tertiary-container text-on-tertiary-container",
  energy: "bg-error-container text-on-error-container",
  telecommunications: "bg-primary-container text-on-primary-container",
};

export function DomainModelsPicker() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIndustry, setSelectedIndustry] = useState<
    IndustryCategory | ""
  >("");

  const industries = getIndustryCategories();
  const models = searchDomainModels(
    searchQuery,
    selectedIndustry || undefined
  );

  function handleDragStart(
    event: React.DragEvent<HTMLDivElement>,
    modelName: string
  ) {
    event.dataTransfer.setData("node-type", "domain-model");
    event.dataTransfer.setData("node-label", modelName);
    event.dataTransfer.effectAllowed = "move";
  }

  return (
    <div className="flex flex-col h-full">
      {/* Filters */}
      <div className="p-3 space-y-2 border-b border-outline-variant">
        <div className="flex gap-2">
          <select
            value={selectedIndustry}
            onChange={(e) =>
              setSelectedIndustry(e.target.value as IndustryCategory | "")
            }
            className="flex-1 border border-outline-variant bg-surface-container-lowest px-2 py-1.5 text-[length:var(--text-body-md)] text-on-surface font-label focus:outline-none focus:border-primary"
            aria-label="Filter by industry"
          >
            <option value="">All Industries</option>
            {industries.map((industry) => (
              <option key={industry} value={industry}>
                {industry.charAt(0).toUpperCase() + industry.slice(1)}
              </option>
            ))}
          </select>
        </div>
        <input
          type="text"
          placeholder="Search domain models…"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full border border-outline-variant bg-surface-container-lowest px-2 py-1.5 text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant font-label focus:outline-none focus:border-primary"
          aria-label="Search domain models"
        />
      </div>

      {/* Model List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {models.length === 0 && (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-on-surface-variant">
            <Icon name="search_off" size={48} className="opacity-40" />
            <span className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest">
              No models found
            </span>
          </div>
        )}

        {models.map((model) => (
          <div
            key={model.id}
            draggable
            onDragStart={(e) => handleDragStart(e, model.name)}
            className="border border-outline-variant p-3 flex flex-col gap-2 hover:bg-surface-container-high transition-colors cursor-grab active:cursor-grabbing shadow-brutalist-soft"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <span className="font-headline text-sm text-on-surface block truncate">
                  {model.name}
                </span>
                <span className="text-xs text-on-surface-variant block mt-0.5">
                  v{model.version}
                </span>
              </div>
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-xs font-label shrink-0 ${industryColors[model.industry]}`}
              >
                <Icon
                  name={industryIcons[model.industry]}
                  size={12}
                />
                {model.industry}
              </span>
            </div>

            <div className="flex items-center gap-3 text-xs text-on-surface-variant">
              <span className="flex items-center gap-1">
                <Icon
                  name="view_in_ar"
                  size={14}
                  className="text-on-surface-variant"
                />
                {model.entities.length} entities
              </span>
              <span className="flex items-center gap-1">
                <Icon
                  name="bolt"
                  size={14}
                  className="text-on-surface-variant"
                />
                {model.events.length} events
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
