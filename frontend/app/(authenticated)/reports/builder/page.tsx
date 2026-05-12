"use client";

import { useState, useEffect, useMemo } from "react";
import { Icon } from "@/components/ui/icon";
import { useReportsStore } from "@/stores/reports-store";

const chartTypes = ["bar", "line", "pie", "table"] as const;
type ChartType = (typeof chartTypes)[number];

const chartIcons: Record<ChartType, string> = {
  bar: "bar_chart",
  line: "show_chart",
  pie: "pie_chart",
  table: "table_chart",
};

export default function ReportBuilderPage() {
  const reports = useReportsStore((s) => s.data);
  const fetchReports = useReportsStore((s) => s.fetch);

  useEffect(() => {
    fetchReports();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const dataSources = useMemo(() => [...new Set(reports.map((r) => r.dataset))], [reports]);

  const [chartType, setChartType] = useState<ChartType>("bar");
  const [dataSource, setDataSource] = useState("");

  useEffect(() => {
    if (dataSources.length > 0 && !dataSource) {
      setDataSource(dataSources[0]);
    }
  }, [dataSources, dataSource]);

  const chartData = useMemo(() => {
    return reports
      .filter((r) => r.dataset.toLowerCase().includes((dataSource || "").toLowerCase().slice(0, 3)))
      .map((r, i) => ({ label: r.name.slice(0, 8), value: (i + 1) * 120, category: r.dataset }));
  }, [reports, dataSource]);

  return (
    <div className="p-[var(--content-padding)]">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Config panel */}
        <div className="lg:col-span-1 space-y-6">
          <div className="bg-surface-container-lowest shadow-brutalist p-5">
            <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
              Chart Type
            </h2>
            <div className="grid grid-cols-2 gap-2">
              {chartTypes.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setChartType(t)}
                  className={`flex flex-col items-center gap-2 p-3 border-2 transition-colors ${
                    chartType === t
                      ? "border-primary bg-surface-container-low"
                      : "border-outline-variant bg-surface-container-lowest hover:border-outline"
                  }`}
                >
                  <Icon name={chartIcons[t]} size={24} className={chartType === t ? "text-primary" : "text-on-surface-variant"} />
                  <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface">
                    {t}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="bg-surface-container-lowest shadow-brutalist p-5">
            <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
              Data Source
            </h2>
            <select
              value={dataSource}
              onChange={(e) => setDataSource(e.target.value)}
              className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
            >
              {dataSources.map((ds) => (
                <option key={ds} value={ds}>{ds}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Live preview */}
        <div className="lg:col-span-2 bg-surface-container-lowest shadow-brutalist p-5">
          <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
            Preview
          </h2>

          {chartType === "table" ? (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant">
                    <th className="px-3 py-2 text-left font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Label</th>
                    <th className="px-3 py-2 text-left font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Value</th>
                    <th className="px-3 py-2 text-left font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Category</th>
                  </tr>
                </thead>
                <tbody>
                  {chartData.slice(0, 12).map((d, i) => (
                    <tr key={i} className="border-b border-outline-variant/50 bg-surface-container-lowest hover:bg-surface-container-low">
                      <td className="px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface">{d.label}</td>
                      <td className="px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface">{d.value.toLocaleString()}</td>
                      <td className="px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface">{d.category}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="flex items-center justify-center h-64 text-on-surface-variant">
              <div className="text-center">
                <Icon name={chartIcons[chartType]} size={48} className="mx-auto mb-2 opacity-40" />
                <p className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest">
                  {chartData.length} data points loaded
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
