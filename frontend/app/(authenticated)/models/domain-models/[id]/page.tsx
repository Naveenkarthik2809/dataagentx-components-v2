"use client";

import { useEffect } from "react";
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

const tabs: { key: DetailTab; label: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "entities", label: "Entities & Models" },
  { key: "events", label: "Events" },
  { key: "rules", label: "Rules" },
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

  useEffect(() => {
    const model = data.find((m) => m.id === id) ?? null;
    setSelected(model);
  }, [id, data, setSelected]);

  if (!selectedItem) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4">
        <p className="font-body text-[length:var(--text-body-lg)] text-on-surface-variant">
          Model not found
        </p>
        <Link
          href="/models/domain-models"
          className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-primary hover:underline"
        >
          ← Back to Domain Models
        </Link>
      </div>
    );
  }

  return (
    <div className="p-[var(--content-padding)] flex flex-col gap-6">
      {/* Back navigation */}
      <button
        type="button"
        onClick={() => router.push("/models/domain-models")}
        className="flex items-center gap-1 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-primary transition-colors self-start"
      >
        <Icon name="arrow_back" size={16} />
        Back to Domain Models
      </button>

      <DomainModelHeader model={selectedItem} />

      {/* Tab bar */}
      <div className="flex gap-0 border-b border-outline-variant">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`px-4 py-3 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
              activeTab === tab.key
                ? "border-b-2 border-primary text-primary"
                : "text-on-surface-variant"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Active tab content */}
      {activeTab === "overview" && <OverviewTab model={selectedItem} />}
      {activeTab === "entities" && <EntityMapTab model={selectedItem} />}
      {activeTab === "events" && <EventsTab model={selectedItem} />}
      {activeTab === "rules" && <RulesTab model={selectedItem} />}
    </div>
  );
}
