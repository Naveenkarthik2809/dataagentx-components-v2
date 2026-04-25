"use client";

import { useMemo } from "react";
import { Icon } from "@/components/ui/icon";
import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";
import type { Metric, AggregationType, MetricDataType, MetricPreviewRow } from "@/lib/semantic-architect/types";

const AGGREGATION_OPTIONS: AggregationType[] = ["SUM", "COUNT", "AVG", "MIN", "MAX", "MEDIAN"];
const DATA_TYPE_OPTIONS: MetricDataType[] = ["currency", "integer", "decimal", "percentage"];

export interface MetricEditorProps {
  metric: Metric;
}

export function MetricEditor({ metric }: MetricEditorProps) {
  const tables = useSemanticArchitectStore((s) => s.tables);
  const metricPreviewExpanded = useSemanticArchitectStore(
    (s) => s.metricPreviewExpanded,
  );
  const toggleMetricPreview = useSemanticArchitectStore(
    (s) => s.toggleMetricPreview,
  );
  const updateMetric = useSemanticArchitectStore((s) => s.updateMetric);
  const removeMetric = useSemanticArchitectStore((s) => s.removeMetric);

  const selectedTables = tables.filter((t) => t.selected);
  const sourceTable = selectedTables.find((t) => t.name === metric.entity);

  // Generate mock preview data from the source table columns
  const generatePreview = () => {
    if (!sourceTable) return;
    const cols = sourceTable.columns;
    const rows: MetricPreviewRow[] = [];
    for (let i = 0; i < 5; i++) {
      const row: MetricPreviewRow = {};
      cols.forEach((col) => {
        if (col.type.startsWith("INT") || col.type.startsWith("DECIMAL")) {
          row[col.name] = Math.round(Math.random() * 10000) / 100;
        } else if (col.type.includes("DATE") || col.type.includes("TIMESTAMP")) {
          const d = new Date(2024, Math.floor(Math.random() * 12), Math.floor(Math.random() * 28) + 1);
          row[col.name] = d.toISOString().split("T")[0];
        } else {
          row[col.name] = `${col.name}_${i + 1}`;
        }
      });
      // Add computed metric column
      row[`${metric.aggregation.toLowerCase()}_result`] = Math.round(Math.random() * 100000) / 100;
      rows.push(row);
    }
    updateMetric(metric.id, { previewData: rows });
  };

  const previewColumns = metric.previewData.length > 0
    ? Object.keys(metric.previewData[0])
    : [];

  const computedColumn = previewColumns[previewColumns.length - 1];

  return (
    <div className="flex flex-col gap-4">
      {/* Metric Name */}
      <label className="flex flex-col gap-1">
        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          Metric Name
        </span>
        <input
          type="text"
          value={metric.name}
          onChange={(e) => updateMetric(metric.id, { name: e.target.value })}
          className="border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface focus:border-primary focus:outline-none"
        />
      </label>

      {/* Entity */}
      <label className="flex flex-col gap-1">
        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          Source Table
        </span>
        <select
          value={metric.entity}
          onChange={(e) => updateMetric(metric.id, { entity: e.target.value })}
          className="border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface focus:border-primary focus:outline-none"
        >
          {selectedTables.map((t) => (
            <option key={t.id} value={t.name}>{t.name}</option>
          ))}
        </select>
      </label>

      {/* Aggregation & Data Type */}
      <div className="grid grid-cols-2 gap-4">
        <label className="flex flex-col gap-1">
          <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
            Aggregation Type
          </span>
          <select
            value={metric.aggregation}
            onChange={(e) => updateMetric(metric.id, { aggregation: e.target.value as AggregationType })}
            className="border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface focus:border-primary focus:outline-none"
          >
            {AGGREGATION_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>{opt}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
            Data Type
          </span>
          <select
            value={metric.dataType}
            onChange={(e) => updateMetric(metric.id, { dataType: e.target.value as MetricDataType })}
            className="border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface focus:border-primary focus:outline-none"
          >
            {DATA_TYPE_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>{opt}</option>
            ))}
          </select>
        </label>
      </div>

      {/* SQL Expression */}
      <label className="flex flex-col gap-1">
        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          Expression
        </span>
        <textarea
          value={metric.expression}
          onChange={(e) => updateMetric(metric.id, { expression: e.target.value })}
          spellCheck={false}
          rows={5}
          className="w-full resize-y border border-outline-variant bg-surface-container-low p-3 font-mono text-[length:var(--text-body-sm)] text-on-surface focus:border-primary focus:outline-none"
        />
      </label>

      {/* Data Preview */}
      <section>
        <button
          type="button"
          onClick={toggleMetricPreview}
          className="flex items-center gap-2 font-label text-on-surface transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <Icon
            name={metricPreviewExpanded ? "expand_more" : "chevron_right"}
            size={20}
          />
          Data Preview
        </button>

        {metricPreviewExpanded && (
          <div className="mt-2">
            {metric.previewData.length === 0 ? (
              <div className="flex flex-col items-center gap-3 border border-dashed border-outline-variant py-8">
                <Icon name="table_view" size={32} className="text-on-surface-variant" />
                <p className="text-[length:var(--text-body-sm)] text-on-surface-variant">
                  No preview data yet
                </p>
                <button
                  type="button"
                  onClick={generatePreview}
                  disabled={!sourceTable}
                  className="inline-flex items-center gap-2 bg-primary px-4 py-2 font-label text-[length:var(--text-label-sm)] text-on-primary disabled:opacity-50"
                >
                  <Icon name="play_arrow" size={16} />
                  Generate Preview
                </button>
              </div>
            ) : (
              <>
                <div className="mb-2 flex justify-end">
                  <button
                    type="button"
                    onClick={generatePreview}
                    className="inline-flex items-center gap-1 text-[length:var(--text-label-sm)] text-primary hover:underline"
                  >
                    <Icon name="refresh" size={14} />
                    Refresh
                  </button>
                </div>
                <div className="overflow-auto border border-outline-variant">
                  <table className="w-full border-collapse text-[length:var(--text-body-sm)]">
                    <thead>
                      <tr className="bg-surface-container-low">
                        {previewColumns.map((col) => (
                          <th
                            key={col}
                            className="border-b border-outline-variant px-3 py-2 text-left font-label text-on-surface-variant"
                          >
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {metric.previewData.map((row, i) => (
                        <tr key={i} className="border-b border-outline-variant last:border-b-0">
                          {previewColumns.map((col) => (
                            <td
                              key={col}
                              className={`px-3 py-2 ${
                                col === computedColumn
                                  ? "font-bold text-tertiary"
                                  : "text-on-surface"
                              }`}
                            >
                              {row[col]}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}
      </section>

      {/* Delete */}
      <div className="border-t border-outline-variant pt-4">
        <button
          type="button"
          onClick={() => removeMetric(metric.id)}
          className="inline-flex items-center gap-1 px-4 py-2 font-label text-error transition-colors"
        >
          <Icon name="delete" size={16} />
          Remove Metric
        </button>
      </div>
    </div>
  );
}
