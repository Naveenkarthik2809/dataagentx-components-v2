"use client";

import { useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { MetricCard } from "@/components/ui/metric-card";
import { useAgentsStore } from "@/stores/agents-store";
import { useAgentRunsStore } from "@/stores/agent-runs-store";

type StatusFilter = "all" | "success" | "failed" | "running";

export default function AgentsMonitoringPage() {
  const agents = useAgentsStore((s) => s.data);
  const fetchAgents = useAgentsStore((s) => s.fetch);
  const runs = useAgentRunsStore((s) => s.data);
  const fetchRuns = useAgentRunsStore((s) => s.fetch);

  useEffect(() => {
    fetchAgents();
    fetchRuns();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [selectedAgent, setSelectedAgent] = useState("");

  const agentNames = useMemo(() => [...new Set(runs.map((r) => r.agentName))], [runs]);

  const filteredRuns = useMemo(() => {
    let result = [...runs];
    if (statusFilter !== "all") result = result.filter((r) => r.status === statusFilter);
    if (selectedAgent) result = result.filter((r) => r.agentName === selectedAgent);
    return result;
  }, [runs, statusFilter, selectedAgent]);

  const successRate = useMemo(() => {
    if (runs.length === 0) return 0;
    return Math.round((runs.filter((r) => r.status === "success").length / runs.length) * 100);
  }, [runs]);

  const totalTokens = useMemo(() => runs.reduce((sum, r) => sum + r.tokensUsed, 0), [runs]);
  const activeAgents = useMemo(() => agents.filter((a) => a.status === "active").length, [agents]);
  const runningCount = useMemo(() => runs.filter((r) => r.status === "running").length, [runs]);

  const statusIcon = (status: string) => {
    switch (status) {
      case "success": return "check_circle";
      case "failed": return "cancel";
      case "running": return "pending";
      default: return "help";
    }
  };

  const statusColor = (status: string) => {
    switch (status) {
      case "success": return "text-tertiary";
      case "failed": return "text-error";
      case "running": return "text-primary";
      default: return "text-on-surface-variant";
    }
  };

  return (
    <div className="p-[var(--content-padding)]">
      {/* Summary metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <MetricCard label="Active Agents" value={activeAgents} trend="up" trendValue={`${activeAgents}`} />
        <MetricCard label="Success Rate" value={`${successRate}%`} trend="up" trendValue="+3%" />
        <MetricCard label="Total Tokens" value={totalTokens.toLocaleString()} trend="up" trendValue="+22%" />
        <MetricCard label="Running Now" value={runningCount} trend="neutral" />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-4 mb-8">
        <div className="flex gap-2">
          {(["all", "success", "failed", "running"] as StatusFilter[]).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-4 py-2 border-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
                statusFilter === status
                  ? "border-primary bg-surface-container-low text-primary"
                  : "border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:border-outline"
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        <select
          value={selectedAgent}
          onChange={(e) => setSelectedAgent(e.target.value)}
          className="bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
        >
          <option value="">All Agents</option>
          {agentNames.map((name) => (
            <option key={name} value={name}>{name}</option>
          ))}
        </select>
      </div>

      {/* Runs table */}
      <div className="bg-surface-container-lowest shadow-brutalist p-5">
        <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
          Agent Runs ({filteredRuns.length})
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-outline-variant">
                <th className="px-3 py-2 text-left font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Status</th>
                <th className="px-3 py-2 text-left font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Agent</th>
                <th className="px-3 py-2 text-left font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Duration</th>
                <th className="px-3 py-2 text-right font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Tokens</th>
                <th className="px-3 py-2 text-left font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {filteredRuns.slice(0, 20).map((run) => (
                <tr key={run.id} className="border-b border-outline-variant/50 hover:bg-surface-container-low">
                  <td className="px-3 py-2">
                    <span className={`inline-flex items-center gap-1 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest ${statusColor(run.status)}`}>
                      <Icon name={statusIcon(run.status)} size={14} />
                      {run.status}
                    </span>
                  </td>
                  <td className="px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface font-medium">{run.agentName}</td>
                  <td className="px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface-variant">{run.duration}</td>
                  <td className="px-3 py-2 text-right font-body text-[length:var(--text-body-md)] text-on-surface">{run.tokensUsed.toLocaleString()}</td>
                  <td className="px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface-variant">
                    {new Date(run.timestamp).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
