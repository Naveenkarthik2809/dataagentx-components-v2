"use client";

import { useCallback, useMemo } from "react";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { DataTable } from "@/components/ui/data-table";
import { useUrlState } from "@/hooks/use-url-state";
import { prompts } from "@/lib/mock/generators";

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(20),
});

export default function PromptsPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);

  const paginatedData = useMemo(() => {
    const start = (urlState.page - 1) * urlState.pageSize;
    return prompts.slice(start, start + urlState.pageSize);
  }, [urlState.page, urlState.pageSize]);

  const columns: ColumnDef<(typeof prompts)[number], unknown>[] = useMemo(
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

  const handlePageChange = useCallback((page: number) => setUrlState({ page }), [setUrlState]);
  const handlePageSizeChange = useCallback(
    (pageSize: number) => setUrlState({ pageSize, page: 1 }),
    [setUrlState],
  );

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">
        Prompt Library
      </h1>
      <DataTable
        title="Prompts"
        columns={columns}
        data={paginatedData}
        totalCount={prompts.length}
        page={urlState.page}
        pageSize={urlState.pageSize}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
        emptyMessage="No prompts found"
        emptyIcon="description"
      />
    </div>
  );
}
