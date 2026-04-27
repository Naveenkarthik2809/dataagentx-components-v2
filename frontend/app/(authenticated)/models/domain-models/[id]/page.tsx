"use client";

import { useEffect, useCallback, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { DomainModelHeader } from "@/components/domain-modeler/domain-model-header";
import { OverviewTab } from "@/components/domain-modeler/overview-tab";
import { EntityMapTab } from "@/components/domain-modeler/entity-map-tab";
import { EventsTab } from "@/components/domain-modeler/events-tab";
import { RulesTab } from "@/components/domain-modeler/rules-tab";
import {
  useDomainModelerStore,
  type DetailTab,
} from "@/stores/domain-modeler-store";

const tabs: { key: DetailTab; label: string; step: number }[] = [
  { key: "overview", label: "Overview", step: 1 },
  { key: "entities", label: "Entities & Models", step: 2 },
  { key: "events", label: "Events", step: 3 },
  { key: "rules", label: "Rules", step: 4 },
];

export default function DomainModelDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const data = useDomainModelerStore((s) => s.data);
  const selectedItem = useDomainModelerStore((s) => s.selectedItem);
  const setSelected = useDomainModelerStore((s) => s.setSelected);
  const activeTab = useDomainModelerStore((s) => s.activeTab);
  const setActiveTab = useDomainModelerStore((s) => s.setActiveTab);
  const markStageComplete = useDomainModelerStore((s) => s.markStageComplete);
  const saveDraft = useDomainModelerStore((s) => s.saveDraft);
  const completedStages = useDomainModelerStore((s) => s.completedStages);
  const draftSavedAt = useDomainModelerStore((s) => s.draftSavedAt);
  const [draftMsg, setDraftMsg] = useState("");

  useEffect(() => {
    const model = data.find((m) => m.id === id) ?? null;
    setSelected(model);
  }, [id, data, setSelected]);

  // Auto-mark overview as complete when model loads (overview has no requirements)
  useEffect(() => {
    if (selectedItem) {
      markStageComplete(selectedItem.id, "overview");
    }
  }, [selectedItem, markStageComplete]);

  const currentIndex = tabs.findIndex((t) => t.key === activeTab);
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex < tabs.length - 1;

  const completed = selectedItem ? completedStages[selectedItem.id] : undefined;

  const isStageAccessible = useCallback((tab: DetailTab) => {
    if (tab === "overview") return true;
    const tabOrder: DetailTab[] = ["overview", "entities", "events", "rules"];
    const idx = tabOrder.indexOf(tab);
    if (idx <= 0) return true;
    const prevTab = tabOrder[idx - 1];
    return completed?.has(prevTab) ?? false;
  }, [completed]);

  const handleTabClick = useCallback((tab: DetailTab) => {
    if (isStageAccessible(tab)) {
      setActiveTab(tab);
    }
  }, [isStageAccessible, setActiveTab]);

  const handleMarkCompleteAndNext = useCallback(() => {
    if (!selectedItem) return;
    markStageComplete(selectedItem.id, activeTab);
    if (hasNext) {
      setActiveTab(tabs[currentIndex + 1].key);
    }
  }, [selectedItem, activeTab, hasNext, currentIndex, markStageComplete, setActiveTab]);

  const goToPrev = useCallback(() => {
    if (hasPrev) setActiveTab(tabs[currentIndex - 1].key);
  }, [hasPrev, currentIndex, setActiveTab]);

  const handleSaveDraft = useCallback(() => {
    if (!selectedItem) return;
    saveDraft(selectedItem.id);
    markStageComplete(selectedItem.id, activeTab);
    setDraftMsg("Draft saved!");
    setTimeout(() => setDraftMsg(""), 2000);
  }, [selectedItem, saveDraft, markStageComplete, activeTab]);

  const lastSaved = selectedItem ? draftSavedAt[selectedItem.id] : undefined;

  if (!selectedItem) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4">
        <p className="font-body text-[length:var(--text-body-lg)] text-on-surface-variant">
          Model not found
        </p>
        <Link href="/models/domain-models"
          className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-primary hover:underline">
          ← Back to Domain Models
        </Link>
      </div>
    );
  }

  return (
    <div className="p-[var(--content-padding)] flex flex-col min-h-full">
      {/* Back navigation — always visible */}
      <Link
        href="/models/domain-models"
        className="flex items-center gap-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-primary hover:underline mb-4 self-start"
      >
        <Icon name="arrow_back" size={16} />
        MODELS / DOMAIN MODELS
      </Link>

      <DomainModelHeader model={selectedItem} />

      {/* Tab bar with step numbers and lock icons */}
      <div className="flex gap-0 border-b border-outline-variant mt-6 mb-6">
        {tabs.map((tab) => {
          const accessible = isStageAccessible(tab.key);
          const isComplete = completed?.has(tab.key) ?? false;
          const isActive = activeTab === tab.key;

          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => handleTabClick(tab.key)}
              disabled={!accessible}
              className={`flex items-center gap-2 px-4 py-3 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
                isActive
                  ? "border-b-2 border-primary text-primary"
                  : accessible
                    ? "text-on-surface-variant hover:text-on-surface"
                    : "text-on-surface-variant/40 cursor-not-allowed"
              }`}
            >
              <span className={`w-5 h-5 flex items-center justify-center text-[10px] font-bold ${
                isActive ? "bg-primary text-on-primary"
                  : isComplete ? "bg-tertiary text-on-primary"
                  : "bg-surface-container-high text-on-surface-variant"
              }`}>
                {isComplete && !isActive ? "✓" : tab.step}
              </span>
              {tab.label}
              {!accessible && <Icon name="lock" size={14} className="ml-1" />}
            </button>
          );
        })}
      </div>

      {/* Active tab content */}
      <div className="flex-1">
        {activeTab === "overview" && <OverviewTab model={selectedItem} />}
        {activeTab === "entities" && <EntityMapTab model={selectedItem} />}
        {activeTab === "events" && <EventsTab model={selectedItem} />}
        {activeTab === "rules" && <RulesTab model={selectedItem} />}
      </div>

      {/* Bottom navigation bar */}
      <div className="flex items-center justify-between mt-8 pt-4 border-t border-outline-variant">
        <div className="flex items-center gap-3">
          <button type="button" onClick={goToPrev} disabled={!hasPrev}
            className="flex items-center gap-1 px-4 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-primary disabled:opacity-30 disabled:cursor-not-allowed transition-colors">
            <Icon name="chevron_left" size={16} />
            Previous
          </button>
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
            STEP {currentIndex + 1} of {tabs.length}
          </span>
          {lastSaved && (
            <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant ml-4">
              Last saved: {new Date(lastSaved).toLocaleTimeString()}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          {draftMsg && (
            <span className="font-label text-[length:var(--text-label-sm)] text-tertiary">
              {draftMsg}
            </span>
          )}
          <button type="button" onClick={handleSaveDraft}
            className="px-4 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest border-2 border-outline text-on-surface hover:border-primary transition-colors">
            SAVE DRAFT
          </button>
          {hasNext ? (
            <button type="button" onClick={handleMarkCompleteAndNext}
              className="flex items-center gap-1 px-6 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest bg-primary text-on-primary shadow-brutalist">
              Next
              <Icon name="chevron_right" size={16} />
            </button>
          ) : (
            <button type="button" onClick={handleSaveDraft}
              className="flex items-center gap-1 px-6 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest bg-primary text-on-primary shadow-brutalist">
              DEPLOY MODEL
              <Icon name="rocket_launch" size={16} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
