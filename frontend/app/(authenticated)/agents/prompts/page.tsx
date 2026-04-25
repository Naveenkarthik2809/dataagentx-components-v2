"use client";

import { useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { DataTable } from "@/components/ui/data-table";
import { Icon } from "@/components/ui/icon";
import { useUrlState } from "@/hooks/use-url-state";
import { usePromptsStore } from "@/stores/prompts-store";
import type { Prompt } from "@/lib/mock/generators";

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(20),
});

export default function PromptsPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);
  const router = useRouter();
  const promptsData = usePromptsStore((s) => s.data);

  const paginatedData = useMemo(() => {
    const start = (urlState.page - 1) * urlState.pageSize;
    return promptsData.slice(start, start + urlState.pageSize);
  }, [urlState.page, urlState.pageSize, promptsData]);

  const columns: ColumnDef<Prompt, unknown>[] = useMemo(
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
      <div className="flex items-center justify-between mb-6">
        <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface">
          Prompt Library
        </h1>
        <button
          type="button"
          onClick={() => router.push("/agents/prompt-designer")}
          className="flex items-center gap-2 bg-primary text-on-primary px-4 py-2.5 font-headline text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
        >
          <Icon name="add" size={20} />
          New Prompt
        </button>
      </div>
      <DataTable
        title="Prompts"
        columns={columns}
        data={paginatedData}
        totalCount={promptsData.length}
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
