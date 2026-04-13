"use client";

import { useCallback, useMemo } from "react";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { useUrlState } from "@/hooks/use-url-state";
import { rules } from "@/lib/mock/generators";
import { sources } from "@/lib/mock/generators";
import { mockId } from "@/lib/mock/generators/helpers";

interface RuleAttachment {
  id: string;
  ruleName: string;
  ruleType: string;
  sourceName: string;
  status: "active" | "paused" | "error";
  matchCount: number;
  lastEvaluatedAt: string;
}

const attachments: RuleAttachment[] = Array.from({ length: 24 }, (_, i) => ({
  id: mockId("ratt"),
  ruleName: rules[i % rules.length].name,
  ruleType: rules[i % rules.length].type,
  sourceName: sources[i % sources.length].name,
  status: (["active", "active", "active", "paused", "error"] as RuleAttachment["status"][])[i % 5],
  matchCount: 100 + i * 47,
  lastEvaluatedAt: new Date(Date.now() - i * 3600000).toISOString(),
}));

const statusMap: Record<string, StatusType> = {
  active: "healthy",
  paused: "stopped",
  error: "failed",
};

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(20),
});

export default function RuleAttachmentsPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);

  const paginatedData = useMemo(() => {
    const start = (urlState.page - 1) * urlState.pageSize;
    return attachments.slice(start, start + urlState.pageSize);
  }, [urlState.page, urlState.pageSize]);

  const columns: ColumnDef<RuleAttachment, unknown>[] = useMemo(
    () => [
      { accessorKey: "ruleName", header: "Rule" },
      {
        accessorKey: "ruleType",
        header: "Type",
        cell: ({ getValue }) => (
          <span className="px-2 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
            {getValue() as string}
          </span>
        ),
      },
      { accessorKey: "sourceName", header: "Source" },
      {
        accessorKey: "matchCount",
        header: "Matches",
        cell: ({ getValue }) => (getValue() as number).toLocaleString(),
      },
      {
        accessorKey: "lastEvaluatedAt",
        header: "Last Evaluated",
        cell: ({ getValue }) => new Date(getValue() as string).toLocaleString(),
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

  const handlePageChange = useCallback((page: number) => setUrlState({ page }), [setUrlState]);
  const handlePageSizeChange = useCallback(
    (pageSize: number) => setUrlState({ pageSize, page: 1 }),
    [setUrlState],
  );

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">
        Rule Attachments
      </h1>

      <DataTable<RuleAttachment>
        title="Attachments"
        columns={columns}
        data={paginatedData}
        totalCount={attachments.length}
        page={urlState.page}
        pageSize={urlState.pageSize}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
        emptyMessage="No rule attachments"
        emptyIcon="link"
      />
    </div>
  );
}
