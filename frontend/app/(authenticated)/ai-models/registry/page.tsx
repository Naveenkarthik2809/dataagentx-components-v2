"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { type ColumnDef } from "@tanstack/react-table";
import { AiModelCard } from "@/components/ai-models/ai-model-card";
import { ViewSwitcher, type ViewMode } from "@/components/pipelines/view-switcher";
import { Pagination } from "@/components/ui/pagination";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Icon } from "@/components/ui/icon";
import { AiModelsSearchFilterBar } from "@/components/ai-models/search-filter-bar";
import { useAiModelsStore } from "@/stores/ai-models-store";
import type { AiModel } from "@/lib/mock/generators/ai-models";

const statusMap: Record<string, StatusType> = {
  available: "pending",
  deployed: "healthy",
  deprecated: "stopped",
};

export default function ModelRegistryPage() {
  const [view, setView] = useState<ViewMode>("grid");
  const router = useRouter();
  const [deleteTarget, setDeleteTarget] = useState<AiModel | null>(null);
  const data = useAiModelsStore((s) => s.data);
  const searchQuery = useAiModelsStore((s) => s.searchQuery);
  const filters = useAiModelsStore((s) => s.filters);
  const sortBy = useAiModelsStore((s) => s.sortBy);
  const page = useAiModelsStore((s) => s.page);
  const pageSize = useAiModelsStore((s) => s.pageSize);
  const setPage = useAiModelsStore((s) => s.setPage);
  const setPageSize = useAiModelsStore((s) => s.setPageSize);
  const removeModel = useAiModelsStore((s) => s.remove);

  const filteredSorted = useMemo(() => {
    let result = [...data];
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter((m) => m.name.toLowerCase().includes(q));
    }
    if (filters.status && filters.status !== "all") {
      result = result.filter((m) => m.status === filters.status);
    }
    if (filters.type && filters.type !== "all") {
      result = result.filter((m) => m.type === filters.type);
    }
    if (filters.provider && filters.provider !== "all") {
      result = result.filter((m) => m.provider === filters.provider);
    }
    result.sort((a, b) => {
      switch (sortBy) {
        case "nameAsc": return a.name.localeCompare(b.name);
        case "nameDesc": return b.name.localeCompare(a.name);
        case "lowestCost": return a.costPer1kTokens - b.costPer1kTokens;
        case "lowestLatency": return a.latencyMs - b.latencyMs;
        default: return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
    });
    return result;
  }, [data, searchQuery, filters, sortBy]);

  const paginatedData = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredSorted.slice(start, start + pageSize);
  }, [filteredSorted, page, pageSize]);

  const handlePageChange = useCallback((p: number) => setPage(p), [setPage]);
  const handlePageSizeChange = useCallback(
    (size: number) => setPageSize(size),
    [setPageSize],
  );

  const tableColumns: ColumnDef<AiModel, unknown>[] = useMemo(
    () => [
      { accessorKey: "name", header: "Model" },
      { accessorKey: "provider", header: "Provider" },
      {
        accessorKey: "type",
        header: "Type",
        cell: ({ getValue }) => (
          <span className="px-2 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
            {getValue() as string}
          </span>
        ),
      },
      { accessorKey: "version", header: "Version" },
      {
        accessorKey: "contextWindow",
        header: "Context",
        cell: ({ getValue }) => (getValue() as number).toLocaleString(),
      },
      {
        accessorKey: "costPer1kTokens",
        header: "Cost/1k",
        cell: ({ getValue }) => `$${getValue()}`,
      },
      {
        accessorKey: "latencyMs",
        header: "Latency",
        cell: ({ getValue }) => `${getValue()}ms`,
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ getValue }) => {
          const s = getValue() as string;
          return <StatusBadge status={statusMap[s] ?? "pending"} label={s} />;
        },
      },
    ],
    [],
  );

  return (
    <div className="p-[var(--content-padding)]">
      <header className="mb-12 max-w-5xl">
        <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface tracking-tight leading-none mb-4">
          Model Registry
        </h1>
        <p className="text-lg text-on-surface-variant font-body max-w-2xl border-l-4 border-primary pl-4">
          Browse and manage AI models across providers, types, and deployment status.
        </p>
      </header>

      <div className="flex items-end gap-4 mb-8 flex-wrap">
        <div className="flex-1 min-w-0">
          <AiModelsSearchFilterBar />
        </div>
        <ViewSwitcher view={view} onChange={setView} />
      </div>

      {view === "grid" && (
        <>
          {filteredSorted.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-on-surface-variant">
              <Icon name="model_training" size={48} className="opacity-40" />
              <span className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest">
                No models match the current criteria
              </span>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5 4xl:grid-cols-6 gap-8 mb-6">
                {paginatedData.map((model) => (
                  <AiModelCard
                    key={model.id}
                    model={model}
                    onOpen={() => router.push(`/ai-models/registry/${model.id}`)}
                    onDelete={() => setDeleteTarget(model)}
                  />
                ))}
              </div>
              <Pagination
                page={page}
                pageSize={pageSize}
                totalCount={filteredSorted.length}
                onPageChange={handlePageChange}
                onPageSizeChange={handlePageSizeChange}
              />
            </>
          )}
        </>
      )}

      {view === "table" && (
        <DataTable<AiModel>
          columns={tableColumns}
          data={paginatedData}
          totalCount={filteredSorted.length}
          page={page}
          pageSize={pageSize}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
          emptyMessage="No models registered"
          emptyIcon="model_training"
          renderRowActions={(row) => (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setDeleteTarget(row); }}
              className="p-1.5 text-on-surface-variant hover:text-error hover:bg-error/10 transition-colors"
              aria-label={`Delete ${row.name}`}
            >
              <Icon name="delete" size={16} />
            </button>
          )}
        />
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete Model"
        description={`Are you sure you want to delete "${deleteTarget?.name ?? ""}"? This action cannot be undone.`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        variant="danger"
        onConfirm={() => {
          if (deleteTarget) removeModel(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
