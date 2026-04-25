"use client";

import { useState, useMemo } from "react";
import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";
import { SchemaBrowser } from "@/components/semantic-architect/schema-browser";
import { BusinessMappingForm } from "@/components/semantic-architect/business-mapping-form";
import { GovernanceTag } from "@/components/semantic-architect/governance-tag";
import { Icon } from "@/components/ui/icon";

export function StepMapping() {
  const tables = useSemanticArchitectStore((s) => s.tables);
  const mappedEntities = useSemanticArchitectStore((s) => s.mappedEntities);
  const selectedMappedEntityId = useSemanticArchitectStore((s) => s.selectedMappedEntityId);
  const selectMappedEntity = useSemanticArchitectStore((s) => s.selectMappedEntity);
  const addMappedEntity = useSemanticArchitectStore((s) => s.addMappedEntity);
  const removeMappedEntity = useSemanticArchitectStore((s) => s.removeMappedEntity);

  const [showPanel, setShowPanel] = useState(false);
  const [newEntityName, setNewEntityName] = useState("");
  const [selectedColumns, setSelectedColumns] = useState<{ table: string; column: string }[]>([]);

  const selectedTables = useMemo(() => tables.filter((t) => t.selected), [tables]);

  const toggleColumn = (table: string, column: string) => {
    setSelectedColumns((prev) => {
      const exists = prev.some((c) => c.table === table && c.column === column);
      if (exists) return prev.filter((c) => !(c.table === table && c.column === column));
      return [...prev, { table, column }];
    });
  };

  const closePanel = () => {
    setShowPanel(false);
    setNewEntityName("");
    setSelectedColumns([]);
  };

  const handleAddEntity = () => {
    if (!newEntityName.trim() || selectedColumns.length === 0) return;
    const sqlExpr = selectedColumns.map((c) => `${c.table}.${c.column}`).join(", ");
    addMappedEntity({
      businessName: newEntityName,
      dataType: "string",
      sqlExpression: sqlExpr,
      governanceTags: [],
      retentionPolicy: "1 year",
      accessLevel: "All Teams",
      sourceColumns: selectedColumns,
    });
    closePanel();
  };

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left panel — Schema Browser */}
        <div className="w-64 shrink-0 border-r border-outline-variant bg-surface">
          <SchemaBrowser />
        </div>

        {/* Main area — shrinks when right panel is open */}
        <div className="min-w-0 flex-1 overflow-auto p-6">
          {selectedMappedEntityId && <BusinessMappingForm />}

          <section className={selectedMappedEntityId ? "mt-8" : ""}>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-label text-on-surface">Mapped Business Entities</h3>
              <button
                type="button"
                onClick={() => setShowPanel(true)}
                className="inline-flex items-center gap-1 bg-primary px-3 py-1.5 font-label text-[length:var(--text-label-sm)] text-on-primary"
              >
                <Icon name="add" size={16} />
                Add Entity
              </button>
            </div>

            <div className="flex flex-col gap-2">
              {mappedEntities.map((entity) => {
                const isSelected = entity.id === selectedMappedEntityId;
                return (
                  <div
                    key={entity.id}
                    className={`flex items-center justify-between border p-3 transition-colors ${
                      isSelected
                        ? "border-primary bg-primary/5"
                        : "border-outline-variant bg-surface-container-lowest"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => selectMappedEntity(isSelected ? null : entity.id)}
                      className="flex-1 text-left"
                    >
                      <span className="font-label text-on-surface">{entity.businessName}</span>
                      <span className="ml-3 text-[length:var(--text-body-sm)] text-on-surface-variant">{entity.dataType}</span>
                    </button>
                    <div className="flex items-center gap-2">
                      <div className="flex gap-1">
                        {entity.governanceTags.map((tag) => (
                          <GovernanceTag key={tag} tag={tag} active onToggle={() => {}} />
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeMappedEntity(entity.id)}
                        className="p-1 text-error transition-colors hover:bg-error/10"
                        aria-label={`Remove ${entity.businessName}`}
                      >
                        <Icon name="delete" size={18} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right inline panel — pushes main content */}
        {showPanel && (
          <div className="flex w-[380px] shrink-0 flex-col border-l border-outline-variant bg-surface">
            <div className="flex items-center justify-between border-b border-outline-variant px-5 py-4">
              <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface">
                Add Business Entity
              </h3>
              <button type="button" onClick={closePanel} className="p-1 text-on-surface-variant hover:text-on-surface">
                <Icon name="close" size={20} />
              </button>
            </div>

            <div className="flex-1 overflow-auto px-5 py-4">
              <label className="mb-4 flex flex-col gap-1">
                <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                  Business Name
                </span>
                <input
                  type="text"
                  value={newEntityName}
                  onChange={(e) => setNewEntityName(e.target.value)}
                  placeholder="e.g. Patient Full Name"
                  className="border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface focus:border-primary focus:outline-none"
                />
              </label>

              <div className="mb-4">
                <span className="mb-2 block font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                  Select Source Columns
                </span>
                {selectedTables.length === 0 ? (
                  <p className="text-[length:var(--text-body-sm)] text-on-surface-variant">
                    No tables selected in Step 1.
                  </p>
                ) : (
                  <div className="overflow-auto border border-outline-variant">
                    {selectedTables.map((table) => (
                      <div key={table.id} className="border-b border-outline-variant last:border-b-0">
                        <div className="bg-surface-container-low px-3 py-2 font-label text-[length:var(--text-label-sm)] text-on-surface">
                          {table.name}
                        </div>
                        <div className="flex flex-col">
                          {table.columns.map((col) => {
                            const isChecked = selectedColumns.some(
                              (c) => c.table === table.name && c.column === col.name,
                            );
                            return (
                              <label
                                key={col.name}
                                className="flex items-center gap-2 px-3 py-1.5 text-[length:var(--text-body-sm)] hover:bg-surface-container-low"
                              >
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => toggleColumn(table.name, col.name)}
                                  className="accent-primary"
                                />
                                <span className="text-on-surface">{col.name}</span>
                                <span className="ml-auto font-mono text-[length:var(--text-label-sm)] text-on-surface-variant">
                                  {col.type}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {selectedColumns.length > 0 && (
                <div className="mb-4 text-[length:var(--text-body-sm)] text-on-surface-variant">
                  Selected: {selectedColumns.map((c) => `${c.table}.${c.column}`).join(", ")}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-outline-variant px-5 py-4">
              <button
                type="button"
                onClick={closePanel}
                className="border border-outline-variant bg-surface px-4 py-2 font-label text-[length:var(--text-label-sm)] text-on-surface"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAddEntity}
                disabled={!newEntityName.trim() || selectedColumns.length === 0}
                className="bg-primary px-4 py-2 font-label text-[length:var(--text-label-sm)] text-on-primary disabled:opacity-50"
              >
                Add Entity
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
