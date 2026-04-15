"use client";

import { useState } from "react";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { Icon } from "@/components/ui/icon";
import { relationships } from "@/lib/mock/generators";

const cardinalities = ["one-to-one", "one-to-many", "many-to-many"] as const;
const integrityRules = ["cascade", "restrict", "set_null", "no_action"] as const;

export default function RelationshipsPage() {
  const [selected, setSelected] = useState(relationships[0]);

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">
        Relationships
      </h1>

      {/* Canvas area */}
      <div className="canvas-dot-grid relative min-h-[480px] border border-outline-variant mb-4 overflow-hidden">
        {/* Source entity card */}
        <div className="absolute left-12 top-1/2 -translate-y-1/2 bg-surface-container-lowest shadow-brutalist p-5 min-w-[200px]">
          <div className="flex items-center gap-2 mb-3">
            <Icon name="table_chart" size={20} className="text-primary" />
            <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">
              {selected.sourceEntity}
            </span>
          </div>
          <div className="space-y-1 text-on-surface-variant font-label text-[length:var(--text-label-sm)]">
            <div>Field: <span className="text-on-surface">{selected.sourceField}</span></div>
            <div>Type: <span className="text-on-surface">Primary Key</span></div>
          </div>
        </div>

        {/* SVG connection line */}
        <svg className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
          <line x1="260" y1="50%" x2="calc(100% - 260)" y2="50%" stroke="var(--color-primary)" strokeWidth="2" strokeDasharray="6 4" />
          <polygon points="calc(100% - 265),46% calc(100% - 250),50% calc(100% - 265),54%" fill="var(--color-primary)" />
        </svg>

        {/* Cardinality label */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-surface-container px-3 py-1 shadow-brutalist">
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-primary">
            {selected.cardinality}
          </span>
        </div>

        {/* Target entity card */}
        <div className="absolute right-12 top-1/2 -translate-y-1/2 bg-surface-container-lowest shadow-brutalist p-5 min-w-[200px]">
          <div className="flex items-center gap-2 mb-3">
            <Icon name="table_chart" size={20} className="text-tertiary" />
            <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">
              {selected.targetEntity}
            </span>
          </div>
          <div className="space-y-1 text-on-surface-variant font-label text-[length:var(--text-label-sm)]">
            <div>Field: <span className="text-on-surface">{selected.targetField}</span></div>
            <div>Type: <span className="text-on-surface">Foreign Key</span></div>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
        {/* Relationship selector */}
        <div className="bg-surface-container-lowest shadow-brutalist p-4">
          <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-2">
            Relationship
          </label>
          <select
            value={selected.id}
            onChange={(e) => setSelected(relationships.find((r) => r.id === e.target.value) ?? relationships[0])}
            className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
          >
            {relationships.map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </select>
        </div>

        {/* Cardinality */}
        <div className="bg-surface-container-lowest shadow-brutalist p-4">
          <span className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-2">
            Cardinality
          </span>
          <div className="space-y-1">
            {cardinalities.map((c) => (
              <label key={c} className="flex items-center gap-2 font-body text-[length:var(--text-body-md)] text-on-surface cursor-pointer">
                <input type="radio" name="cardinality" checked={selected.cardinality === c} readOnly className="accent-[var(--color-primary)]" />
                {c}
              </label>
            ))}
          </div>
        </div>

        {/* Integrity rule */}
        <div className="bg-surface-container-lowest shadow-brutalist p-4">
          <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-2">
            Integrity Rule
          </label>
          <select
            value={selected.integrityRule}
            onChange={() => {}}
            className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
          >
            {integrityRules.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Footer details */}
      <div className="bg-surface-container-lowest shadow-brutalist p-4 flex items-center justify-between">
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
          Created: {new Date(selected.createdAt).toLocaleDateString()}
        </span>
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
          Total Relationships: {relationships.length}
        </span>
      </div>
    </div>
  );
}
