"use client";

import { Icon } from "@/components/ui/icon";

export interface BenchmarkResult {
  id: string;
  modelName: string;
  provider: string;
  accuracy: number;
  f1Score: number;
  latencyMs: number;
  throughput: number;
}

interface BenchmarkCardProps {
  benchmark: BenchmarkResult;
  onOpen: () => void;
  onDelete: () => void;
}

export function BenchmarkCard({ benchmark, onOpen, onDelete }: BenchmarkCardProps) {
  return (
    <article className="bg-surface-container-lowest border border-transparent rounded-lg shadow-card hover:shadow-lg transition-all p-4 flex flex-col">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-9 h-9 bg-surface-container-low flex items-center justify-center shrink-0 rounded-lg border border-transparent">
          <Icon name="analytics" size={20} className="text-primary" filled />
        </div>
        <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface tracking-tight truncate flex-1 min-w-0">
          {benchmark.modelName}
        </h3>
        <button type="button" onClick={onOpen} className="text-on-surface-variant hover:text-primary p-0.5 shrink-0 transition-colors" aria-label="View">
          <Icon name="open_in_new" size={14} />
        </button>
      </div>

      <span className="text-xs font-medium rounded-full px-3 py-1 bg-surface-container-high text-on-surface-variant self-start mb-4">
        {benchmark.provider}
      </span>

      <div className="grid grid-cols-2 gap-2 mb-3 flex-1">
        <div>
          <span className="text-xs font-medium text-on-surface-variant block">Accuracy</span>
          <span className="font-mono text-xs text-on-surface">{benchmark.accuracy}%</span>
        </div>
        <div>
          <span className="text-xs font-medium text-on-surface-variant block">F1 Score</span>
          <span className="font-mono text-xs text-on-surface">{benchmark.f1Score}</span>
        </div>
        <div>
          <span className="text-xs font-medium text-on-surface-variant block">Latency</span>
          <span className="font-mono text-xs text-on-surface">{benchmark.latencyMs}ms</span>
        </div>
        <div>
          <span className="text-xs font-medium text-on-surface-variant block">Throughput</span>
          <span className="font-mono text-xs text-on-surface">{benchmark.throughput}/s</span>
        </div>
      </div>


    </article>
  );
}
