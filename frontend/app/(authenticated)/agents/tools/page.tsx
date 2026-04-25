"use client";

import { useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { DataTable } from "@/components/ui/data-table";
import { Icon } from "@/components/ui/icon";
import { useUrlState } from "@/hooks/use-url-state";
import { useToolsStore } from "@/stores/tools-store";

const typeColors: Record<string, string> = {
  mcp: "bg-primary text-on-primary",
  function: "bg-tertiary text-on-primary",
  api: "bg-secondary text-on-primary",
  webhook: "bg-surface-container-high text-on-surface-variant",
};

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(20),
});

export default function ToolsPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);
  const router = useRouter();
  const toolsData = useToolsStore((s) => s.data);

  const paginatedData = useMemo(() => {
    const start = (urlState.page - 1) * urlState.pageSize;
    return toolsData.slice(start, start + urlState.pageSize);
  }, [urlState.page, urlState.pageSize, toolsData]);

  const columns: ColumnDef<(typeof toolsData)[number], unknown>[] = useMemo(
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

  const handlePageChange = useCallback((page: number) => setUrlState({ page }), [setUrlState]);
  const handlePageSizeChange = useCallback(
    (pageSize: number) => setUrlState({ pageSize, page: 1 }),
    [setUrlState],
  );

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <div className="flex items-center justify-between mb-6">
        <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface">
          Tool &amp; MCP Bindings
        </h1>
        <button
          type="button"
          onClick={() => router.push("/agents/tools/new")}
          className="flex items-center gap-2 bg-primary text-on-primary px-4 py-2.5 font-headline text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
        >
          <Icon name="add" size={20} />
          New Tool
        </button>
      </div>
      <DataTable
        title="Tools"
        columns={columns}
        data={paginatedData}
        totalCount={toolsData.length}
        page={urlState.page}
        pageSize={urlState.pageSize}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
        emptyMessage="No tools configured"
        emptyIcon="build"
      />
    </div>
  );
}
