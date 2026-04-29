"use client";

import { useState } from "react";
import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";
import { BusinessMappingForm } from "@/components/semantic-architect/business-mapping-form";
import { Icon } from "@/components/ui/icon";

const DATA_TYPE_BADGE: Record<string, string> = {
  currency: "bg-tertiary/20 text-tertiary",
  string: "bg-surface-container-high text-on-surface-variant",
  integer: "bg-primary/10 text-primary",
  decimal: "bg-primary/10 text-primary",
  boolean: "bg-error/10 text-error",
  timestamp: "bg-surface-container-high text-on-surface-variant",
};

export function StepMapping() {
  const tables = useSemanticArchitectStore((s) => s.tables);
  const mappedEntities = useSemanticArchitectStore((s) => s.mappedEntities);
  const selectedMappedEntityId = useSemanticArchitectStore((s) => s.selectedMappedEntityId);
  const selectMappedEntity = useSemanticArchitectStore((s) => s.selectMappedEntity);
  const addMappedEntity = useSemanticArchitectStore((s) => s.addMappedEntity);
  const removeMappedEntity = useSemanticArchitectStore((s) => s.removeMappedEntity);

  const [showAddPanel, setShowAddPanel] = useState(false);
  const [newEntityName, setNewEntityName] = useState("");

  const selectedTables = tables.filter((t) => t.selected);
  const firstTable = selectedTables[0]?.name ?? "table";

  const handleAddEntity = () => {
    if (!newEntityName.trim()) return;
    addMappedEntity({
      businessName: newEntityName,
      dataType: "string",
      entityType: "dimension",
      sqlExpression: `${firstTable}.*`,
      governanceTags: [],
      retentionPolicy: "1 year",
      accessLevel: "All Teams",
      sourceColumns: [],
    });
    setNewEntityName("");
    setShowAddPanel(false);
  };

  return (
    <div className="flex h-full min-h-0 flex-1 overflow-hidden">
      {/* Left panel — entity list */}
      <nav className="flex w-60 shrink-0 flex-col border-r border-outline-variant bg-surface">
        {/* Add button */}
        <div className="border-b border-outline-variant p-3">
          {showAddPanel ? (
            <div className="flex flex-col gap-2">
              <input
                type="text"
                value={newEntityName}
                onChange={(e) => setNewEntityName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleAddEntity()}
                placeholder="Entity name…"
                autoFocus
                className="border border-outline-variant bg-surface-container-lowest px-3 py-1.5 text-[length:var(--text-body-sm)] text-on-surface focus:border-primary focus:outline-none"
              />
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={handleAddEntity}
                  disabled={!newEntityName.trim() || selectedTables.length === 0}
                  className="flex-1 bg-primary py-1.5 font-label text-[length:var(--text-label-sm)] text-on-primary disabled:opacity-50"
                >
                  Add
                </button>
                <button
                  type="button"
                  onClick={() => { setShowAddPanel(false); setNewEntityName(""); }}
                  className="px-3 py-1.5 font-label text-[length:var(--text-label-sm)] text-on-surface-variant hover:bg-surface-container-low"
                >
                  Cancel
                </button>
              </div>
              {selectedTables.length === 0 && (
                <p className="text-[length:var(--text-label-sm)] text-error">Select entities in Step 1 first</p>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowAddPanel(true)}
              className="flex w-full items-center gap-1.5 border border-outline-variant px-3 py-1.5 font-label text-[length:var(--text-label-sm)] text-on-surface transition-colors hover:bg-surface-container-low"
            >
              <Icon name="add" size={16} />
              Add Entity
            </button>
          )}
        </div>

        {/* Entity list */}
        <div className="flex flex-1 flex-col gap-0.5 overflow-auto p-2">
          {mappedEntities.length === 0 && (
            <p className="px-3 py-2 text-[length:var(--text-body-sm)] text-on-surface-variant">
              No entities mapped yet.
            </p>
          )}
          {mappedEntities.map((entity) => {
            const isSelected = entity.id === selectedMappedEntityId;
            return (
              <div
                key={entity.id}
                className={`group flex items-center justify-between gap-1 px-3 py-2 transition-colors ${
                  isSelected
                    ? "border-l-2 border-primary bg-surface-container-low"
                    : "border-l-2 border-transparent hover:bg-surface-container-low"
                }`}
              >
                <button
                  type="button"
                  onClick={() => selectMappedEntity(isSelected ? null : entity.id)}
                  className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-left"
                >
                  <span className={`truncate text-[length:var(--text-body-sm)] ${isSelected ? "font-label text-on-surface" : "text-on-surface-variant"}`}>
                    {entity.businessName}
                  </span>
                  <span className={`rounded-sm px-1.5 py-0.5 font-mono text-[10px] ${DATA_TYPE_BADGE[entity.dataType] ?? "bg-surface-container-high text-on-surface-variant"}`}>
                    {entity.dataType}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => removeMappedEntity(entity.id)}
                  className="shrink-0 p-0.5 text-error opacity-0 transition-opacity hover:bg-error/10 group-hover:opacity-100"
                  aria-label={`Remove ${entity.businessName}`}
                >
                  <Icon name="delete" size={15} />
                </button>
              </div>
            );
          })}
        </div>
      </nav>

      {/* Right panel — entity editor */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <BusinessMappingForm />
      </div>
    </div>
  );
}
