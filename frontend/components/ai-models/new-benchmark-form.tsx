"use client";

import { useState } from "react";
import { toast } from "sonner";
import { mockId } from "@/lib/mock/generators/helpers";
import { aiModels } from "@/lib/mock/generators";
import type { BenchmarkResult } from "@/components/ai-models/benchmark-card";

interface NewBenchmarkFormProps {
  onSuccess?: (benchmark: BenchmarkResult) => void;
  onCancel?: () => void;
  initialData?: BenchmarkResult;
}

const llmModels = aiModels.filter((m) => m.type === "llm");

export function NewBenchmarkForm({ onSuccess, onCancel, initialData }: NewBenchmarkFormProps) {
  const isEdit = !!initialData;
  const [modelName, setModelName] = useState(initialData?.modelName ?? llmModels[0]?.name ?? "");
  const [accuracy, setAccuracy] = useState(initialData?.accuracy ?? 90);
  const [f1Score, setF1Score] = useState(initialData?.f1Score ?? 0.88);
  const [latencyMs, setLatencyMs] = useState(initialData?.latencyMs ?? 200);
  const [throughput, setThroughput] = useState(initialData?.throughput ?? 150);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const selectedModel = llmModels.find((m) => m.name === modelName);

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!modelName) errs.modelName = "Select a model";
    if (accuracy < 0 || accuracy > 100) errs.accuracy = "Must be 0-100";
    if (f1Score < 0 || f1Score > 1) errs.f1Score = "Must be 0-1";
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    const benchmark: BenchmarkResult = {
      id: initialData?.id ?? mockId("bench"),
      modelName,
      provider: selectedModel?.provider ?? "Unknown",
      accuracy,
      f1Score: +f1Score.toFixed(2),
      latencyMs,
      throughput,
    };

    toast.success(isEdit ? `Benchmark for "${modelName}" updated!` : `Benchmark for "${modelName}" created successfully!`);
    onSuccess?.(benchmark);
  };

  const inputClass =
    "w-full rounded-lg border border-outline-variant bg-surface px-4 py-3 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none";
  const labelClass =
    "block text-sm font-medium text-on-surface mb-1.5";

  return (
    <form onSubmit={handleSubmit} className="max-w-4xl space-y-6">
      <div className="bg-surface-container-lowest rounded-lg shadow-card p-6 space-y-4">
        <h2 className="font-headline text-[length:var(--text-headline-md)] font-semibold text-on-surface">
          Benchmark Configuration
        </h2>
        <div>
          <label className={labelClass}>Model</label>
          <select value={modelName} onChange={(e) => setModelName(e.target.value)} className={inputClass}>
            {llmModels.map((m) => <option key={m.id} value={m.name}>{m.name} ({m.provider})</option>)}
          </select>
          {errors.modelName && <p className="text-error font-label text-[length:var(--text-label-sm)] mt-1">{errors.modelName}</p>}
        </div>
      </div>

      <div className="bg-surface-container-lowest rounded-lg shadow-card p-6 space-y-4">
        <h2 className="font-headline text-[length:var(--text-headline-md)] font-semibold text-on-surface">
          Metrics
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Accuracy (%)</label>
            <input type="number" value={accuracy} onChange={(e) => setAccuracy(parseFloat(e.target.value) || 0)} min={0} max={100} step={0.1} className={inputClass} />
            {errors.accuracy && <p className="text-error font-label text-[length:var(--text-label-sm)] mt-1">{errors.accuracy}</p>}
          </div>
          <div>
            <label className={labelClass}>F1 Score (0-1)</label>
            <input type="number" value={f1Score} onChange={(e) => setF1Score(parseFloat(e.target.value) || 0)} min={0} max={1} step={0.01} className={inputClass} />
            {errors.f1Score && <p className="text-error font-label text-[length:var(--text-label-sm)] mt-1">{errors.f1Score}</p>}
          </div>
          <div>
            <label className={labelClass}>Latency (ms)</label>
            <input type="number" value={latencyMs} onChange={(e) => setLatencyMs(parseInt(e.target.value) || 0)} min={0} className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>Throughput (req/s)</label>
            <input type="number" value={throughput} onChange={(e) => setThroughput(parseInt(e.target.value) || 0)} min={0} className={inputClass} />
          </div>
        </div>
      </div>

      <div className="flex justify-end gap-3">
        <button type="button" onClick={onCancel} className="px-6 py-2.5 font-label text-[length:var(--text-label-md)] text-primary font-medium transition-colors hover:bg-surface-container-low rounded-lg">
          Cancel
        </button>
        <button type="submit" className="bg-primary text-on-primary px-6 py-2.5 font-label text-[length:var(--text-label-md)] font-medium rounded-full shadow-card hover:shadow-lg transition-all">
          {isEdit ? "Save Benchmark" : "Run Benchmark"}
        </button>
      </div>
    </form>
  );
}
