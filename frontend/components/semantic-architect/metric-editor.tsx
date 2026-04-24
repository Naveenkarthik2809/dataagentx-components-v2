"use client";

import { Icon } from "@/components/ui/icon";
import { SqlDisplay } from "@/components/semantic-architect/sql-display";
import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";
import type { Metric } from "@/lib/semantic-architect/types";

export interface MetricEditorProps {
  metric: Metric;
}

export function MetricEditor({ metric }: MetricEditorProps) {
  const metricPreviewExpanded = useSemanticArchitectStore(
    (s) => s.metricPreviewExpanded,
  );
  const toggleMetricPreview = useSemanticArchitectStore(
    (s) => s.toggleMetricPreview,
  );

  const previewColumns = metric.previewData.length > 0
    ? Object.keys(metric.previewData[0])
    : [];

  // Last column is the computed value
  const computedColumn = previewColumns[previewColumns.length - 1];

  return (
    <div className="flex flex-col gap-4">
      {/* Entity tag */}
      <div>
        <span className="inline-flex items-center gap-1 bg-surface-container-high px-3 py-1 font-label text-[length:var(--text-label-sm)] text-on-surface">
          <Icon name="table_chart" size={14} className="text-primary" />
          {metric.entity}
        </span>
      </div>

      {/* Aggregation & Data Type */}
      <div className="grid grid-cols-2 gap-4">
        <label className="flex flex-col gap-1">
          <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
            Aggregation Type
          </span>
          <select
            value={metric.aggregation}
            readOnly
            className="border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface focus:border-primary focus:outline-none"
          >
            <option>{metric.aggregation}</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
            Data Type
          </span>
          <select
            value={metric.dataType}
            readOnly
            className="border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface focus:border-primary focus:outline-none"
          >
            <option>{metric.dataType}</option>
          </select>
        </label>
      </div>

      {/* SQL Expression */}
      <div className="flex flex-col gap-1">
        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          Expression
        </span>
        <SqlDisplay code={metric.expression} className="p-2" />
      </div>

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

        {metricPreviewExpanded && metric.previewData.length > 0 && (
          <div className="mt-2 overflow-auto border border-outline-variant">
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
        )}
      </section>
    </div>
  );
}
