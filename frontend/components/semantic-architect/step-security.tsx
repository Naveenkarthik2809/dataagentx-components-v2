"use client";

import { useMemo } from "react";
import { Icon } from "@/components/ui/icon";
import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";
import type { MaskingPattern } from "@/lib/semantic-architect/types";

const MASKING_OPTIONS: MaskingPattern[] = [
  "none", "full", "partial", "hash", "redact",
];

export function StepSecurity() {
  const tables = useSemanticArchitectStore((s) => s.tables);
  const rlsRules = useSemanticArchitectStore((s) => s.rlsRules);
  const roleAssignments = useSemanticArchitectStore((s) => s.roleAssignments);
  const columnMaskings = useSemanticArchitectStore((s) => s.columnMaskings);
  const toggleRoleEntityAccess = useSemanticArchitectStore((s) => s.toggleRoleEntityAccess);
  const updateColumnMasking = useSemanticArchitectStore((s) => s.updateColumnMasking);
  const addRlsRule = useSemanticArchitectStore((s) => s.addRlsRule);
  const removeRlsRule = useSemanticArchitectStore((s) => s.removeRlsRule);
  const updateRlsRule = useSemanticArchitectStore((s) => s.updateRlsRule);

  const selectedTables = useMemo(() => tables.filter((t) => t.selected), [tables]);
  const firstTable = selectedTables[0]?.name ?? "";

  // Derive all columns from selected tables for masking
  const allColumns = useMemo(
    () =>
      selectedTables.flatMap((t) =>
        t.columns.map((c) => ({ table: t.name, column: c.name, type: c.type })),
      ),
    [selectedTables],
  );

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex-1 overflow-auto p-6">
        <div className="flex flex-col gap-8">

      {/* Row-Level Security */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-label text-on-surface">
            <Icon name="lock" size={18} className="mr-1 align-text-bottom text-primary" />
            Row-Level Security
          </h3>
          <button
            type="button"
            onClick={() =>
              addRlsRule({
                name: "New RLS Rule",
                entity: firstTable,
                condition: "column = CURRENT_USER()",
                role: "Viewer",
              })
            }
            disabled={selectedTables.length === 0}
            className="inline-flex items-center gap-1 bg-primary px-3 py-1.5 font-label text-[length:var(--text-label-sm)] text-on-primary disabled:opacity-50"
          >
            <Icon name="add" size={16} />
            Add Rule
          </button>
        </div>

        {rlsRules.length === 0 && (
          <p className="text-[length:var(--text-body-sm)] text-on-surface-variant">
            No RLS rules defined. Add rules to restrict row-level access.
          </p>
        )}
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {rlsRules.map((rule) => (
            <div
              key={rule.id}
              className="border border-outline-variant bg-surface-container-lowest p-4 shadow-brutalist"
            >
              <div className="flex items-start justify-between">
                <input
                  type="text"
                  value={rule.name}
                  onChange={(e) => updateRlsRule(rule.id, { name: e.target.value })}
                  className="border-b border-transparent bg-transparent font-label text-on-surface focus:border-primary focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => removeRlsRule(rule.id)}
                  className="p-1 text-error hover:bg-error/10"
                  aria-label={`Remove ${rule.name}`}
                >
                  <Icon name="close" size={16} />
                </button>
              </div>
              <div className="mt-2 space-y-2 text-[length:var(--text-body-sm)] text-on-surface-variant">
                <label className="flex items-center gap-1">
                  <span className="shrink-0">Entity:</span>
                  <select
                    value={rule.entity}
                    onChange={(e) => updateRlsRule(rule.id, { entity: e.target.value })}
                    className="flex-1 border-b border-transparent bg-transparent focus:border-primary focus:outline-none"
                  >
                    {selectedTables.map((t) => (
                      <option key={t.id} value={t.name}>{t.name}</option>
                    ))}
                  </select>
                </label>
                <input
                  type="text"
                  value={rule.condition}
                  onChange={(e) => updateRlsRule(rule.id, { condition: e.target.value })}
                  className="w-full border-b border-transparent bg-transparent font-mono text-[length:var(--text-label-sm)] focus:border-primary focus:outline-none"
                />
                <label className="flex items-center gap-1">
                  <span className="shrink-0">Role:</span>
                  <input
                    type="text"
                    value={rule.role}
                    onChange={(e) => updateRlsRule(rule.id, { role: e.target.value })}
                    className="flex-1 border-b border-transparent bg-transparent focus:border-primary focus:outline-none"
                  />
                </label>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Role Assignments — dynamic from selected tables */}
      <section>
        <h3 className="mb-3 font-label text-on-surface">
          <Icon name="group" size={18} className="mr-1 align-text-bottom text-primary" />
          Role Assignments
        </h3>
        {selectedTables.length === 0 ? (
          <p className="text-[length:var(--text-body-sm)] text-on-surface-variant">
            Select tables in Step 1 to configure role assignments.
          </p>
        ) : (
          <div className="flex flex-col gap-4">
            {roleAssignments.length > 0 ? (
              roleAssignments.map((ra) => (
                <div key={ra.role}>
                  <p className="mb-2 font-label text-on-surface">{ra.role}</p>
                  <div className="flex flex-wrap gap-2">
                    {ra.entities.map((entity) => (
                      <button
                        key={entity.name}
                        type="button"
                        aria-pressed={entity.enabled}
                        onClick={() => toggleRoleEntityAccess(ra.role, entity.name)}
                        className={`px-3 py-1.5 font-label text-[length:var(--text-label-sm)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                          entity.enabled
                            ? "bg-primary text-on-primary"
                            : "bg-surface-container-low text-on-surface-variant"
                        }`}
                      >
                        {entity.name}
                      </button>
                    ))}
                  </div>
                </div>
              ))
            ) : (
              <p className="text-[length:var(--text-body-sm)] text-on-surface-variant">
                No role assignments configured yet. They will be auto-generated from selected tables.
              </p>
            )}
          </div>
        )}
      </section>

      {/* Column-Level Masking — dynamic from selected tables */}
      <section>
        <h3 className="mb-3 font-label text-on-surface">
          <Icon name="visibility_off" size={18} className="mr-1 align-text-bottom text-primary" />
          Column-Level Masking
        </h3>
        {allColumns.length === 0 ? (
          <p className="text-[length:var(--text-body-sm)] text-on-surface-variant">
            Select tables in Step 1 to configure column masking.
          </p>
        ) : (
          <div className="overflow-auto border border-outline-variant">
            <table className="w-full border-collapse text-[length:var(--text-body-sm)]">
              <thead>
                <tr className="bg-surface-container-low">
                  <th className="border-b border-outline-variant px-3 py-2 text-left font-label text-on-surface-variant">Column</th>
                  <th className="border-b border-outline-variant px-3 py-2 text-left font-label text-on-surface-variant">Table</th>
                  <th className="border-b border-outline-variant px-3 py-2 text-left font-label text-on-surface-variant">Type</th>
                  <th className="border-b border-outline-variant px-3 py-2 text-left font-label text-on-surface-variant">Masking</th>
                </tr>
              </thead>
              <tbody>
                {allColumns.map((col) => {
                  const masking = columnMaskings.find(
                    (cm) => cm.column === col.column && cm.entity === col.table,
                  );
                  return (
                    <tr key={`${col.table}.${col.column}`} className="border-b border-outline-variant last:border-b-0">
                      <td className="px-3 py-2 font-mono text-on-surface">{col.column}</td>
                      <td className="px-3 py-2 text-on-surface-variant">{col.table}</td>
                      <td className="px-3 py-2 font-mono text-[length:var(--text-label-sm)] text-on-surface-variant">{col.type}</td>
                      <td className="px-3 py-2">
                        <select
                          value={masking?.currentPattern ?? "none"}
                          onChange={(e) => updateColumnMasking(col.column, col.table, e.target.value as MaskingPattern)}
                          className="border border-outline-variant bg-surface-container-lowest px-2 py-1 text-on-surface focus:border-primary focus:outline-none"
                        >
                          {MASKING_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

        </div>
      </div>
    </div>
  );
}
