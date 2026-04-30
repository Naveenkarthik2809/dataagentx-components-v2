"use client";

import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";
import { TableCard } from "@/components/semantic-architect/table-card";

export function StepTables() {
  const connections = useSemanticArchitectStore((s) => s.connections);
  const activeConnectionId = useSemanticArchitectStore((s) => s.activeConnectionId);
  const setActiveConnection = useSemanticArchitectStore((s) => s.setActiveConnection);
  const tables = useSemanticArchitectStore((s) => s.tables);
  const toggleTableSelection = useSemanticArchitectStore((s) => s.toggleTableSelection);
  const nextStep = useSemanticArchitectStore((s) => s.nextStep);

  const selectedCount = tables.filter((t) => t.selected).length;
  const connectionTables = tables.filter((t) => t.connectionId === activeConnectionId);

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left panel — connections */}
        <nav className="flex w-60 shrink-0 flex-col gap-1 overflow-auto border-r border-outline-variant bg-surface p-3">
          {connections.map((conn) => (
            <button
              key={conn.id}
              type="button"
              onClick={() => setActiveConnection(conn.id)}
              className={`px-3 py-2 text-left font-label text-[length:var(--text-label-sm)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                conn.id === activeConnectionId
                  ? "bg-primary text-on-primary"
                  : "bg-surface-container-low text-on-surface-variant"
              }`}
            >
              {conn.name}
            </button>
          ))}
        </nav>

        {/* Main area — table grid */}
        <div className="flex-1 overflow-auto p-4">
          <div className="grid grid-cols-2 gap-3">
            {connectionTables.map((table) => (
              <TableCard
                key={table.id}
                table={table}
                onToggle={() => toggleTableSelection(table.id)}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Bottom bar */}
      <div className="flex items-center justify-between border-t border-outline-variant bg-surface px-6 py-3">
        <span className="text-on-surface-variant">
          {selectedCount} entities selected
        </span>
        <button
          type="button"
          onClick={nextStep}
          className="bg-primary px-6 py-2 font-label text-on-primary transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Next
        </button>
      </div>
    </div>
  );
}
