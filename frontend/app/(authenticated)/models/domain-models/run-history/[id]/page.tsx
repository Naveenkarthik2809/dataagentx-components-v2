"use client";

import { use, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { useDomainModelerStore } from "@/stores/domain-modeler-store";

// ── Deterministic mock stats ──────────────────────────────────────────────────
function modelStats(id: string) {
  const seed = id.split("").reduce((a, c) => a + c.charCodeAt(0), 0);
  const rng  = (n: number) => ((seed * 1103515245 + n * 12345) >>> 0) % 1000;

  const rowsProcessed  = 40000 + rng(1) * 300;
  const errorCount     = rng(5) % 4;
  const lastRunMins    = rng(6) % 90;
  const runtimeSec     = (3.5 + (rng(8) % 70) / 10).toFixed(1);

  const deployedDate = new Date(Date.now() - (rng(7) + 1) * 86_400_000 * 4);
  const deployedStr  = deployedDate.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
  const deployedTime = deployedDate.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });

  return { rowsProcessed, errorCount, lastRunMins, runtimeSec, deployedStr, deployedTime };
}

const industryIconMap: Record<string, string> = {
  healthcare: "local_hospital",
  insurance: "health_and_safety",
  manufacturing: "factory",
  retail: "storefront",
  finance: "account_balance",
  logistics: "local_shipping",
  energy: "bolt",
  telecommunications: "cell_tower",
};

// ── Synthetic row generator from entity fields ────────────────────────────────
function generateRows(
  fields: Array<{ name: string; type?: string }>,
  count: number,
  entityName: string,
): Array<Record<string, string>> {
  const statuses = ["Active", "Inactive", "Pending"];
  return Array.from({ length: count }, (_, i) => {
    const row: Record<string, string> = {};
    fields.forEach((f) => {
      const col  = f.name;
      const type = (f.type ?? "").toLowerCase();
      if (col === "id" || col.endsWith("_id") || col.endsWith("Id"))
        row[col] = `${entityName.slice(0, 3).toUpperCase()}-${(10000 + i * 137 + 1).toString().padStart(5, "0")}`;
      else if (type.includes("date") || col.includes("date") || col.includes("_at"))
        row[col] = `2024-${String(((i * 3 + 1) % 12) + 1).padStart(2, "0")}-${String(((i * 7 + 4) % 28) + 1).padStart(2, "0")}`;
      else if (type.includes("number") || type.includes("int") || type.includes("float"))
        row[col] = String(Math.floor(100 + (i * 17) % 9900));
      else if (type.includes("bool"))
        row[col] = i % 2 === 0 ? "true" : "false";
      else if (col.toLowerCase().includes("status"))
        row[col] = statuses[i % statuses.length];
      else
        row[col] = `${col}_${i + 1}`;
    });
    return row;
  });
}

const PAGE_SIZE = 10;

export default function DomainModelRunHistoryDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id }  = use(params);
  const router  = useRouter();
  const model   = useDomainModelerStore((s) => s.data.find((m) => m.id === id));

  const [search, setSearch] = useState("");
  const [page, setPage]     = useState(1);

  const firstEntity = model?.entities?.[0];
  const rawFields   = (firstEntity as { fields?: Array<{ name: string; type?: string }> })?.fields ?? [];
  const fields      = rawFields.length > 0 ? rawFields : [
    { name: "id" }, { name: "name" }, { name: "status" }, { name: "created_at" },
  ];
  const columns = fields.map((f) => f.name);

  const allRows = useMemo(
    () => generateRows(fields, 50, firstEntity?.name ?? "ROW"),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [id],
  );

  const filtered = useMemo(() =>
    search ? allRows.filter((r) => Object.values(r).some((v) => v.toLowerCase().includes(search.toLowerCase()))) : allRows,
    [allRows, search],
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged      = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  if (!model) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <div className="text-center">
          <Icon name="history" size={48} className="text-on-surface-variant/30 mb-4 mx-auto" />
          <p className="font-body text-on-surface-variant">Model not found.</p>
          <button type="button" onClick={() => router.back()}
            className="mt-4 px-4 py-2 border border-outline-variant text-on-surface font-label text-xs uppercase tracking-wider hover:bg-surface-container-low transition-colors">
            ← Back
          </button>
        </div>
      </div>
    );
  }

  const stats      = modelStats(id);
  const iconName   = industryIconMap[model.industry] ?? "account_tree";
  const isDeployed = model.tags.includes("DEPLOYED");
  const statusLabel = isDeployed ? "Deployed" : "Draft";

  const kpis = [
    { icon: "table_rows",    label: "Rows Processed", value: stats.rowsProcessed.toLocaleString(), sub: "total records" },
    { icon: "check_circle",  label: "Status",         value: stats.errorCount === 0 ? "Success" : "Failed", sub: "run result" },
    { icon: "timer",         label: "Total Runtime",  value: `${stats.runtimeSec}s`,               sub: "last execution" },
    { icon: "error_outline", label: "Errors",         value: stats.errorCount.toString(),          sub: "total errors" },
    { icon: "schedule",      label: "Last Run",       value: `${stats.lastRunMins}m ago`,          sub: "most recent" },
  ];

  return (
    <div className="p-[var(--content-padding)] flex flex-col gap-6">

      {/* Back + header */}
      <div>
        <button type="button" onClick={() => router.back()}
          className="flex items-center gap-1.5 font-label text-xs uppercase tracking-widest text-on-surface-variant hover:text-primary transition-colors mb-4">
          <Icon name="arrow_back" size={14} /> Run History
        </button>

        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 bg-surface-container-low flex items-center justify-center border border-outline-variant/15 shrink-0">
              <Icon name={iconName} size={24} className="text-primary" filled />
            </div>
            <div>
              <div className="flex items-center gap-3 mb-1">
                <h1 className="font-headline text-[length:var(--text-headline-lg)] text-on-surface tracking-tight leading-none">
                  {model.name}
                </h1>
                <span className={`px-2 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider ${isDeployed ? "bg-tertiary text-on-primary" : "bg-surface-container-high text-on-surface"}`}>
                  {statusLabel}
                </span>
                <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant border border-outline-variant/30 px-2 py-0.5">
                  {model.industry}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-end gap-8 shrink-0">
            <div>
              <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mb-0.5">Version</p>
              <p className="font-mono text-sm font-bold text-on-surface">v{model.version}</p>
            </div>
            <div>
              <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mb-0.5">Deployed</p>
              <p className="font-mono text-sm font-bold text-on-surface">
                {stats.deployedStr} <span className="font-normal text-on-surface-variant text-xs">{stats.deployedTime}</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
        {kpis.map((k) => (
          <div key={k.label} className="bg-surface-container-lowest border border-outline-variant/15 p-4 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.3)] flex flex-col gap-1">
            <div className="flex items-center gap-2 mb-1">
              <Icon name={k.icon} size={16} className="text-primary" />
              <span className="font-label text-[9px] uppercase tracking-widest text-on-surface-variant">{k.label}</span>
            </div>
            <span className="font-display font-bold text-2xl text-on-surface leading-none capitalize">{k.value}</span>
            <span className="font-label text-[9px] uppercase tracking-widest text-on-surface-variant">{k.sub}</span>
          </div>
        ))}
      </div>

      {/* Data Preview */}
      <div className="bg-surface-container-lowest border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.2)]">
        {/* Toolbar */}
        <div className="px-5 py-3 border-b border-outline-variant/15 bg-surface-container-low flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-2">
            <Icon name="table_view" size={16} className="text-primary" />
            <h2 className="font-label text-sm font-bold uppercase tracking-widest text-on-surface">Data Preview</h2>
            <span className="font-label text-[9px] uppercase tracking-widest text-on-surface-variant bg-surface-container-high px-2 py-0.5">
              {filtered.length.toLocaleString()} rows
            </span>
            {firstEntity && (
              <span className="font-mono text-[9px] text-on-surface-variant">· {firstEntity.name}</span>
            )}
          </div>
          <div className="relative flex items-center">
            <Icon name="search" size={14} className="absolute left-2 text-outline" />
            <input
              type="text"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Filter rows..."
              className="pl-7 pr-3 py-1 bg-surface border-b-2 border-outline/30 focus:border-primary outline-none font-label text-xs w-48 transition-colors"
            />
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          {paged.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-on-surface-variant">
              <Icon name="table_view" size={36} className="mb-2 opacity-30" />
              <p className="font-body text-sm">No data available</p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse whitespace-nowrap">
              <thead>
                <tr className="bg-surface border-b-2 border-on-surface">
                  {columns.map((col, i) => (
                    <th key={col} className={`px-4 py-2.5 font-label text-[10px] font-bold uppercase tracking-wider ${
                      i === 0 ? "sticky left-0 bg-surface z-10 border-r border-outline-variant/15 text-on-surface" : "text-outline-variant"
                    }`}>
                      {col.replace(/_/g, " ")}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/10">
                {paged.map((row, ri) => (
                  <tr key={ri} className="hover:bg-surface-container-low transition-colors group">
                    {columns.map((col, ci) => (
                      <td key={col} className={`px-4 py-2.5 font-mono text-xs ${
                        ci === 0
                          ? "text-outline sticky left-0 bg-surface-container-lowest group-hover:bg-surface-container-low border-r border-outline-variant/15"
                          : "text-on-surface-variant"
                      }`}>
                        {row[col]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        <div className="px-5 py-3 border-t border-outline-variant/15 bg-surface-container-low flex items-center justify-between text-xs font-label text-outline">
          <span>
            Showing {filtered.length > 0 ? (page - 1) * PAGE_SIZE + 1 : 0}–{Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length} rows
          </span>
          <div className="flex items-center gap-1">
            <button type="button" disabled={page <= 1} onClick={() => setPage(1)}
              className="w-6 h-6 flex items-center justify-center border border-outline-variant/50 hover:bg-surface-container-highest transition-colors disabled:opacity-30">
              <Icon name="first_page" size={14} />
            </button>
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}
              className="w-6 h-6 flex items-center justify-center border border-outline-variant/50 hover:bg-surface-container-highest transition-colors disabled:opacity-30">
              <Icon name="chevron_left" size={14} />
            </button>
            <span className="px-2 font-mono text-[11px]">{page} / {totalPages}</span>
            <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}
              className="w-6 h-6 flex items-center justify-center border border-outline-variant/50 hover:bg-surface-container-highest transition-colors disabled:opacity-30">
              <Icon name="chevron_right" size={14} />
            </button>
            <button type="button" disabled={page >= totalPages} onClick={() => setPage(totalPages)}
              className="w-6 h-6 flex items-center justify-center border border-outline-variant/50 hover:bg-surface-container-highest transition-colors disabled:opacity-30">
              <Icon name="last_page" size={14} />
            </button>
          </div>
        </div>
      </div>

    </div>
  );
}
