"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";
import type { Metric, AggregationType, MetricDataType, MetricPreviewRow } from "@/lib/semantic-architect/types";

const AGGREGATION_OPTIONS: AggregationType[] = ["SUM", "COUNT", "AVG", "MIN", "MAX", "MEDIAN"];
const DATA_TYPE_OPTIONS: MetricDataType[] = ["currency", "integer", "decimal", "percentage"];
const EDITOR_TABS = [
  { key: "visual" as const, label: "Visual Picker", icon: "tune" },
  { key: "sql" as const, label: "SQL Editor", icon: "code" },
  { key: "ai" as const, label: "AI Assistant", icon: "auto_awesome" },
];

export interface MetricEditorProps {
  metric: Metric;
}

export function MetricEditor({ metric }: MetricEditorProps) {
  const tables = useSemanticArchitectStore((s) => s.tables);
  const metricPreviewExpanded = useSemanticArchitectStore((s) => s.metricPreviewExpanded);
  const toggleMetricPreview = useSemanticArchitectStore((s) => s.toggleMetricPreview);
  const updateMetric = useSemanticArchitectStore((s) => s.updateMetric);
  const removeMetric = useSemanticArchitectStore((s) => s.removeMetric);

  const [activeTab, setActiveTab] = useState<"visual" | "sql" | "ai">("visual");
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiResponse, setAiResponse] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const selectedTables = tables.filter((t) => t.selected);
  const sourceTable = selectedTables.find((t) => t.name === metric.entity);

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
      row[`${metric.aggregation.toLowerCase()}_result`] = Math.round(Math.random() * 100000) / 100;
      rows.push(row);
    }
    updateMetric(metric.id, { previewData: rows });
  };

  const handleAiGenerate = () => {
    if (!aiPrompt.trim()) return;
    setAiLoading(true);
    setAiResponse(null);
    setTimeout(() => {
      setAiResponse(
        `-- AI Generated metric for: ${aiPrompt}\nSELECT ${metric.aggregation}(${sourceTable?.columns[0]?.name ?? "column"})\nFROM ${metric.entity}\n-- WHERE /* condition based on: ${aiPrompt} */;`,
      );
      setAiLoading(false);
    }, 1200);
  };

  const previewColumns = metric.previewData.length > 0 ? Object.keys(metric.previewData[0]) : [];
  const computedColumn = previewColumns[previewColumns.length - 1];

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Editor tabs */}
      <div className="flex shrink-0 gap-1 border-b border-outline-variant px-4 py-2">
        {EDITOR_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-label text-[length:var(--text-label-sm)] rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              activeTab === tab.key
                ? "bg-primary text-on-primary"
                : "bg-surface-container-low text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <Icon name={tab.icon} size={14} />
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-auto p-4">
        {/* ── Visual Picker ── */}
        {activeTab === "visual" && (
          <div className="flex flex-col gap-4">
            <label className="flex flex-col gap-1">
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">Metric Name</span>
              <input
                type="text"
                value={metric.name}
                onChange={(e) => updateMetric(metric.id, { name: e.target.value })}
                className="border border-outline-variant bg-surface-container-lowest px-3 py-2 rounded-lg text-on-surface focus:border-primary focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">Source Table</span>
              <select
                value={metric.entity}
                onChange={(e) => updateMetric(metric.id, { entity: e.target.value })}
                className="border border-outline-variant bg-surface-container-lowest px-3 py-2 rounded-lg text-on-surface focus:border-primary focus:outline-none"
              >
                {selectedTables.map((t) => (
                  <option key={t.id} value={t.name}>{t.name}</option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-4">
              <label className="flex flex-col gap-1">
                <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">Aggregation Type</span>
                <select
                  value={metric.aggregation}
                  onChange={(e) => updateMetric(metric.id, { aggregation: e.target.value as AggregationType })}
                  className="border border-outline-variant bg-surface-container-lowest px-3 py-2 rounded-lg text-on-surface focus:border-primary focus:outline-none"
                >
                  {AGGREGATION_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">Data Type</span>
                <select
                  value={metric.dataType}
                  onChange={(e) => updateMetric(metric.id, { dataType: e.target.value as MetricDataType })}
                  className="border border-outline-variant bg-surface-container-lowest px-3 py-2 rounded-lg text-on-surface focus:border-primary focus:outline-none"
                >
                  {DATA_TYPE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </label>
            </div>

            {/* Data Preview */}
            <section>
              <button
                type="button"
                onClick={toggleMetricPreview}
                className="flex items-center gap-2 font-label text-on-surface transition-colors"
              >
                <Icon name={metricPreviewExpanded ? "expand_more" : "chevron_right"} size={20} />
                Data Preview
              </button>
              {metricPreviewExpanded && (
                <div className="mt-2">
                  {metric.previewData.length === 0 ? (
                    <div className="flex flex-col items-center gap-3 border border-dashed border-outline-variant rounded-lg py-8">
                      <Icon name="table_view" size={32} className="text-on-surface-variant" />
                      <button
                        type="button"
                        onClick={generatePreview}
                        disabled={!sourceTable}
                        className="inline-flex items-center gap-2 bg-primary px-4 py-2 rounded-lg font-label text-[length:var(--text-label-sm)] text-on-primary disabled:opacity-50"
                      >
                        <Icon name="play_arrow" size={16} />
                        Generate Preview
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="mb-2 flex justify-end">
                        <button type="button" onClick={generatePreview} className="inline-flex items-center gap-1 text-[length:var(--text-label-sm)] text-primary hover:underline">
                          <Icon name="refresh" size={14} />
                          Refresh
                        </button>
                      </div>
                      <div className="overflow-auto border border-outline-variant rounded-lg">
                        <table className="w-full border-collapse text-[length:var(--text-body-sm)]">
                          <thead>
                            <tr className="bg-surface-container-low">
                              {previewColumns.map((col) => (
                                <th key={col} className="border-b border-outline-variant px-3 py-2 text-left font-label text-on-surface-variant">{col}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {metric.previewData.map((row, i) => (
                              <tr key={i} className="border-b border-outline-variant last:border-b-0">
                                {previewColumns.map((col) => (
                                  <td key={col} className={`px-3 py-2 ${col === computedColumn ? "font-bold text-tertiary" : "text-on-surface"}`}>{row[col]}</td>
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

            <div className="border-t border-outline-variant pt-3">
              <button type="button" onClick={() => removeMetric(metric.id)} className="inline-flex items-center gap-1 px-4 py-2 rounded-lg font-label text-error">
                <Icon name="delete" size={16} />
                Remove Metric
              </button>
            </div>
          </div>
        )}

        {/* ── SQL Editor ── */}
        {activeTab === "sql" && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">SQL Expression</span>
              <button
                type="button"
                onClick={generatePreview}
                disabled={!sourceTable}
                className="inline-flex items-center gap-1.5 bg-primary px-3 py-1.5 rounded-lg font-label text-[length:var(--text-label-sm)] text-on-primary disabled:opacity-50"
              >
                <Icon name="play_arrow" size={14} />
                Run Preview
              </button>
            </div>
            <textarea
              value={metric.expression}
              onChange={(e) => updateMetric(metric.id, { expression: e.target.value })}
              spellCheck={false}
              rows={10}
              className="w-full resize-y border border-outline-variant bg-surface-container-low p-3 rounded-lg font-mono text-[length:var(--text-body-sm)] text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
        )}

        {/* ── AI Assistant ── */}
        {activeTab === "ai" && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Icon name="auto_awesome" size={16} className="text-primary" />
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">Describe the metric you want to compute</span>
            </div>
            <textarea
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="e.g. Count unique patients admitted in the last 30 days"
              rows={4}
              className="w-full resize-none border border-outline-variant bg-surface-container-lowest p-3 rounded-lg text-[length:var(--text-body-sm)] text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAiGenerate}
              disabled={!aiPrompt.trim() || aiLoading}
              className="inline-flex items-center gap-2 bg-primary px-4 py-2 rounded-lg font-label text-[length:var(--text-label-sm)] text-on-primary disabled:opacity-50"
            >
              {aiLoading ? <Icon name="hourglass_empty" size={14} /> : <Icon name="auto_awesome" size={14} />}
              {aiLoading ? "Generating…" : "Generate Metric"}
            </button>
            {aiResponse && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">Generated Expression</span>
                  <button
                    type="button"
                    onClick={() => updateMetric(metric.id, { expression: aiResponse })}
                    className="font-label text-[length:var(--text-label-sm)] text-primary hover:underline"
                  >
                    Apply
                  </button>
                </div>
                <pre className="overflow-auto border border-outline-variant bg-surface-container-low p-3 rounded-lg font-mono text-[length:var(--text-body-sm)] text-on-surface">
                  {aiResponse}
                </pre>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
