"use client";

import { useEffect } from "react";
import { useConnectionWizardStore } from "@/stores/connection-wizard-store";
import { SchemaTree } from "../schema-tree";

// ── SchemaDiscoveryStep ─────────────────────────────────────────────────────

export function SchemaDiscoveryStep() {
  const sourceSchemas = useConnectionWizardStore((s) => s.sourceSchemas);
  const selectedTables = useConnectionWizardStore((s) => s.selectedTables);
  const loadSourceSchemas = useConnectionWizardStore((s) => s.loadSourceSchemas);
  const toggleTableSelection = useConnectionWizardStore((s) => s.toggleTableSelection);

  // Load schemas on mount
  useEffect(() => {
    loadSourceSchemas();
  }, [loadSourceSchemas]);

  const handleTableSelect = (tableId: string) => {
    toggleTableSelection(tableId);
  };

  const handleTableDeselect = (tableId: string) => {
    toggleTableSelection(tableId);
  };

  return (
    <div className="p-6">
      <div className="mb-4">
        <h3 className="font-headline text-[length:var(--text-headline-sm)] font-bold text-on-surface">
          Discover Source Schema
        </h3>
        <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mt-1">
          Browse available schemas and select the tables you want to connect.
        </p>
      </div>

      {/* Selection summary */}
      {selectedTables.length > 0 && (
        <div className="mb-4 px-3 py-2 bg-primary/5 border border-primary/20 font-body text-[length:var(--text-body-sm)] text-primary">
          {selectedTables.length} {selectedTables.length === 1 ? "table" : "tables"} selected
        </div>
      )}

      {/* Schema tree */}
      <SchemaTree
        schemas={sourceSchemas}
        selectedTables={selectedTables}
        onTableSelect={handleTableSelect}
        onTableDeselect={handleTableDeselect}
      />
    </div>
  );
}
