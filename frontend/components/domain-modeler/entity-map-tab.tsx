"use client";

import { Icon } from "@/components/ui/icon";
import { SourceTableCard } from "./source-table-card";
import { SemanticModelCard } from "./semantic-model-card";
import type { DomainModel, SourceTable } from "@/lib/mock/generators";
import { mockId } from "@/lib/mock/generators/helpers";
import { useDomainModelerStore } from "@/stores/domain-modeler-store";

interface EntityMapTabProps {
  model: DomainModel;
}

export function EntityMapTab({ model }: EntityMapTabProps) {
  const addSourceTableToModel = useDomainModelerStore((s) => s.addSourceTableToModel);
  const removeSourceTableFromModel = useDomainModelerStore((s) => s.removeSourceTableFromModel);

  const sourceTables: SourceTable[] = model.entities.flatMap((e) => e.sourceTables);

  const handleAddTable = () => {
    if (model.entities.length === 0) return;
    const newTable: SourceTable = {
      id: mockId("st"),
      name: `new_table_${Date.now().toString(36)}`,
      databaseType: "PostgreSQL",
      columnCount: 0,
      linkedSemanticModelId: null,
    };
    addSourceTableToModel(model.id, 0, newTable);
  };

  return (
    <div className="flex gap-8">
      {/* Source Tables */}
      <div className="flex-1">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface">
            Source Tables
          </h3>
          <button
            type="button"
            onClick={handleAddTable}
            className="flex items-center gap-1 bg-primary text-on-primary px-4 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist"
          >
            <Icon name="add" size={18} />
            ADD TABLE
          </button>
        </div>
        <div className="bg-surface-container-lowest shadow-brutalist p-4 flex flex-col gap-3">
          {sourceTables.map((table) => (
            <SourceTableCard
              key={table.id}
              table={table}
              onDelete={() => removeSourceTableFromModel(model.id, table.id)}
            />
          ))}
          {sourceTables.length === 0 && (
            <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant py-8 text-center">
              No source tables yet
            </p>
          )}
        </div>
      </div>

      {/* Semantic Models */}
      <div className="flex-1">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface">
            Semantic Models
          </h3>
          <button
            type="button"
            className="flex items-center gap-1 border-2 border-outline text-on-surface px-4 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest hover:border-primary hover:text-primary transition-colors"
          >
            <Icon name="link" size={18} />
            LINK
          </button>
        </div>
        <div className="flex flex-col gap-3">
          {model.semanticModels.map((sm) => (
            <SemanticModelCard key={sm.id} model={sm} />
          ))}
        </div>
      </div>
    </div>
  );
}
