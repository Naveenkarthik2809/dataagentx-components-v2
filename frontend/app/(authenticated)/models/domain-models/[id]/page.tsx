"use client";

import { useEffect } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { DomainModelHeader } from "@/components/domain-modeler/domain-model-header";
import { OverviewTab } from "@/components/domain-modeler/overview-tab";
import { useDomainModelerStore } from "@/stores/domain-modeler-store";

export default function DomainModelDetailPage() {
  const params = useParams();
  const id = params.id as string;

  const data = useDomainModelerStore((s) => s.data);
  const selectedItem = useDomainModelerStore((s) => s.selectedItem);
  const setSelected = useDomainModelerStore((s) => s.setSelected);

  useEffect(() => {
    const model = data.find((m) => m.id === id) ?? null;
    setSelected(model);
  }, [id, data, setSelected]);

  if (!selectedItem) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4 p-[var(--content-padding)]">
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
    <div className="p-[var(--content-padding)]">
      <DomainModelHeader model={selectedItem} />

      {/* Stats summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 my-8">
        <div className="bg-surface-container-lowest shadow-brutalist p-5">
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">Entities</span>
          <span className="font-headline text-[length:var(--text-headline-md)] text-on-surface">{selectedItem.entities.length}</span>
        </div>
        <div className="bg-surface-container-lowest shadow-brutalist p-5">
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">Events</span>
          <span className="font-headline text-[length:var(--text-headline-md)] text-on-surface">{selectedItem.events.length}</span>
        </div>
        <div className="bg-surface-container-lowest shadow-brutalist p-5">
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">Rules</span>
          <span className="font-headline text-[length:var(--text-headline-md)] text-on-surface">{selectedItem.rules.length}</span>
        </div>
        <div className="bg-surface-container-lowest shadow-brutalist p-5">
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">Semantic Models</span>
          <span className="font-headline text-[length:var(--text-headline-md)] text-on-surface">{selectedItem.semanticModels.length}</span>
        </div>
      </div>

      {/* Overview content */}
      <OverviewTab model={selectedItem} />
    </div>
  );
}
