"use client";

import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";
import { MetricEditor } from "@/components/semantic-architect/metric-editor";
import { Icon } from "@/components/ui/icon";

export function StepMetrics() {
  const tables = useSemanticArchitectStore((s) => s.tables);
  const metrics = useSemanticArchitectStore((s) => s.metrics);
  const selectedMetricId = useSemanticArchitectStore((s) => s.selectedMetricId);
  const selectMetric = useSemanticArchitectStore((s) => s.selectMetric);
  const metricFilterQuery = useSemanticArchitectStore((s) => s.metricFilterQuery);
  const setMetricFilterQuery = useSemanticArchitectStore((s) => s.setMetricFilterQuery);
  const addMetric = useSemanticArchitectStore((s) => s.addMetric);

  const selectedTables = tables.filter((t) => t.selected);
  const firstTable = selectedTables[0]?.name ?? "table";

  const query = metricFilterQuery.toLowerCase();
  const filteredMetrics = query
    ? metrics.filter((m) => m.name.toLowerCase().includes(query))
    : metrics;

  const selectedMetric = metrics.find((m) => m.id === selectedMetricId);

  return (
    <div className="flex h-full min-h-0 flex-1 overflow-hidden">
      {/* Left panel — metric list */}
      <nav className="flex w-60 shrink-0 flex-col border-r border-outline-variant bg-surface">
        {/* Filter input */}
        <div className="border-b border-outline-variant p-3">
          <div className="flex items-center gap-2 border border-outline-variant bg-surface-container-lowest px-3 py-2">
            <Icon name="filter_list" size={18} className="text-on-surface-variant" />
            <input
              type="text"
              placeholder="Filter metrics…"
              value={metricFilterQuery}
              onChange={(e) => setMetricFilterQuery(e.target.value)}
              className="flex-1 bg-transparent text-on-surface placeholder:text-on-surface-variant focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-1 flex-col gap-1 overflow-auto p-3">
          {filteredMetrics.map((metric) => {
            const isSelected = metric.id === selectedMetricId;
            return (
              <button
                key={metric.id}
                type="button"
                onClick={() => selectMetric(metric.id)}
                className={`px-3 py-2 text-left text-[length:var(--text-body-sm)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  isSelected
                    ? "bg-surface-container-low font-label text-on-surface"
                    : "text-on-surface-variant"
                }`}
              >
                {metric.name}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              addMetric({
                name: "New Metric",
                entity: firstTable,
                aggregation: "SUM",
                dataType: "integer",
                expression: `SELECT COUNT(*)\nFROM ${firstTable};`,
                previewData: [],
              });
            }}
            disabled={selectedTables.length === 0}
            className="mt-2 inline-flex items-center gap-1 px-3 py-2 text-left text-[length:var(--text-body-sm)] text-primary transition-colors hover:bg-primary/5 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Icon name="add" size={16} />
            Add Metric
          </button>
        </div>
      </nav>

      {/* Main area */}
      <div className="flex-1 overflow-auto p-4">
        {selectedMetric ? (
          <MetricEditor metric={selectedMetric} />
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 py-16 text-on-surface-variant">
            <Icon name="analytics" size={48} />
            <p>Select a metric to edit</p>
          </div>
        )}
      </div>
    </div>
  );
}
