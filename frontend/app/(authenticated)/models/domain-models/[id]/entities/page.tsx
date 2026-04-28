"use client";

import { useEffect, useCallback, useMemo } from "react";
import { useParams } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { SourceTableCard } from "@/components/domain-modeler/source-table-card";
import { SemanticModelCard } from "@/components/domain-modeler/semantic-model-card";
import { useDomainModelerStore } from "@/stores/domain-modeler-store";
import { ModelStepper } from "@/components/domain-modeler/model-stepper";
import type { SourceTable } from "@/lib/mock/generators/domain-models";

export default function ModelEntitiesPage() {
  const params = useParams();
  const id = params.id as string;
  const data = useDomainModelerStore((s) => s.data);
  const setSelected = useDomainModelerStore((s) => s.setSelected);
  const selectedItem = useDomainModelerStore((s) => s.selectedItem);
  const removeSourceTableFromModel = useDomainModelerStore((s) => s.removeSourceTableFromModel);

  useEffect(() => {
    const model = data.find((m) => m.id === id) ?? null;
    setSelected(model);
  }, [id, data, setSelected]);

  const model = selectedItem;
  const sourceTables: SourceTable[] = useMemo(
    () => model?.entities.flatMap((e) => e.sourceTables) ?? [],
    [model],
  );

  const handleDeleteTable = useCallback((tableId: string) => {
    if (model) removeSourceTableFromModel(model.id, tableId);
  }, [model, removeSourceTableFromModel]);

  if (!model) return <div className="p-8 text-on-surface-variant">Loading...</div>;

  return (
    <div className="p-[var(--content-padding)]">
      <ModelStepper modelId={model.id} />
      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6 border-b border-outline-variant/15 pb-6 mb-8">
        <div>
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-primary block mb-1">
            {model.name}
          </span>
          <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface">Entity Map</h1>
        </div>
        <span className="bg-surface-container-high px-3 py-1.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant flex items-center gap-2">
          <Icon name="commit" size={16} /> v{model.version}
        </span>
      </header>

      <div className="grid grid-cols-12 gap-8">
        <div className="col-span-12 xl:col-span-8 flex flex-col gap-4">
          <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface">Source Tables</h3>
          <div className="bg-surface-container-lowest shadow-brutalist p-4 flex flex-col gap-3 border border-outline-variant/15">
            {sourceTables.map((table) => (
              <SourceTableCard key={table.id} table={table} onDelete={() => handleDeleteTable(table.id)} />
            ))}
            {sourceTables.length === 0 && (
              <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant py-8 text-center">No source tables.</p>
            )}
          </div>
        </div>
        <div className="col-span-12 xl:col-span-4 flex flex-col gap-4">
          <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface">Semantic Models</h3>
          <div className="flex flex-col gap-3">
            {model.semanticModels.map((sm) => (
              <SemanticModelCard key={sm.id} model={sm} />
            ))}
            {model.semanticModels.length === 0 && (
              <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant py-8 text-center">No semantic models.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
