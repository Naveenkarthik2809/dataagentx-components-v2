"use client";

import { useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { useSemanticModelStore, type SemanticTable } from "@/stores/semantic-model-store";

export default function SemanticModelTablesPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const data = useSemanticModelStore((s) => s.data);
  const setSelected = useSemanticModelStore((s) => s.setSelected);
  const selectedItem = useSemanticModelStore((s) => s.selectedItem);
  const modelTables = useSemanticModelStore((s) => s.modelTables);
  const removeTableFromModel = useSemanticModelStore((s) => s.removeTableFromModel);
  const loadWizardForEdit = useSemanticModelStore((s) => s.loadWizardForEdit);

  useEffect(() => {
    const model = data.find((m) => m.id === id) ?? null;
    setSelected(model);
  }, [id, data, setSelected]);

  const model = selectedItem;
  const tables: SemanticTable[] = modelTables[id] ?? [];

  const handleDelete = useCallback(
    (tableId: string) => removeTableFromModel(id, tableId),
    [id, removeTableFromModel],
  );

  const handleEdit = () => {
    if (!model) return;
    loadWizardForEdit(model);
    router.push(`/models/semantic/tables?mode=edit&id=${model.id}`);
  };

  if (!model) return <div className="p-8 text-on-surface-variant">Loading...</div>;

  return (
    <div className="p-[var(--content-padding)]">
      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6 border-b border-outline-variant/15 pb-6 mb-8">
        <div>
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-primary block mb-1">
            {model.name}
          </span>
          <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface">Source Tables</h1>
        </div>
        <div className="flex items-center gap-3">
          <span className="bg-surface-container-high px-3 py-1.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant flex items-center gap-2">
            <Icon name="commit" size={16} /> {model.version}
          </span>
          <button type="button" onClick={handleEdit}
            className="flex items-center gap-2 bg-primary text-on-primary px-5 py-2 font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist">
            <Icon name="edit" size={16} /> Edit Tables
          </button>
        </div>
      </header>

      <div className="flex flex-col gap-4">
        <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface">
          Selected Tables ({tables.length})
        </h3>
        <div className="bg-surface-container-lowest shadow-brutalist p-4 flex flex-col gap-3 border border-outline-variant/15">
          {tables.map((table) => (
            <div key={table.id} className="flex items-center justify-between p-4 border border-outline-variant/15 bg-surface-container-lowest hover:border-outline-variant/40 transition-colors">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 bg-surface-container-low flex items-center justify-center border border-outline-variant/15">
                  <Icon name="table_chart" size={20} className="text-primary" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-on-surface">{table.name}</h4>
                  <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
                    {table.schema} · {table.connectionName} · {table.columnCount} cols · {table.rows} rows
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => handleDelete(table.id)}
                className="text-on-surface-variant hover:text-error p-2 transition-colors">
                <Icon name="delete" size={18} />
              </button>
            </div>
          ))}
          {tables.length === 0 && (
            <div className="border-2 border-dashed border-outline-variant/30 p-12 text-center">
              <Icon name="table_chart" size={48} className="text-on-surface-variant/40 mb-4 mx-auto" />
              <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant mb-4">
                No tables selected yet.
              </p>
              <button type="button" onClick={handleEdit}
                className="bg-primary text-on-primary px-5 py-2 font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist">
                Select Tables
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
