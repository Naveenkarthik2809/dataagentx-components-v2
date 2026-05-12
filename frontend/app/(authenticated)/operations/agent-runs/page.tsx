"use client";

import { useCallback, useEffect, useMemo } from "react";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { useUrlState } from "@/hooks/use-url-state";
import { useAgentRunsStore } from "@/stores/agent-runs-store";

interface AgentRunLog {
  id: string;
  agentName: string;
  status: "success" | "failed" | "running" | "queued";
  duration: string;
  tokensUsed: number;
  startedAt: string;
  completedAt: string | null;
}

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
  const agentRunsData = useAgentRunsStore((s) => s.data);
  const fetchAgentRuns = useAgentRunsStore((s) => s.fetch);

  useEffect(() => {
    fetchAgentRuns();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const agentRuns: AgentRunLog[] = useMemo(() => agentRunsData.map((r) => ({
    id: r.id,
    agentName: r.agentName,
    status: r.status as AgentRunLog["status"],
    duration: r.duration,
    tokensUsed: r.tokensUsed,
    startedAt: r.timestamp,
    completedAt: r.status === "success" ? r.timestamp : null,
  })), [agentRunsData]);

  const paginatedData = useMemo(() => {
    const start = (urlState.page - 1) * urlState.pageSize;
    return agentRuns.slice(start, start + urlState.pageSize);
  }, [agentRuns, urlState.page, urlState.pageSize]);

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
