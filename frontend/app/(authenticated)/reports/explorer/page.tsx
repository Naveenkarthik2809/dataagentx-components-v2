"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { DataTable } from "@/components/ui/data-table";
import { useUrlState } from "@/hooks/use-url-state";
import { useReportsStore } from "@/stores/reports-store";
import type { Report } from "@/lib/mock/generators";

const allColumns = ["name", "dataset", "type", "createdAt"];

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(20),
});

export default function ReportExplorerPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);
  const data = useReportsStore((s) => s.data);
  const fetchReports = useReportsStore((s) => s.fetch);
  const [visibleCols, setVisibleCols] = useState<string[]>(allColumns);
  const [selectedDataset, setSelectedDataset] = useState<string>("");

  // Fetch reports from backend on mount
  useEffect(() => {
    fetchReports();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const datasets = useMemo(() => [...new Set(data.map((r) => r.dataset ?? "Unknown"))], [data]);

  // Set initial dataset selection once data loads
  useEffect(() => {
    if (datasets.length > 0 && !selectedDataset) {
      setSelectedDataset(datasets[0]);
    }
  }, [datasets, selectedDataset]);

  const filteredData = useMemo(
    () => selectedDataset ? data.filter((d) => (d.dataset ?? "Unknown") === selectedDataset) : data,
    [data, selectedDataset],
  );

  const paginatedData = useMemo(() => {
    const start = (urlState.page - 1) * urlState.pageSize;
    return filteredData.slice(start, start + urlState.pageSize);
  }, [filteredData, urlState.page, urlState.pageSize]);

  const columns: ColumnDef<Report, unknown>[] = useMemo(
    () =>
      allColumns
        .filter((c) => visibleCols.includes(c))
        .map((key) => ({
          accessorKey: key,
          header: key.charAt(0).toUpperCase() + key.slice(1),
          cell: ({ getValue }) => {
            const v = getValue();
            if (key === "createdAt" && typeof v === "string") return new Date(v).toLocaleDateString();
            return typeof v === "number" ? (v as number).toLocaleString() : String(v ?? "");
          },
        })),
    [visibleCols],
  );

  const toggleCol = (col: string) =>
    setVisibleCols((prev) => (prev.includes(col) ? prev.filter((c) => c !== col) : [...prev, col]));

  const handlePageChange = useCallback((page: number) => setUrlState({ page }), [setUrlState]);
  const handlePageSizeChange = useCallback(
    (pageSize: number) => setUrlState({ pageSize, page: 1 }),
    [setUrlState],
  );

  return (
    <div className="p-[var(--content-padding)]">
      {/* Controls */}
      <div className="flex flex-wrap items-end gap-4 mb-6">
        <div>
          <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">
            Dataset
          </label>
          <select
            value={selectedDataset}
            onChange={(e) => { setSelectedDataset(e.target.value); setUrlState({ page: 1 }); }}
            className="bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
          >
            {datasets.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>

        <div>
          <span className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">
            Columns
          </span>
          <div className="flex gap-2">
            {allColumns.map((col) => (
              <label key={col} className="flex items-center gap-1.5 px-2 py-1 bg-surface-container-low cursor-pointer">
                <input type="checkbox" checked={visibleCols.includes(col)} onChange={() => toggleCol(col)} />
                <span className="font-label text-[length:var(--text-label-sm)] text-on-surface">{col}</span>
              </label>
            ))}
          </div>
        </div>
      </div>

      <DataTable
        title="Results"
        columns={columns}
        data={paginatedData}
        totalCount={filteredData.length}
        page={urlState.page}
        pageSize={urlState.pageSize}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
        emptyMessage="No data for selected dataset"
        emptyIcon="table_chart"
      />
    </div>
  );
}
