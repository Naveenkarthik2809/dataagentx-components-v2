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
  const toggleMappedEntityEnabled = useSemanticArchitectStore((s) => s.toggleMappedEntityEnabled);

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
      enabled: true,
    });
    setNewEntityName("");
    setShowAddPanel(false);
  };

  const isAddDisabled = selectedTables.length === 0;

  return (
    <div className="flex h-full min-h-0 flex-1 overflow-hidden">
      {/* Left panel — entity list */}
      <nav className="flex w-60 shrink-0 flex-col border-r border-outline-variant bg-surface">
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
                  onClick={(e) => { e.stopPropagation(); toggleMappedEntityEnabled(entity.id); }}
                  className="shrink-0 w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: entity.enabled ? 'var(--color-primary)' : 'var(--color-on-surface-variant)' }}
                  aria-label={`${entity.enabled ? 'Disable' : 'Enable'} ${entity.businessName}`}
                />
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

          {/* Inline add row */}
          {showAddPanel ? (
            <div className="flex items-center gap-1 px-3 py-2 border-l-2 border-transparent">
              <Icon name="add" size={16} className="shrink-0 text-on-surface-variant" />
              <input
                type="text"
                value={newEntityName}
                onChange={(e) => setNewEntityName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleAddEntity();
                  if (e.key === "Escape") { setShowAddPanel(false); setNewEntityName(""); }
                }}
                placeholder="Entity name…"
                autoFocus
                className="min-w-0 flex-1 border-b border-outline-variant bg-transparent text-[length:var(--text-body-sm)] text-on-surface focus:border-primary focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddEntity}
                disabled={!newEntityName.trim()}
                className="shrink-0 p-0.5 text-primary disabled:opacity-50"
                aria-label="Confirm add entity"
              >
                <Icon name="check" size={16} />
              </button>
              <button
                type="button"
                onClick={() => { setShowAddPanel(false); setNewEntityName(""); }}
                className="shrink-0 p-0.5 text-on-surface-variant hover:text-on-surface"
                aria-label="Cancel add entity"
              >
                <Icon name="close" size={16} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => !isAddDisabled && setShowAddPanel(true)}
              disabled={isAddDisabled}
              className={`flex items-center gap-1.5 px-3 py-2 text-[length:var(--text-body-sm)] text-on-surface-variant transition-colors border-l-2 border-transparent ${
                isAddDisabled
                  ? "opacity-50 cursor-not-allowed"
                  : "hover:bg-surface-container-low cursor-pointer"
              }`}
              title={isAddDisabled ? "Select tables in Step 1 first" : undefined}
            >
              <Icon name="add" size={16} />
              {isAddDisabled ? "Select tables in Step 1 first" : "Add"}
            </button>
          )}
        </div>
      </nav>

      {/* Right panel — entity editor */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <BusinessMappingForm />
      </div>
    </div>
  );
}
