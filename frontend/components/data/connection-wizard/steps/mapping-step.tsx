"use client";

import { useMemo } from "react";
import { useConnectionWizardStore } from "@/stores/connection-wizard-store";
import type {
  SourceTable,
  ColumnMapping,
} from "@/lib/mock/generators/connection-wizard";
import { MappingFlow } from "../mapping-flow/mapping-flow";

// ── MappingStep ─────────────────────────────────────────────────────────────

export function MappingStep() {
  const selectedTables = useConnectionWizardStore((s) => s.selectedTables);
  const sourceSchemas = useConnectionWizardStore((s) => s.sourceSchemas);
  const targetTables = useConnectionWizardStore((s) => s.targetTables);
  const mappings = useConnectionWizardStore((s) => s.mappings);
  const addMapping = useConnectionWizardStore((s) => s.addMapping);
  const removeMapping = useConnectionWizardStore((s) => s.removeMapping);

  // Resolve selected table IDs to actual SourceTable objects
  const resolvedSourceTables: SourceTable[] = useMemo(() => {
    const tables: SourceTable[] = [];
    for (const schema of sourceSchemas) {
      for (const table of schema.tables) {
        if (selectedTables.includes(table.id)) {
          tables.push(table);
        }
      }
    }
    return tables;
  }, [sourceSchemas, selectedTables]);

  const handleMappingCreate = (mapping: ColumnMapping) => {
    addMapping(mapping);
  };

  const handleMappingRemove = (mappingId: string) => {
    removeMapping(mappingId);
  };

  return (
    <div className="p-6">
      <div className="mb-4">
        <h3 className="font-headline text-[length:var(--text-headline-sm)] font-bold text-on-surface">
          Column Mapping
        </h3>
        <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mt-1">
          Connect source columns to target columns by dragging from right handles
          to left handles. Primary key columns must be mapped.
        </p>
      </div>

      {/* Summary */}
      <div className="flex items-center gap-4 mb-4">
        <span className="font-label text-[length:var(--text-label-md)] text-on-surface-variant">
          {resolvedSourceTables.length} source{" "}
          {resolvedSourceTables.length === 1 ? "table" : "tables"}
        </span>
        <span className="font-label text-[length:var(--text-label-md)] text-on-surface-variant">
          →
        </span>
        <span className="font-label text-[length:var(--text-label-md)] text-on-surface-variant">
          {targetTables.length} target{" "}
          {targetTables.length === 1 ? "table" : "tables"}
        </span>
        <span className="font-label text-[length:var(--text-label-md)] text-primary ml-auto">
          {mappings.length} {mappings.length === 1 ? "mapping" : "mappings"}
        </span>
      </div>

      {/* Mapping Flow Canvas */}
      <MappingFlow
        sourceTables={resolvedSourceTables}
        targetTables={targetTables}
        mappings={mappings}
        onMappingCreate={handleMappingCreate}
        onMappingRemove={handleMappingRemove}
      />
    </div>
  );
}
