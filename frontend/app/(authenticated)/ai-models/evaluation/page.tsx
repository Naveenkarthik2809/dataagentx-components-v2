"use client";

import { useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { MetricCard } from "@/components/ui/metric-card";
import { useAiModelsStore } from "@/stores/ai-models-store";

type EvalMetric = "latency" | "cost" | "contextWindow";

const metricLabels: Record<EvalMetric, string> = {
  latency: "Latency (ms)",
  cost: "Cost / 1k tokens",
  contextWindow: "Context Window",
};

export default function AiModelsEvaluationPage() {
  const models = useAiModelsStore((s) => s.data);
  const fetchModels = useAiModelsStore((s) => s.fetch);

  useEffect(() => {
    fetchModels();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [selectedMetric, setSelectedMetric] = useState<EvalMetric>("latency");
  const [filterProvider, setFilterProvider] = useState("");

  const providers = useMemo(() => [...new Set(models.map((m) => m.provider))], [models]);

  const filtered = useMemo(() => {
    if (!filterProvider) return models;
    return models.filter((m) => m.provider === filterProvider);
  }, [models, filterProvider]);

  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => {
      switch (selectedMetric) {
        case "latency":
          return a.latencyMs - b.latencyMs;
        case "cost":
          return a.costPer1kTokens - b.costPer1kTokens;
        case "contextWindow":
          return b.contextWindow - a.contextWindow;
        default:
          return 0;
      }
    });
  }, [filtered, selectedMetric]);

  const avgLatency = useMemo(() => {
    if (filtered.length === 0) return 0;
    return Math.round(filtered.reduce((sum, m) => sum + m.latencyMs, 0) / filtered.length);
  }, [filtered]);

  const avgCost = useMemo(() => {
    if (filtered.length === 0) return "0";
    return (filtered.reduce((sum, m) => sum + m.costPer1kTokens, 0) / filtered.length).toFixed(4);
  }, [filtered]);

  const deployedCount = useMemo(() => filtered.filter((m) => m.status === "deployed").length, [filtered]);

  return (
    <div className="p-[var(--content-padding)]">
      {/* Summary metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <MetricCard label="Models Evaluated" value={filtered.length} />
        <MetricCard label="Avg Latency" value={`${avgLatency}ms`} trend="down" trendValue="-12%" />
        <MetricCard label="Avg Cost/1k" value={`$${avgCost}`} trend="neutral" />
        <MetricCard label="Deployed" value={deployedCount} trend="up" trendValue={`${deployedCount}`} />
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-4 mb-8">
        <div className="flex gap-2">
          {(Object.keys(metricLabels) as EvalMetric[]).map((metric) => (
            <button
              key={metric}
              type="button"
              onClick={() => setSelectedMetric(metric)}
              className={`px-4 py-2 border-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
                selectedMetric === metric
                  ? "border-primary bg-surface-container-low text-primary"
                  : "border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:border-outline"
              }`}
            >
              {metricLabels[metric]}
            </button>
          ))}
        </div>

        <select
          value={filterProvider}
          onChange={(e) => setFilterProvider(e.target.value)}
          className="bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
        >
          <option value="">All Providers</option>
          {providers.map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
      </div>

      {/* Evaluation table */}
      <div className="bg-surface-container-lowest shadow-brutalist p-5">
        <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
          Evaluation Results
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-outline-variant">
                <th className="px-3 py-2 text-left font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Rank</th>
                <th className="px-3 py-2 text-left font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Model</th>
                <th className="px-3 py-2 text-left font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Provider</th>
                <th className="px-3 py-2 text-left font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Type</th>
                <th className="px-3 py-2 text-left font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Status</th>
                <th className="px-3 py-2 text-right font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                  {metricLabels[selectedMetric]}
                </th>
              </tr>
            </thead>
            <tbody>
              {sorted.slice(0, 15).map((model, i) => (
                <tr key={model.id} className="border-b border-outline-variant/50 hover:bg-surface-container-low">
                  <td className="px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface-variant">{i + 1}</td>
                  <td className="px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface font-medium">{model.name}</td>
                  <td className="px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface-variant">{model.provider}</td>
                  <td className="px-3 py-2">
                    <span className="inline-block px-2 py-0.5 bg-surface-container-low border border-outline-variant font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                      {model.type}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <span className={`inline-flex items-center gap-1 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest ${
                      model.status === "deployed" ? "text-tertiary" : model.status === "available" ? "text-primary" : "text-on-surface-variant"
                    }`}>
                      <Icon name={model.status === "deployed" ? "check_circle" : model.status === "available" ? "radio_button_unchecked" : "cancel"} size={14} />
                      {model.status}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right font-body text-[length:var(--text-body-md)] text-on-surface">
                    {selectedMetric === "latency" && `${model.latencyMs}ms`}
                    {selectedMetric === "cost" && `$${model.costPer1kTokens.toFixed(4)}`}
                    {selectedMetric === "contextWindow" && model.contextWindow.toLocaleString()}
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
