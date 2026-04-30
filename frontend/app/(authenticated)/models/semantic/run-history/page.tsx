"use client";

import { useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "@/components/ui/data-table";
import { Icon } from "@/components/ui/icon";
import { Pagination } from "@/components/ui/pagination";
import { SearchFilterBar, SelectFilter } from "@/components/ui/search-filter";
import { SemanticModelListingCard } from "@/components/semantic-architect/semantic-model-listing-card";
import { useUrlState } from "@/hooks/use-url-state";
import { useSemanticModelStore } from "@/stores/semantic-model-store";
import type { DataModel } from "@/lib/semantic-architect/types";

type ViewMode = "grid" | "list";

type SortMode = "name" | "version" | "entities";

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(12),
  search: z.string().default(""),
  sort: z.enum(["name", "version", "entities"]).default("name"),
  view: z.enum(["grid", "list"]).default("grid"),
});

const sortOptions = [
  { label: "Name", value: "name" },
  { label: "Version", value: "version" },
  { label: "Entities", value: "entities" },
];

const statusColorMap: Record<string, string> = {
  active: "bg-tertiary text-on-primary",
  draft: "bg-surface-container-high text-on-surface",
  deprecated: "bg-error text-on-primary",
};

function ViewToggle({ view, onChange }: { view: ViewMode; onChange: (next: ViewMode) => void }) {
  return (
    <div className="flex border border-outline-variant">
      <button
        type="button"
        onClick={() => onChange("grid")}
        className={`px-3 py-2 flex items-center gap-1.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
          view === "grid"
            ? "bg-primary text-on-primary"
            : "text-on-surface-variant hover:bg-surface-container-low"
        }`}
        aria-label="Grid view"
      >
        <Icon name="grid_view" size={16} />
        Grid
      </button>
      <button
        type="button"
        onClick={() => onChange("list")}
        className={`px-3 py-2 flex items-center gap-1.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
          view === "list"
            ? "bg-primary text-on-primary"
            : "text-on-surface-variant hover:bg-surface-container-low"
        }`}
        aria-label="List view"
      >
        <Icon name="table_rows" size={16} />
        List
      </button>
    </div>
  );
}

export default function SemanticModelsRunHistoryPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);
  const router = useRouter();
  const allModels = useSemanticModelStore((s) => s.data);

  const deployedModels = useMemo(
    () => allModels.filter((m) => m.status === "active"),
    [allModels],
  );

  const filteredAndSorted = useMemo(() => {
    let result = [...deployedModels];

    if (urlState.search) {
      const q = urlState.search.toLowerCase();
      result = result.filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          m.description.toLowerCase().includes(q),
      );
    }

    result.sort((a, b) => {
      switch (urlState.sort as SortMode) {
        case "version":
          return a.version.localeCompare(b.version);
        case "entities":
          return b.entityCount - a.entityCount;
        case "name":
        default:
          return a.name.localeCompare(b.name);
      }
    });

    return result;
  }, [deployedModels, urlState.search, urlState.sort]);

  const paginatedModels = useMemo(() => {
    const start = (urlState.page - 1) * urlState.pageSize;
    return filteredAndSorted.slice(start, start + urlState.pageSize);
  }, [filteredAndSorted, urlState.page, urlState.pageSize]);

  const columns = useMemo<ColumnDef<DataModel>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Model",
        cell: ({ row }) => (
          <div className="flex flex-col">
            <span className="font-headline text-[length:var(--text-title-sm)] text-on-surface">
              {row.original.name}
            </span>
            <span className="text-[length:var(--text-body-sm)] text-on-surface-variant line-clamp-1">
              {row.original.description}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "version",
        header: "Version",
      },
      {
        accessorKey: "entityCount",
        header: "Entities",
        cell: ({ row }) => row.original.entityCount.toLocaleString(),
      },
      {
        accessorKey: "team",
        header: "Team",
      },
      {
        accessorKey: "lastActivity",
        header: "Last Activity",
        cell: ({ row }) => row.original.lastActivity || "-",
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <span className={`px-2 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider ${statusColorMap[row.original.status] ?? ""}`}>
            {row.original.status}
          </span>
        ),
      },
    ],
    [],
  );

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
  const handleViewChange = useCallback(
    (view: ViewMode) => setUrlState({ view }),
    [setUrlState],
  );

  const openModel = useCallback(
    (id: string) => router.push(`/models/semantic/run-history/${id}`),
    [router],
  );

  return (
    <div className="p-[var(--content-padding)]">
      <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-headline text-[length:var(--text-headline-lg)] text-on-surface tracking-tight leading-none">
            Run History
          </h1>
          <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant mt-2">
            All deployed semantic models and their latest activity.
          </p>
        </div>
      </header>

      <SearchFilterBar
        searchValue={urlState.search}
        onSearchChange={handleSearchChange}
        searchPlaceholder="Search deployed models..."
        className="mb-4"
      >
        <SelectFilter
          label="Sort"
          value={urlState.sort}
          options={sortOptions}
          onChange={handleSortChange}
        />
        <div className="flex flex-col gap-1">
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
            View
          </span>
          <ViewToggle view={urlState.view} onChange={handleViewChange} />
        </div>
      </SearchFilterBar>

      {urlState.view === "list" ? (
        <DataTable<DataModel>
          columns={columns}
          data={paginatedModels}
          totalCount={filteredAndSorted.length}
          page={urlState.page}
          pageSize={urlState.pageSize}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
          emptyMessage="No deployed models"
          emptyIcon="history"
          onRowClick={(row) => openModel(row.id)}
          renderRowActions={(row) => (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                openModel(row.id);
              }}
              className="border border-outline-variant text-on-surface font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest px-3 py-1.5 hover:bg-primary hover:text-on-primary hover:border-primary transition-colors flex items-center gap-1"
            >
              <Icon name="visibility" size={14} /> View
            </button>
          )}
        />
      ) : (
        <>
          {paginatedModels.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-on-surface-variant">
              <Icon name="history" size={48} className="opacity-40" />
              <span className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest">
                No deployed models
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5 4xl:grid-cols-6 gap-4 mb-4">
              {paginatedModels.map((model) => (
                <SemanticModelListingCard
                  key={model.id}
                  model={model}
                  onOpen={() => openModel(model.id)}
                />
              ))}
            </div>
          )}

          <Pagination
            page={urlState.page}
            pageSize={urlState.pageSize}
            totalCount={filteredAndSorted.length}
            onPageChange={handlePageChange}
            onPageSizeChange={handlePageSizeChange}
          />
        </>
      )}
    </div>
  );
}
