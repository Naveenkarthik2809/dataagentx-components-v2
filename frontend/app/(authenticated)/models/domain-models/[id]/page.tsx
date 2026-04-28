"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { useDomainModelerStore } from "@/stores/domain-modeler-store";
import { useModelCreationStore } from "@/stores/model-creation-store";
import { ModelStepper } from "@/components/domain-modeler/model-stepper";

export default function DomainModelDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const data = useDomainModelerStore((s) => s.data);
  const selectedItem = useDomainModelerStore((s) => s.selectedItem);
  const setSelected = useDomainModelerStore((s) => s.setSelected);
  const loadForEdit = useModelCreationStore((s) => s.loadForEdit);

  useEffect(() => {
    const model = data.find((m) => m.id === id) ?? null;
    setSelected(model);
  }, [id, data, setSelected]);

  const handleEdit = () => {
    if (!selectedItem) return;
    loadForEdit(selectedItem);
    router.push(`/models/domain-models/entities?mode=edit&id=${selectedItem.id}`);
  };

  if (!selectedItem) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4 p-[var(--content-padding)]">
        <p className="font-body text-[length:var(--text-body-lg)] text-on-surface-variant">Model not found</p>
        <Link href="/models/domain-models" className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-primary hover:underline">
          ← Back to Domain Models
        </Link>
      </div>
    );
  }

  const model = selectedItem;
  const baseHref = `/models/domain-models/${model.id}`;

  const tabs = [
    { label: "Overview", href: baseHref, active: true },
    { label: "Entities & Models", href: `${baseHref}/entities`, active: false },
    { label: "Events", href: `${baseHref}/events`, active: false },
    { label: "Actions", href: `${baseHref}/actions`, active: false },
  ];

  return (
    <div className="p-[var(--content-padding)]">
      {/* Stepper */}
      <ModelStepper modelId={model.id} />

      {/* Page Header */}
      <div className="mb-10 max-w-5xl">
        <div className="flex items-center gap-3 mb-4">
          {model.tags[0] && (
            <span className="bg-surface-container-high text-on-surface px-3 py-1 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest border border-outline-variant/15">
              {model.tags[0]}
            </span>
          )}
          <span className="flex items-center gap-1.5 font-label text-[length:var(--text-label-sm)] text-on-surface-variant uppercase tracking-widest">
            <span className="w-2 h-2 bg-primary inline-block" />
            Active Model
          </span>
        </div>
        <h1 className="font-headline text-[length:var(--text-display-lg)] font-bold text-on-surface tracking-tight leading-none mb-6">
          {model.name}
        </h1>
        <p className="font-body text-lg text-on-surface-variant max-w-3xl leading-relaxed border-l-4 border-outline-variant/30 pl-6">
          {model.description}
        </p>
        <button type="button" onClick={handleEdit}
          className="mt-6 flex items-center gap-2 bg-primary text-on-primary px-6 py-3 font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist">
          <Icon name="edit" size={18} />
          Edit Model
        </button>
      </div>

      {/* Tab Bar */}
      <div className="flex border-b-2 border-outline-variant/15 mb-10 overflow-x-auto">
        {tabs.map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            className={`px-8 py-4 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest -mb-[2px] transition-colors whitespace-nowrap ${
              tab.active
                ? "text-primary border-b-4 border-primary bg-surface-container-lowest"
                : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      {/* Bento Grid: Metrics + Version History */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
        {/* Metric Cards */}
        <div className="xl:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Total Entities */}
          <div className="bg-surface-container-lowest p-8 border border-outline-variant/15 hover:shadow-brutalist transition-shadow cursor-pointer group">
            <div className="flex justify-between items-start mb-10">
              <h3 className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant group-hover:text-primary transition-colors">
                Total Entities
              </h3>
              <Icon name="database" size={22} className="text-on-surface-variant/30" />
            </div>
            <div className="flex items-end gap-3">
              <span className="font-headline text-6xl font-bold tracking-tighter text-on-surface">
                {model.entities.length.toLocaleString()}
              </span>
              <span className="font-label text-[length:var(--text-label-sm)] text-primary font-bold mb-2">
                +{model.entities.length} mapped
              </span>
            </div>
          </div>

          {/* Active Events */}
          <div className="bg-surface-container-lowest p-8 border border-outline-variant/15 hover:shadow-brutalist transition-shadow cursor-pointer group relative overflow-hidden">
            <div className="absolute -right-12 -top-12 w-48 h-48 bg-surface-container-low opacity-50 rotate-45" />
            <div className="relative z-10">
              <div className="flex justify-between items-start mb-10">
                <h3 className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant group-hover:text-primary transition-colors">
                  Active Events
                </h3>
                <Icon name="bolt" size={22} className="text-on-surface-variant/30" />
              </div>
              <div className="flex items-end gap-3">
                <span className="font-headline text-6xl font-bold tracking-tighter text-on-surface">
                  {model.events.length}
                </span>
                <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant mb-2">
                  Streaming
                </span>
              </div>
            </div>
          </div>

          {/* Semantic Models */}
          <div className="bg-surface-container-lowest p-8 border border-outline-variant/15 hover:shadow-brutalist transition-shadow cursor-pointer group">
            <div className="flex justify-between items-start mb-10">
              <h3 className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant group-hover:text-primary transition-colors">
                Semantic Models
              </h3>
              <Icon name="account_tree" size={22} className="text-on-surface-variant/30" />
            </div>
            <div className="flex items-end gap-3">
              <span className="font-headline text-6xl font-bold tracking-tighter text-on-surface">
                {model.semanticModels.length}
              </span>
              <span className="font-label text-[length:var(--text-label-sm)] text-primary font-bold mb-2">
                100% Mapped
              </span>
            </div>
          </div>

          {/* Conformance Rules */}
          <div className="bg-surface-container-lowest p-8 border border-outline-variant/15 hover:shadow-brutalist transition-shadow cursor-pointer group">
            <div className="flex justify-between items-start mb-10">
              <h3 className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant group-hover:text-primary transition-colors">
                Conformance Rules
              </h3>
              <Icon name="rule" size={22} className="text-on-surface-variant/30" />
            </div>
            <div className="flex items-end gap-3">
              <span className="font-headline text-6xl font-bold tracking-tighter text-on-surface">
                {model.rules.length}
              </span>
              <span className="font-label text-[length:var(--text-label-sm)] text-error font-bold mb-2">
                {model.rules.length > 0 ? "3 Failing" : "0 Failing"}
              </span>
            </div>
          </div>
        </div>

        {/* Version History Panel */}
        <div className="xl:col-span-4 bg-surface-container-lowest border border-outline-variant/15 shadow-brutalist">
          <div className="p-6 border-b border-outline-variant/15 bg-surface-container-low flex justify-between items-center">
            <h2 className="font-headline font-bold text-lg text-on-surface tracking-tight">Version History</h2>
            <button className="text-primary font-label text-[length:var(--text-label-sm)] font-bold uppercase tracking-widest hover:text-primary/70 transition-colors">
              View All
            </button>
          </div>
          <div className="p-6 flex flex-col gap-6">
            {model.versionHistory.slice(0, 3).map((entry, index) => (
              <div key={entry.version} className={`relative pl-6 border-l-2 ${index === 0 ? "border-primary" : "border-outline-variant/30"}`}>
                <div className={`absolute w-3 h-3 -left-[7px] top-1 ${index === 0 ? "bg-primary" : "bg-outline-variant/50"}`} />
                <div className="flex justify-between items-start mb-1">
                  <span className="font-label text-sm font-bold text-on-surface">
                    v{entry.version}{index === 0 ? " (Current)" : ""}
                  </span>
                  <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                    {new Date(entry.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                  </span>
                </div>
                <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
                  {entry.description}
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <div className="w-5 h-5 bg-surface-container-highest flex items-center justify-center font-label text-[10px] font-bold">
                    {entry.author.charAt(0).toUpperCase()}
                  </div>
                  <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                    by {entry.author.split("@")[0]}
                  </span>
                </div>
              </div>
            ))}
          </div>
          <div className="p-4 border-t border-outline-variant/15">
            <button className="w-full bg-surface text-on-surface border border-outline-variant/30 py-3 px-4 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest hover:bg-surface-container-low transition-colors">
              Compare Versions
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
