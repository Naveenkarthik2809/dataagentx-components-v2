"use client";

import { useState } from "react";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { Icon } from "@/components/ui/icon";
import { chartData } from "@/lib/mock/generators";
import { reports } from "@/lib/mock/generators";

const chartTypes = ["bar", "line", "pie", "table"] as const;
type ChartType = (typeof chartTypes)[number];

const chartIcons: Record<ChartType, string> = {
  bar: "bar_chart",
  line: "show_chart",
  pie: "pie_chart",
  table: "table_chart",
};

const dataSources = [...new Set(reports.map((r) => r.dataset))];

export default function ReportBuilderPage() {
  const [chartType, setChartType] = useState<ChartType>("bar");
  const [dataSource, setDataSource] = useState(dataSources[0]);

  const previewData = chartData.filter((d) =>
    d.category.toLowerCase().includes(dataSource.toLowerCase().slice(0, 3)),
  );

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">
        Report Builder
      </h1>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Config panel */}
        <div className="lg:col-span-1 space-y-6">
          {/* Chart type */}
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

          {/* Data source */}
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
                  {previewData.slice(0, 12).map((d, i) => (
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
            <ChartPreview type={chartType} data={previewData} />
          )}
        </div>
      </div>
    </div>
  );
}

function ChartPreview({ type, data }: { type: ChartType; data: typeof chartData }) {
  const maxVal = Math.max(...data.map((d) => d.value));
  const width = 600;
  const height = 300;
  const padding = 40;

  if (type === "pie") {
    const total = data.reduce((s, d) => s + d.value, 0);
    let cumAngle = 0;
    const colors = ["var(--color-primary)", "var(--color-secondary)", "var(--color-tertiary)", "var(--color-error)"];
    const categories = [...new Set(data.map((d) => d.category))];
    const grouped = categories.map((cat) => ({
      cat,
      value: data.filter((d) => d.category === cat).reduce((s, d) => s + d.value, 0),
    }));

    return (
      <div className="flex flex-col items-center gap-4">
        <svg width={240} height={240} viewBox="0 0 240 240">
          {grouped.map((g, i) => {
            const angle = (g.value / total) * 360;
            const startAngle = cumAngle;
            cumAngle += angle;
            const startRad = ((startAngle - 90) * Math.PI) / 180;
            const endRad = ((startAngle + angle - 90) * Math.PI) / 180;
            const largeArc = angle > 180 ? 1 : 0;
            const x1 = 120 + 100 * Math.cos(startRad);
            const y1 = 120 + 100 * Math.sin(startRad);
            const x2 = 120 + 100 * Math.cos(endRad);
            const y2 = 120 + 100 * Math.sin(endRad);
            return (
              <path
                key={g.cat}
                d={`M120,120 L${x1},${y1} A100,100 0 ${largeArc},1 ${x2},${y2} Z`}
                fill={colors[i % colors.length]}
                opacity={0.8}
              />
            );
          })}
        </svg>
        <div className="flex gap-4">
          {grouped.map((g, i) => (
            <span key={g.cat} className="flex items-center gap-1 font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
              <span className="w-3 h-3 inline-block" style={{ backgroundColor: colors[i % colors.length] }} />
              {g.cat}
            </span>
          ))}
        </div>
      </div>
    );
  }

  // Bar or line chart
  const labels = [...new Set(data.map((d) => d.label))];
  const step = (width - padding * 2) / (labels.length - 1 || 1);

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
      {/* Axes */}
      <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} stroke="var(--color-outline-variant)" strokeWidth={1} />
      <line x1={padding} y1={padding} x2={padding} y2={height - padding} stroke="var(--color-outline-variant)" strokeWidth={1} />

      {type === "bar"
        ? labels.map((label, i) => {
            const val = data.find((d) => d.label === label)?.value ?? 0;
            const barH = ((val / maxVal) * (height - padding * 2));
            return (
              <rect
                key={label}
                x={padding + i * step - 8}
                y={height - padding - barH}
                width={16}
                height={barH}
                fill="var(--color-primary)"
                opacity={0.8}
              />
            );
          })
        : (() => {
            const points = labels.map((label, i) => {
              const val = data.find((d) => d.label === label)?.value ?? 0;
              const x = padding + i * step;
              const y = height - padding - (val / maxVal) * (height - padding * 2);
              return `${x},${y}`;
            });
            return <polyline points={points.join(" ")} fill="none" stroke="var(--color-primary)" strokeWidth={2} />;
          })()}

      {/* X labels */}
      {labels.map((label, i) => (
        <text
          key={label}
          x={padding + i * step}
          y={height - padding + 16}
          textAnchor="middle"
          className="fill-on-surface-variant"
          fontSize={10}
          fontFamily="var(--font-label)"
        >
          {label}
        </text>
      ))}
    </svg>
  );
}
