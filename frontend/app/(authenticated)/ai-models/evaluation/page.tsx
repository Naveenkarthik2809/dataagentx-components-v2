"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { BenchmarkCard, type BenchmarkResult } from "@/components/ai-models/benchmark-card";
import { ViewSwitcher, type ViewMode } from "@/components/pipelines/view-switcher";
import { MetricCard } from "@/components/ui/metric-card";
import { Pagination } from "@/components/ui/pagination";
import { SearchFilterBar, SelectFilter } from "@/components/ui/search-filter";
import { DataTable } from "@/components/ui/data-table";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Icon } from "@/components/ui/icon";
import { useUrlState } from "@/hooks/use-url-state";
import { aiModels } from "@/lib/mock/generators";
import { mockId } from "@/lib/mock/generators/helpers";

const initialBenchmarks: BenchmarkResult[] = aiModels
  .filter((m) => m.type === "llm")
  .slice(0, 8)
  .map((m, i) => ({
    id: mockId("bench"),
    modelName: m.name,
    provider: m.provider,
    accuracy: 82 + (i % 15),
    f1Score: +(0.78 + (i % 10) * 0.02).toFixed(2),
    latencyMs: m.latencyMs,
    throughput: 100 + i * 25,
  }));

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(12),
  search: z.string().default(""),
  sort: z.string().default("accuracy"),
});

const sortOptions = [
  { label: "Accuracy", value: "accuracy" },
  { label: "F1 Score", value: "f1Score" },
  { label: "Latency", value: "latency" },
  { label: "Throughput", value: "throughput" },
];

export default function EvaluationPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);
  const router = useRouter();
  const [view, setView] = useState<ViewMode>("grid");
  const [benchmarks, setBenchmarks] = useState(initialBenchmarks);
  const [deleteTarget, setDeleteTarget] = useState<BenchmarkResult | null>(null);

  const avgAccuracy = Math.round(benchmarks.reduce((s, b) => s + b.accuracy, 0) / (benchmarks.length || 1));
  const avgF1 = (benchmarks.reduce((s, b) => s + b.f1Score, 0) / (benchmarks.length || 1)).toFixed(2);
  const avgLatency = Math.round(benchmarks.reduce((s, b) => s + b.latencyMs, 0) / (benchmarks.length || 1));

  const filteredAndSorted = useMemo(() => {
    let result = [...benchmarks];
    if (urlState.search) {
      const q = urlState.search.toLowerCase();
      result = result.filter(
        (b) => b.modelName.toLowerCase().includes(q) || b.provider.toLowerCase().includes(q),
      );
    }
    result.sort((a, b) => {
      switch (urlState.sort) {
        case "f1Score": return b.f1Score - a.f1Score;
        case "latency": return a.latencyMs - b.latencyMs;
        case "throughput": return b.throughput - a.throughput;
        default: return b.accuracy - a.accuracy;
      }
    });
    return result;
  }, [benchmarks, urlState.search, urlState.sort]);

  const paginated = useMemo(() => {
    const start = (urlState.page - 1) * urlState.pageSize;
    return filteredAndSorted.slice(start, start + urlState.pageSize);
  }, [filteredAndSorted, urlState.page, urlState.pageSize]);

  const handleSearchChange = useCallback(
    (search: string) => setUrlState({ search, page: 1 }),
    [setUrlState],
  );
  const handleSortChange = useCallback(
    (sort: string) => setUrlState({ sort, page: 1 }),
    [setUrlState],
  );
  const handlePageChange = useCallback(
    (page: number) => setUrlState({ page }),
    [setUrlState],
  );
  const handlePageSizeChange = useCallback(
    (pageSize: number) => setUrlState({ pageSize, page: 1 }),
    [setUrlState],
  );

  const handleDelete = (b: BenchmarkResult) => {
    setBenchmarks((prev) => prev.filter((x) => x.id !== b.id));
    setDeleteTarget(null);
  };

  const tableColumns: ColumnDef<BenchmarkResult, unknown>[] = useMemo(
    () => [
      { accessorKey: "modelName", header: "Model" },
      { accessorKey: "provider", header: "Provider" },
      {
        accessorKey: "accuracy",
        header: "Accuracy",
        cell: ({ getValue }) => `${getValue()}%`,
      },
      { accessorKey: "f1Score", header: "F1 Score" },
      {
        accessorKey: "latencyMs",
        header: "Latency",
        cell: ({ getValue }) => `${getValue()}ms`,
      },
      {
        accessorKey: "throughput",
        header: "Throughput",
        cell: ({ getValue }) => `${getValue()}/s`,
      },
    ],
    [],
  );

  return (
    <div className="p-[var(--content-padding)]">
      <header className="mb-8 max-w-5xl">
        <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface tracking-tight leading-none mb-4">
          Model Evaluation
        </h1>
        <p className="text-lg text-on-surface-variant font-body max-w-2xl border-l-4 border-primary pl-4">
          Compare AI model performance across accuracy, latency, and throughput benchmarks.
        </p>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <MetricCard label="Avg Accuracy" value={`${avgAccuracy}%`} trend="up" trendValue="+1.5%" />
        <MetricCard label="Avg F1 Score" value={avgF1} trend="up" trendValue="+0.03" />
        <MetricCard label="Avg Latency" value={`${avgLatency}ms`} trend="down" trendValue="-20ms" />
      </div>

      <div className="flex items-end gap-4 mb-8 flex-wrap">
        <div className="flex-1 min-w-0">
          <SearchFilterBar
            searchValue={urlState.search}
            onSearchChange={handleSearchChange}
            searchPlaceholder="Search benchmarks…"
          >
            <SelectFilter label="Sort" value={urlState.sort} options={sortOptions} onChange={handleSortChange} />
          </SearchFilterBar>
        </div>
        <ViewSwitcher view={view} onChange={setView} />
      </div>

      {view === "grid" && (
        <>
          {filteredAndSorted.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-on-surface-variant">
              <Icon name="analytics" size={48} className="opacity-40" />
              <span className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest">
                No benchmarks found
              </span>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5 4xl:grid-cols-6 gap-8 mb-6">
                {paginated.map((b) => (
                  <BenchmarkCard
                    key={b.id}
                    benchmark={b}
                    onOpen={() => router.push(`/ai-models/evaluation/${b.id}`)}
                    onDelete={() => setDeleteTarget(b)}
                  />
                ))}
              </div>
              <Pagination
                page={urlState.page}
                pageSize={urlState.pageSize}
                totalCount={filteredAndSorted.length}
                onPageChange={handlePageChange}
                onPageSizeChange={handlePageSizeChange}
              />
            </>
          )}
        </>
      )}

      {view === "table" && (
        <DataTable<BenchmarkResult>
          columns={tableColumns}
          data={paginated}
          totalCount={filteredAndSorted.length}
          page={urlState.page}
          pageSize={urlState.pageSize}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
          emptyMessage="No benchmarks found"
          emptyIcon="analytics"
          renderRowActions={(row) => (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setDeleteTarget(row); }}
              className="p-1.5 text-on-surface-variant hover:text-error hover:bg-error/10 transition-colors"
              aria-label={`Delete ${row.modelName}`}
            >
              <Icon name="delete" size={16} />
            </button>
          )}
        />
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete Benchmark"
        description={`Are you sure you want to delete the benchmark for "${deleteTarget?.modelName ?? ""}"?`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        variant="danger"
        onConfirm={() => {
          if (deleteTarget) handleDelete(deleteTarget);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
