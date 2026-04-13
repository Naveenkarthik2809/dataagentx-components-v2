"use client";

import { useCallback, useMemo } from "react";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { useUrlState } from "@/hooks/use-url-state";
import { agents } from "@/lib/mock/generators";
import { mockId, daysAgo } from "@/lib/mock/generators/helpers";

interface AgentRunLog {
  id: string;
  agentName: string;
  status: "success" | "failed" | "running" | "queued";
  duration: string;
  tokensUsed: number;
  startedAt: string;
  completedAt: string | null;
}

const agentRuns: AgentRunLog[] = Array.from({ length: 24 }, (_, i) => ({
  id: mockId("orun"),
  agentName: agents[i % agents.length].name,
  status: (["success", "success", "success", "failed", "running", "queued"] as AgentRunLog["status"][])[i % 6],
  duration: `${(0.5 + i * 0.4).toFixed(1)}s`,
  tokensUsed: 200 + i * 312,
  startedAt: daysAgo(i % 7),
  completedAt: i % 6 < 3 ? daysAgo(Math.max(0, (i % 7) - 1)) : null,
}));

const statusMap: Record<string, StatusType> = {
  success: "healthy",
  failed: "failed",
  running: "running",
  queued: "pending",
};

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(20),
});

export default function AgentRunsPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);

  const paginatedData = useMemo(() => {
    const start = (urlState.page - 1) * urlState.pageSize;
    return agentRuns.slice(start, start + urlState.pageSize);
  }, [urlState.page, urlState.pageSize]);

  const columns: ColumnDef<AgentRunLog, unknown>[] = useMemo(
    () => [
      { accessorKey: "agentName", header: "Agent" },
      {
        accessorKey: "duration",
        header: "Duration",
        cell: ({ getValue }) => (
          <code className="font-mono text-[length:var(--text-label-md)]">{getValue() as string}</code>
        ),
      },
      {
        accessorKey: "tokensUsed",
        header: "Tokens",
        cell: ({ getValue }) => (getValue() as number).toLocaleString(),
      },
      {
        accessorKey: "startedAt",
        header: "Started",
        cell: ({ getValue }) => new Date(getValue() as string).toLocaleDateString(),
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
        Agent Runs
      </h1>

      <DataTable<AgentRunLog>
        title="Agent Run Logs"
        columns={columns}
        data={paginatedData}
        totalCount={agentRuns.length}
        page={urlState.page}
        pageSize={urlState.pageSize}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
        emptyMessage="No agent runs recorded"
        emptyIcon="smart_toy"
      />
    </div>
  );
}
