"use client";

import { useCallback, useMemo, useState } from "react";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { RagCard } from "@/components/agents/rag-card";
import { ViewSwitcher, type ViewMode } from "@/components/pipelines/view-switcher";
import { Pagination } from "@/components/ui/pagination";
import { SearchFilterBar, SelectFilter } from "@/components/ui/search-filter";
import { DataTable } from "@/components/ui/data-table";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Icon } from "@/components/ui/icon";
import { useUrlState } from "@/hooks/use-url-state";
import { ragContexts, type RagContext } from "@/lib/mock/generators/agents";

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(12),
  search: z.string().default(""),
  sort: z.string().default("name"),
});

const sortOptions = [
  { label: "Name", value: "name" },
  { label: "Documents", value: "docs" },
  { label: "Last Indexed", value: "indexed" },
];

export default function RagPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);
  const [view, setView] = useState<ViewMode>("grid");
  const [contexts, setContexts] = useState<RagContext[]>([...ragContexts]);
  const [deleteTarget, setDeleteTarget] = useState<RagContext | null>(null);

  const filteredAndSorted = useMemo(() => {
    let result = [...contexts];
    if (urlState.search) {
      const q = urlState.search.toLowerCase();
      result = result.filter((c) => c.name.toLowerCase().includes(q));
    }
    result.sort((a, b) => {
      switch (urlState.sort) {
        case "docs":
          return b.documentCount - a.documentCount;
        case "indexed":
          return new Date(b.lastIndexedAt).getTime() - new Date(a.lastIndexedAt).getTime();
        default:
          return a.name.localeCompare(b.name);
      }
    });
    return result;
  }, [contexts, urlState.search, urlState.sort]);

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

  const handleDelete = (ctx: RagContext) => {
    setContexts((prev) => prev.filter((c) => c.id !== ctx.id));
    setDeleteTarget(null);
  };

  const tableColumns: ColumnDef<RagContext, unknown>[] = useMemo(
    () => [
      { accessorKey: "name", header: "Collection" },
      { accessorKey: "documentCount", header: "Documents" },
      { accessorKey: "embeddingModel", header: "Embedding Model" },
      { accessorKey: "chunkSize", header: "Chunk Size" },
      { accessorKey: "overlapSize", header: "Overlap" },
      {
        accessorKey: "lastIndexedAt",
        header: "Last Indexed",
        cell: ({ getValue }) => new Date(getValue() as string).toLocaleDateString(),
      },
    ],
    [],
  );

  return (
    <div className="p-[var(--content-padding)]">
      <header className="mb-12 max-w-5xl">
        <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface tracking-tight leading-none mb-4">
          RAG Context Manager
        </h1>
        <p className="text-lg text-on-surface-variant font-body max-w-2xl border-l-4 border-primary pl-4">
          Manage document collections, embedding models, and retrieval parameters.
        </p>
      </header>

      <div className="flex items-end gap-4 mb-8 flex-wrap">
        <div className="flex-1 min-w-0">
          <SearchFilterBar
            searchValue={urlState.search}
            onSearchChange={handleSearchChange}
            searchPlaceholder="Search collections…"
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
              <Icon name="folder_open" size={48} className="opacity-40" />
              <span className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest">
                No collections found
              </span>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5 4xl:grid-cols-6 gap-8 mb-6">
                {paginated.map((ctx) => (
                  <RagCard
                    key={ctx.id}
                    context={ctx}
                    onOpen={() => {}}
                    onDelete={() => setDeleteTarget(ctx)}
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
        <DataTable<RagContext>
          columns={tableColumns}
          data={paginated}
          totalCount={filteredAndSorted.length}
          page={urlState.page}
          pageSize={urlState.pageSize}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
          emptyMessage="No collections found"
          emptyIcon="folder_open"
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
        title="Delete Collection"
        description={`Are you sure you want to delete "${deleteTarget?.name ?? ""}"? This action cannot be undone.`}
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
