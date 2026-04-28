"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { type ColumnDef } from "@tanstack/react-table";
import { ToolCard } from "@/components/agents/tool-card";
import { ViewSwitcher, type ViewMode } from "@/components/pipelines/view-switcher";
import { Pagination } from "@/components/ui/pagination";
import { DataTable } from "@/components/ui/data-table";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Icon } from "@/components/ui/icon";
import { ToolsSearchFilterBar } from "@/components/agents/tools-search-filter-bar";
import { useToolsStore } from "@/stores/tools-store";
import type { AgentTool } from "@/lib/mock/generators/agents";

const typeColors: Record<string, string> = {
  mcp: "bg-primary text-on-primary",
  function: "bg-tertiary text-on-primary",
  api: "bg-secondary text-on-primary",
  webhook: "bg-surface-container-high text-on-surface-variant",
};

export default function ToolsPage() {
  const router = useRouter();
  const [view, setView] = useState<ViewMode>("grid");
  const [deleteTarget, setDeleteTarget] = useState<AgentTool | null>(null);
  const data = useToolsStore((s) => s.data);
  const searchQuery = useToolsStore((s) => s.searchQuery);
  const filters = useToolsStore((s) => s.filters);
  const sortBy = useToolsStore((s) => s.sortBy);
  const page = useToolsStore((s) => s.page);
  const pageSize = useToolsStore((s) => s.pageSize);
  const setPage = useToolsStore((s) => s.setPage);
  const setPageSize = useToolsStore((s) => s.setPageSize);
  const removeTool = useToolsStore((s) => s.remove);

  const filteredSorted = useMemo(() => {
    let result = [...data];
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          (t.description?.toLowerCase().includes(q) ?? false),
      );
    }
    if (filters.type && filters.type !== "all") {
      result = result.filter((t) => t.type === filters.type);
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

  const tableColumns: ColumnDef<AgentTool, unknown>[] = useMemo(
    () => [
      {
        accessorKey: "name",
        header: "Tool Name",
        cell: ({ getValue }) => (
          <code className="font-mono text-[length:var(--text-body-md)] text-on-surface">{getValue() as string}</code>
        ),
      },
      {
        accessorKey: "type",
        header: "Type",
        cell: ({ getValue }) => {
          const t = getValue() as string;
          return (
            <span className={`px-2 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest ${typeColors[t] ?? "bg-surface-container-high text-on-surface-variant"}`}>
              {t}
            </span>
          );
        },
      },
      { accessorKey: "description", header: "Description" },
      {
        accessorKey: "endpoint",
        header: "Endpoint",
        cell: ({ getValue }) => (
          <span className="font-mono text-[length:var(--text-body-sm)] text-on-surface-variant truncate block max-w-[250px]">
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
          Tool &amp; MCP Bindings
        </h1>
        <p className="text-lg text-on-surface-variant font-body max-w-2xl border-l-4 border-primary pl-4">
          Configure and manage tools, APIs, and MCP integrations for your agents.
        </p>
      </header>

      <div className="flex items-end gap-4 mb-8 flex-wrap">
        <div className="flex-1 min-w-0">
          <ToolsSearchFilterBar />
        </div>
        <ViewSwitcher view={view} onChange={setView} />
      </div>

      {view === "grid" && (
        <>
          {filteredSorted.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-on-surface-variant">
              <Icon name="build" size={48} className="opacity-40" />
              <span className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest">
                No tools match the current criteria
              </span>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5 4xl:grid-cols-6 gap-8 mb-6">
                {paginatedData.map((tool) => (
                  <ToolCard
                    key={tool.id}
                    tool={tool}
                    onOpen={() => router.push(`/agents/tools/${tool.id}`)}
                    onDelete={() => setDeleteTarget(tool)}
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
        <DataTable<AgentTool>
          columns={tableColumns}
          data={paginatedData}
          totalCount={filteredSorted.length}
          page={page}
          pageSize={pageSize}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
          emptyMessage="No tools configured"
          emptyIcon="build"
          onRowClick={(row) => router.push(`/agents/tools/${row.id}`)}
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
        title="Delete Tool"
        description={`Are you sure you want to delete "${deleteTarget?.name ?? ""}"? This action cannot be undone.`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        variant="danger"
        onConfirm={() => {
          if (deleteTarget) removeTool(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
