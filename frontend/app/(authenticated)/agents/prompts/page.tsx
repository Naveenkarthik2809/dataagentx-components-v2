"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { type ColumnDef } from "@tanstack/react-table";
import { PromptCard } from "@/components/agents/prompt-card";
import { ViewSwitcher, type ViewMode } from "@/components/pipelines/view-switcher";
import { Pagination } from "@/components/ui/pagination";
import { DataTable } from "@/components/ui/data-table";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Icon } from "@/components/ui/icon";
import { PromptsSearchFilterBar } from "@/components/agents/prompts-search-filter-bar";
import { usePromptsStore } from "@/stores/prompts-store";
import type { Prompt } from "@/lib/mock/generators/agents";

export default function PromptsPage() {
  const router = useRouter();
  const [view, setView] = useState<ViewMode>("grid");
  const [deleteTarget, setDeleteTarget] = useState<Prompt | null>(null);
  const data = usePromptsStore((s) => s.data);
  const searchQuery = usePromptsStore((s) => s.searchQuery);
  const filters = usePromptsStore((s) => s.filters);
  const sortBy = usePromptsStore((s) => s.sortBy);
  const page = usePromptsStore((s) => s.page);
  const pageSize = usePromptsStore((s) => s.pageSize);
  const setPage = usePromptsStore((s) => s.setPage);
  const setPageSize = usePromptsStore((s) => s.setPageSize);
  const removePrompt = usePromptsStore((s) => s.remove);

  const filteredSorted = useMemo(() => {
    let result = [...data];
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter((p) => p.name.toLowerCase().includes(q));
    }
    if (filters.version && filters.version !== "all") {
      result = result.filter((p) => p.version === filters.version);
    }
    result.sort((a, b) => {
      switch (sortBy) {
        case "nameAsc":
          return a.name.localeCompare(b.name);
        case "nameDesc":
          return b.name.localeCompare(a.name);
        case "newest":
        default:
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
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

  const tableColumns: ColumnDef<Prompt, unknown>[] = useMemo(
    () => [
      { accessorKey: "name", header: "Prompt Name" },
      { accessorKey: "version", header: "Version" },
      {
        accessorKey: "variables",
        header: "Variables",
        cell: ({ getValue }) => {
          const vars = getValue() as string[];
          return (
            <div className="flex flex-wrap gap-1">
              {vars.map((v) => (
                <span key={v} className="px-1.5 py-0.5 bg-surface-container-high font-mono text-[length:var(--text-label-sm)] text-on-surface-variant">
                  {`{{${v}}}`}
                </span>
              ))}
            </div>
          );
        },
      },
      {
        accessorKey: "template",
        header: "Template",
        cell: ({ getValue }) => (
          <span className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant truncate block max-w-[300px]">
            {getValue() as string}
          </span>
        ),
      },
      {
        accessorKey: "createdAt",
        header: "Created",
        cell: ({ getValue }) => new Date(getValue() as string).toLocaleDateString(),
      },
    ],
    [],
  );

  return (
    <div className="p-[var(--content-padding)]">
      <header className="mb-12 max-w-5xl">
        <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface tracking-tight leading-none mb-4">
          Prompt Library
        </h1>
        <p className="text-lg text-on-surface-variant font-body max-w-2xl border-l-4 border-primary pl-4">
          Manage prompt templates, variables, and versioning for your agents.
        </p>
      </header>

      <div className="flex items-end gap-4 mb-8 flex-wrap">
        <div className="flex-1 min-w-0">
          <PromptsSearchFilterBar />
        </div>
        <ViewSwitcher view={view} onChange={setView} />
      </div>

      {view === "grid" && (
        <>
          {filteredSorted.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-on-surface-variant">
              <Icon name="description" size={48} className="opacity-40" />
              <span className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest">
                No prompts match the current criteria
              </span>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5 4xl:grid-cols-6 gap-8 mb-6">
                {paginatedData.map((prompt) => (
                  <PromptCard
                    key={prompt.id}
                    prompt={prompt}
                    onOpen={() => router.push(`/agents/prompts/${prompt.id}`)}
                    onDelete={() => setDeleteTarget(prompt)}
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
        <DataTable<Prompt>
          columns={tableColumns}
          data={paginatedData}
          totalCount={filteredSorted.length}
          page={page}
          pageSize={pageSize}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
          emptyMessage="No prompts found"
          emptyIcon="description"
          onRowClick={(row) => router.push(`/agents/prompts/${row.id}`)}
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
        title="Delete Prompt"
        description={`Are you sure you want to delete "${deleteTarget?.name ?? ""}"? This action cannot be undone.`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        variant="danger"
        onConfirm={() => {
          if (deleteTarget) removePrompt(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
