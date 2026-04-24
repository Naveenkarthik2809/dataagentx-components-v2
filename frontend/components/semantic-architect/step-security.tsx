"use client";

import { Icon } from "@/components/ui/icon";
import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";
import type { MaskingPattern } from "@/lib/semantic-architect/types";

const MASKING_OPTIONS: MaskingPattern[] = [
  "none", "full", "partial", "hash", "redact",
];

export function StepSecurity() {
  const rlsRules = useSemanticArchitectStore((s) => s.rlsRules);
  const roleAssignments = useSemanticArchitectStore((s) => s.roleAssignments);
  const columnMaskings = useSemanticArchitectStore((s) => s.columnMaskings);
  const toggleRoleEntityAccess = useSemanticArchitectStore(
    (s) => s.toggleRoleEntityAccess,
  );
  const updateColumnMasking = useSemanticArchitectStore(
    (s) => s.updateColumnMasking,
  );

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex-1 overflow-auto p-6">
        <div className="flex flex-col gap-8">
      {/* Row-Level Security */}
      <section>
        <h3 className="mb-3 font-label text-on-surface">
          <Icon name="lock" size={18} className="mr-1 align-text-bottom text-primary" />
          Row-Level Security
        </h3>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {rlsRules.map((rule) => (
            <div
              key={rule.id}
              className="border border-outline-variant bg-surface-container-lowest p-4 shadow-brutalist"
            >
              <p className="font-label text-on-surface">{rule.name}</p>
              <div className="mt-2 space-y-1 text-[length:var(--text-body-sm)] text-on-surface-variant">
                <p>Entity: {rule.entity}</p>
                <p className="font-mono text-[length:var(--text-label-sm)]">
                  {rule.condition}
                </p>
                <p>Role: {rule.role}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Role Assignments */}
      <section>
        <h3 className="mb-3 font-label text-on-surface">
          <Icon name="group" size={18} className="mr-1 align-text-bottom text-primary" />
          Role Assignments
        </h3>
        <div className="flex flex-col gap-4">
          {roleAssignments.map((ra) => (
            <div key={ra.role}>
              <p className="mb-2 font-label text-on-surface">{ra.role}</p>
              <div className="flex flex-wrap gap-2">
                {ra.entities.map((entity) => (
                  <button
                    key={entity.name}
                    type="button"
                    aria-pressed={entity.enabled}
                    onClick={() =>
                      toggleRoleEntityAccess(ra.role, entity.name)
                    }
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
          ))}
        </div>
      </section>

      {/* Column-Level Masking */}
      <section>
        <h3 className="mb-3 font-label text-on-surface">
          <Icon name="visibility_off" size={18} className="mr-1 align-text-bottom text-primary" />
          Column-Level Masking
        </h3>
        <div className="overflow-auto border border-outline-variant">
          <table className="w-full border-collapse text-[length:var(--text-body-sm)]">
            <thead>
              <tr className="bg-surface-container-low">
                <th className="border-b border-outline-variant px-3 py-2 text-left font-label text-on-surface-variant">
                  Column
                </th>
                <th className="border-b border-outline-variant px-3 py-2 text-left font-label text-on-surface-variant">
                  Entity
                </th>
                <th className="border-b border-outline-variant px-3 py-2 text-left font-label text-on-surface-variant">
                  Masking Pattern
                </th>
              </tr>
            </thead>
            <tbody>
              {columnMaskings.map((cm) => (
                <tr
                  key={cm.column}
                  className="border-b border-outline-variant last:border-b-0"
                >
                  <td className="px-3 py-2 font-mono text-on-surface">
                    {cm.column}
                  </td>
                  <td className="px-3 py-2 text-on-surface-variant">
                    {cm.entity}
                  </td>
                  <td className="px-3 py-2">
                    <select
                      value={cm.currentPattern}
                      onChange={(e) =>
                        updateColumnMasking(
                          cm.column,
                          e.target.value as MaskingPattern,
                        )
                      }
                      className="border border-outline-variant bg-surface-container-lowest px-2 py-1 text-on-surface focus:border-primary focus:outline-none"
                    >
                      {MASKING_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
        </div>
      </div>
    </div>
  );
}
