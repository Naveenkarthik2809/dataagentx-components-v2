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
    <article className="bg-surface-container-lowest border border-outline-variant/30 p-8 flex flex-col shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform relative overflow-hidden group">
      <div className="absolute top-0 right-0 w-24 h-24 bg-surface-container-low -mr-4 -mt-4 rotate-12 transition-transform group-hover:rotate-45" />

      <div className="w-14 h-14 bg-surface-container-low flex items-center justify-center mb-6 border border-outline-variant/15 relative z-10">
        <Icon name="analytics" size={28} className="text-primary" filled />
      </div>

      <h3 className="font-headline text-[length:var(--text-headline-md)] text-on-surface tracking-tight break-words mb-3 relative z-10">
        {benchmark.modelName}
      </h3>

      <span className="px-2 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant self-start mb-4 relative z-10">
        {benchmark.provider}
      </span>

      <div className="grid grid-cols-2 gap-2 mb-8 flex-1 relative z-10">
        <div>
          <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant block">Accuracy</span>
          <span className="font-mono text-[length:var(--text-body-md)] text-on-surface">{benchmark.accuracy}%</span>
        </div>
        <div>
          <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant block">F1 Score</span>
          <span className="font-mono text-[length:var(--text-body-md)] text-on-surface">{benchmark.f1Score}</span>
        </div>
        <div>
          <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant block">Latency</span>
          <span className="font-mono text-[length:var(--text-body-md)] text-on-surface">{benchmark.latencyMs}ms</span>
        </div>
        <div>
          <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant block">Throughput</span>
          <span className="font-mono text-[length:var(--text-body-md)] text-on-surface">{benchmark.throughput}/s</span>
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-outline-variant/15 pt-6 mt-auto relative z-10">
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
          Benchmark
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onDelete(); }}
            className="text-on-surface-variant hover:text-error p-1 transition-colors"
            aria-label="Delete benchmark"
          >
            <Icon name="delete_outline" size={18} />
          </button>
          <button
            type="button"
            onClick={onOpen}
            className="border border-outline-variant text-on-surface font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest px-4 py-2 hover:bg-primary hover:text-on-primary hover:border-primary transition-colors"
          >
            Open
          </button>
        </div>
      </div>
    </article>
  );
}
