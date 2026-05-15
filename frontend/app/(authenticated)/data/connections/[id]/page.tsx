"use client";

import { useEffect, useMemo, useCallback } from "react";
import { useParams } from "next/navigation";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { Icon } from "@/components/ui/icon";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { DataTable } from "@/components/ui/data-table";
import { useDataSourcesStore } from "@/stores/data-sources-store";
import { useUrlState } from "@/hooks/use-url-state";

interface SyncRecord {
  id: string;
  startedAt: string;
  duration: string;
  recordsSynced: number;
  status: "success" | "failed" | "running";
}

const syncHistory: SyncRecord[] = Array.from({ length: 30 }, (_, i) => ({
  id: `sync-${i}`,
  startedAt: new Date(Date.now() - i * 86400000).toISOString(),
  duration: `${1 + (i % 5)}m ${(i * 11) % 60}s`,
  recordsSynced: 5000 + i * 1234,
  status: (["success", "success", "success", "failed", "running"] as SyncRecord["status"][])[i % 5],
}));

const schemaFields = [
  { name: "id", type: "uuid", nullable: false },
  { name: "name", type: "varchar(255)", nullable: false },
  { name: "email", type: "varchar(255)", nullable: true },
  { name: "created_at", type: "timestamp", nullable: false },
  { name: "updated_at", type: "timestamp", nullable: true },
  { name: "status", type: "enum", nullable: false },
  { name: "metadata", type: "jsonb", nullable: true },
];

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(10),
});

export default function SourceDetailPage() {
  const params = useParams();
  const sourceId = params.id as string;
  const [urlState, setUrlState] = useUrlState(urlSchema);
  const { setSelected, selectedItem, data: sources, fetch: fetchSources } = useDataSourcesStore();

  // Fetch sources from backend if not already loaded
  useEffect(() => {
    if (sources.length === 0) {
      fetchSources();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const source = sources.find((s) => s.id === sourceId) ?? sources[0] ?? null;
    setSelected(source);
  }, [sourceId, sources, setSelected]);

  const loading = useDataSourcesStore((s) => s.loading);

  // All hooks must be called unconditionally before any early returns
  const syncColumns: ColumnDef<SyncRecord, unknown>[] = useMemo(
    () => [
      { accessorKey: "startedAt", header: "Started", cell: ({ getValue }) => new Date(getValue() as string).toLocaleString() },
      { accessorKey: "duration", header: "Duration" },
      { accessorKey: "recordsSynced", header: "Records", cell: ({ getValue }) => (getValue() as number).toLocaleString() },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ getValue }) => {
          const s = getValue() as string;
          const map: Record<string, StatusType> = { success: "healthy", failed: "failed", running: "running" };
          return <StatusBadge status={map[s] ?? "pending"} label={s} />;
        },
      },
    ],
    [],
  );

  const paginatedSync = useMemo(() => {
    const start = (urlState.page - 1) * urlState.pageSize;
    return syncHistory.slice(start, start + urlState.pageSize);
  }, [urlState.page, urlState.pageSize]);

  const handlePageChange = useCallback((page: number) => setUrlState({ page }), [setUrlState]);
  const handlePageSizeChange = useCallback(
    (pageSize: number) => setUrlState({ pageSize, page: 1 }),
    [setUrlState],
  );

  // Conditional returns after all hooks
  if (loading && !selectedItem) {
    return (
      <div className="p-[var(--content-padding)] flex items-center gap-3 text-on-surface-variant">
        <Icon name="sync" size={20} className="animate-spin" />
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest">Loading connection…</span>
      </div>
    );
  }

  if (!selectedItem) {
    return (
      <div className="p-[var(--content-padding)]">
        <p className="font-body text-on-surface-variant">Connection not found.</p>
      </div>
    );
  }

  const source = selectedItem;

  return (
    <div className="p-[var(--content-padding)]">
      <div className="flex items-center gap-3 mb-8">
        <StatusBadge status={(source.status === "paused" ? "stopped" : source.status ?? "pending") as StatusType} />
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
          {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
          {(source as any).connector_type ?? source.connectorType ?? "—"}
        </span>
      </div>

      {/* Connection Info */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
        <InfoCard label="Connector" value={(source as any).connector_type ?? source.connectorType ?? "—"} icon="database" />
        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
        <InfoCard label="Records" value={((source as any).record_count ?? source.recordCount ?? 0).toLocaleString()} icon="table_rows" />
        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
        <InfoCard label="Transfer Rate" value={(source as any).transfer_rate ?? source.transferRate ?? "—"} icon="speed" />
        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
        <InfoCard label="Last Sync" value={source.lastSyncAt || (source as any).last_sync_at ? new Date((source as any).last_sync_at ?? source.lastSyncAt).toLocaleDateString() : "—"} icon="schedule" />
      </div>

      {/* Schema Browser */}
      <h2 className="border-l-4 border-primary pl-3 py-2 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
        Schema
      </h2>
      <div className="bg-surface-container-lowest shadow-brutalist p-4 mb-8 overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-outline-variant">
              <th className="px-3 py-2 text-left font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Field</th>
              <th className="px-3 py-2 text-left font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Type</th>
              <th className="px-3 py-2 text-left font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Nullable</th>
            </tr>
          </thead>
          <tbody>
            {schemaFields.map((f) => (
              <tr key={f.name} className="border-b border-outline-variant/50">
                <td className="px-3 py-2 font-mono text-[length:var(--text-body-md)] text-on-surface">{f.name}</td>
                <td className="px-3 py-2 font-label text-[length:var(--text-label-md)] text-primary">{f.type}</td>
                <td className="px-3 py-2 font-label text-[length:var(--text-label-sm)] text-on-surface-variant">{f.nullable ? "Yes" : "No"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Sync History */}
      <DataTable<SyncRecord>
        title="Sync History"
        columns={syncColumns}
        data={paginatedSync}
        totalCount={syncHistory.length}
        page={urlState.page}
        pageSize={urlState.pageSize}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
      />
    </div>
  );
}

function InfoCard({ label, value, icon }: { label: string; value: string; icon: string }) {
  return (
    <div className="bg-surface-container-lowest shadow-brutalist p-4 flex items-center gap-3">
      <Icon name={icon} size={24} className="text-primary" />
      <div className="flex flex-col">
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">{label}</span>
        <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">{value}</span>
      </div>
    </div>
  );
}
