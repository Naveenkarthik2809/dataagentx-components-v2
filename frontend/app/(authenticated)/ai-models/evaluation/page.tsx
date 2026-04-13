"use client";

import { useState } from "react";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { MetricCard } from "@/components/ui/metric-card";
import { Icon } from "@/components/ui/icon";
import { aiModels } from "@/lib/mock/generators";

interface BenchmarkResult {
  modelName: string;
  provider: string;
  accuracy: number;
  f1Score: number;
  latencyMs: number;
  throughput: number;
}

const benchmarks: BenchmarkResult[] = aiModels
  .filter((m) => m.type === "llm")
  .slice(0, 8)
  .map((m, i) => ({
    modelName: m.name,
    provider: m.provider,
    accuracy: 82 + (i % 15),
    f1Score: +(0.78 + (i % 10) * 0.02).toFixed(2),
    latencyMs: m.latencyMs,
    throughput: 100 + i * 25,
  }));

const maxAccuracy = Math.max(...benchmarks.map((b) => b.accuracy));

export default function EvaluationPage() {
  const [selectedMetric, setSelectedMetric] = useState<"accuracy" | "f1Score" | "latencyMs" | "throughput">("accuracy");

  const avgAccuracy = Math.round(benchmarks.reduce((s, b) => s + b.accuracy, 0) / benchmarks.length);
  const avgF1 = (benchmarks.reduce((s, b) => s + b.f1Score, 0) / benchmarks.length).toFixed(2);
  const avgLatency = Math.round(benchmarks.reduce((s, b) => s + b.latencyMs, 0) / benchmarks.length);

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-8">
        Model Evaluation
      </h1>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <MetricCard label="Avg Accuracy" value={`${avgAccuracy}%`} trend="up" trendValue="+1.5%" />
        <MetricCard label="Avg F1 Score" value={avgF1} trend="up" trendValue="+0.03" />
        <MetricCard label="Avg Latency" value={`${avgLatency}ms`} trend="down" trendValue="-20ms" />
      </div>

      {/* Metric selector */}
      <div className="flex gap-2 mb-6">
        {(["accuracy", "f1Score", "latencyMs", "throughput"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setSelectedMetric(m)}
            className={`px-4 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
              selectedMetric === m
                ? "bg-primary text-on-primary shadow-brutalist"
                : "bg-surface-container-low text-on-surface-variant hover:text-on-surface"
            }`}
          >
            {m === "f1Score" ? "F1 Score" : m === "latencyMs" ? "Latency" : m}
          </button>
        ))}
      </div>

      {/* Comparison chart (horizontal bars) */}
      <div className="bg-surface-container-lowest shadow-brutalist p-6">
        <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
          Benchmark Comparison
        </h2>
        <div className="space-y-3">
          {benchmarks.map((b) => {
            const value = b[selectedMetric];
            const maxVal = Math.max(...benchmarks.map((x) => x[selectedMetric]));
            const pct = (value / maxVal) * 100;
            return (
              <div key={b.modelName} className="flex items-center gap-3">
                <span className="w-40 shrink-0 font-body text-[length:var(--text-body-sm)] text-on-surface truncate">{b.modelName}</span>
                <div className="flex-1 bg-surface-container-low h-6 relative">
                  <div
                    className="h-full bg-primary transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="w-16 text-right font-mono text-[length:var(--text-label-md)] text-on-surface">
                  {selectedMetric === "f1Score" ? value.toFixed(2) : selectedMetric === "latencyMs" ? `${value}ms` : value}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
