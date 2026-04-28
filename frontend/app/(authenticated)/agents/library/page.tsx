"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { type ColumnDef } from "@tanstack/react-table";
import { AgentCard } from "@/components/agents/agent-card";
import { ViewSwitcher, type ViewMode } from "@/components/pipelines/view-switcher";
import { Pagination } from "@/components/ui/pagination";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Icon } from "@/components/ui/icon";
import { AgentsSearchFilterBar } from "@/components/agents/search-filter-bar";
import { useAgentsStore } from "@/stores/agents-store";
import type { Agent } from "@/lib/mock/generators/agents";

const statusMap: Record<string, StatusType> = {
  active: "healthy",
  inactive: "stopped",
  error: "failed",
};

export default function AgentLibraryPage() {
  const router = useRouter();
  const [view, setView] = useState<ViewMode>("grid");
  const [deleteTarget, setDeleteTarget] = useState<Agent | null>(null);
  const data = useAgentsStore((s) => s.data);
  const searchQuery = useAgentsStore((s) => s.searchQuery);
  const filters = useAgentsStore((s) => s.filters);
  const sortBy = useAgentsStore((s) => s.sortBy);
  const page = useAgentsStore((s) => s.page);
  const pageSize = useAgentsStore((s) => s.pageSize);
  const setPage = useAgentsStore((s) => s.setPage);
  const setPageSize = useAgentsStore((s) => s.setPageSize);
  const removeAgent = useAgentsStore((s) => s.remove);

  const filteredSorted = useMemo(() => {
    let result = [...data];
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          (a.description?.toLowerCase().includes(q) ?? false),
      );
    }
    if (filters.status && filters.status !== "all") {
      result = result.filter((a) => a.status === filters.status);
    }
    if (filters.modelName && filters.modelName !== "all") {
      result = result.filter((a) => a.modelName === filters.modelName);
    }
    result.sort((a, b) => {
      switch (sortBy) {
        case "nameDesc":
          return b.name.localeCompare(a.name);
        case "mostRuns":
          return b.totalRuns - a.totalRuns;
        case "highestSuccessRate":
          return b.successRate - a.successRate;
        default:
          return a.name.localeCompare(b.name);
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

  const tableColumns: ColumnDef<Agent, unknown>[] = useMemo(
    () => [
      { accessorKey: "name", header: "Agent" },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ getValue }) => {
          const s = getValue() as string;
          return <StatusBadge status={statusMap[s] ?? "pending"} label={s} />;
        },
      },
      { accessorKey: "modelName", header: "Model" },
      { accessorKey: "totalRuns", header: "Runs" },
      {
        accessorKey: "successRate",
        header: "Success Rate",
        cell: ({ getValue }) => `${getValue()}%`,
      },
      { accessorKey: "owner", header: "Owner" },
    ],
    [],
  );

  return (
    <div className="p-[var(--content-padding)]">
      <header className="mb-12 max-w-5xl">
        <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface tracking-tight leading-none mb-4">
          Agent Library
        </h1>
        <p className="text-lg text-on-surface-variant font-body max-w-2xl border-l-4 border-primary pl-4">
          Browse, manage, and deploy AI agents across your data platform.
        </p>
      </header>

      {/* Search, Filters & View Switcher */}
      <div className="flex items-end gap-4 mb-8 flex-wrap">
        <div className="flex-1 min-w-0">
          <AgentsSearchFilterBar />
        </div>
        <ViewSwitcher view={view} onChange={setView} />
      </div>

      {/* Grid View */}
      {view === "grid" && (
        <>
          {filteredSorted.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-on-surface-variant">
              <Icon name="smart_toy" size={48} className="opacity-40" />
              <span className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest">
                No agents match the current criteria
              </span>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5 4xl:grid-cols-6 gap-8 mb-6">
                {paginatedData.map((agent) => (
                  <AgentCard
                    key={agent.id}
                    agent={agent}
                    onOpen={() => router.push(`/agents/library/${agent.id}`)}
                    onDelete={() => setDeleteTarget(agent)}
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

      {/* Table View */}
      {view === "table" && (
        <DataTable<Agent>
          columns={tableColumns}
          data={paginatedData}
          totalCount={filteredSorted.length}
          page={page}
          pageSize={pageSize}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
          emptyMessage="No agents found"
          emptyIcon="smart_toy"
          onRowClick={(row) => router.push(`/agents/library/${row.id}`)}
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
        title="Delete Agent"
        description={`Are you sure you want to delete "${deleteTarget?.name ?? ""}"? This action cannot be undone.`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        variant="danger"
        onConfirm={() => {
          if (deleteTarget) removeAgent(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
