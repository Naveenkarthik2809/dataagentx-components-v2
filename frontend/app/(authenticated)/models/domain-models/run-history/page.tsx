"use client";

import { useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "@/components/ui/data-table";
import { Icon } from "@/components/ui/icon";
import { Pagination } from "@/components/ui/pagination";
import { SearchFilterBar, SelectFilter } from "@/components/ui/search-filter";
import { DomainModelCard } from "@/components/domain-modeler/domain-model-card";
import { useUrlState } from "@/hooks/use-url-state";
import { useDomainModelerStore } from "@/stores/domain-modeler-store";
import type { DomainModel } from "@/lib/mock/generators";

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

function ViewToggle({ view, onChange }: { view: ViewMode; onChange: (next: ViewMode) => void }) {
  return (
    <div className="flex border border-outline-variant/20 rounded-lg overflow-hidden">
      <button
        type="button"
        onClick={() => onChange("grid")}
        className={`px-3 py-1.5 flex items-center gap-1.5 font-label text-sm transition-colors ${
          view === "grid"
            ? "bg-primary text-on-primary"
            : "text-on-surface-variant hover:bg-surface-container-low"
        }`}
        aria-label="Grid view"
      >
        <Icon name="grid_view" size={16} />
      </button>
      <button
        type="button"
        onClick={() => onChange("list")}
        className={`px-3 py-1.5 flex items-center gap-1.5 font-label text-sm transition-colors ${
          view === "list"
            ? "bg-primary text-on-primary"
            : "text-on-surface-variant hover:bg-surface-container-low"
        }`}
        aria-label="List view"
      >
        <Icon name="table_rows" size={16} />
      </button>
    </div>
  );
}

export default function DomainModelsRunHistoryPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);
  const router = useRouter();
  const allModels = useDomainModelerStore((s) => s.data);

  const deployedModels = useMemo(
    () => allModels.filter((m) => m.tags.includes("DEPLOYED") || !m.tags.includes("DRAFT")),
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
          return b.entities.length - a.entities.length;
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

  const columns = useMemo<ColumnDef<DomainModel>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Model",
        cell: ({ row }) => (
          <div className="flex flex-col gap-0.5">
            <span className="font-headline text-[length:var(--text-title-sm)] text-on-surface">
              {row.original.name}
            </span>
            <span className="flex items-center gap-1 text-[length:var(--text-body-sm)] text-on-surface-variant">
              <Icon name="schedule" size={11} />
              {row.original.updatedAt
                ? new Date(row.original.updatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
                : "—"}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "version",
        header: "Version",
      },
      {
        accessorKey: "entities",
        header: "Entities",
        cell: ({ row }) => row.original.entities.length.toLocaleString(),
      },
      {
        accessorKey: "updatedAt",
        header: "Last Run",
        cell: ({ row }) => {
          const d = row.original.updatedAt;
          if (!d) return "—";
          try { return new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }); } catch { return d; }
        },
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
    (id: string) => router.push(`/models/domain-models/run-history/${id}`),
    [router],
  );

  return (
    <div className="p-[var(--content-padding)]">
      {/* Search, filters, and view toggle — single row */}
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
        <ViewToggle view={urlState.view} onChange={handleViewChange} />
      </SearchFilterBar>

      {urlState.view === "list" ? (
        <DataTable<DomainModel>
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
              className="border border-outline-variant text-on-surface font-label font-bold text-sm px-3 py-1.5 rounded-lg hover:bg-primary hover:text-on-primary hover:border-primary transition-colors flex items-center gap-1"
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
              <span className="font-label text-sm">
                No deployed models.
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5 4xl:grid-cols-6 gap-4 mb-4">
              {paginatedModels.map((model) => (
                <DomainModelCard
                  key={model.id}
                  model={model}
                  onOpen={() => openModel(model.id)}
                  showRunTime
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
