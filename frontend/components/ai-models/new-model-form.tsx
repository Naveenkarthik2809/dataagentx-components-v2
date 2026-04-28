"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { useAiModelsStore } from "@/stores/ai-models-store";
import { mockId } from "@/lib/mock/generators/helpers";
import { toast } from "sonner";
import type { AiModel } from "@/lib/mock/generators/ai-models";

interface NewModelFormProps {
  onSuccess?: () => void;
  onCancel?: () => void;
  initialData?: AiModel;
}

const typeOptions = ["llm", "embedding", "vision", "audio", "multimodal"] as const;
const statusOptions = ["available", "deployed", "deprecated"] as const;
const providerOptions = ["OpenAI", "Anthropic", "Google", "Meta", "Mistral", "Cohere", "DeepSeek", "Alibaba", "Voyage AI"] as const;

export function NewModelForm({ onSuccess, onCancel, initialData }: NewModelFormProps) {
  const isEdit = !!initialData;
  const [name, setName] = useState(initialData?.name ?? "");
  const [provider, setProvider] = useState<string>(initialData?.provider ?? providerOptions[0]);
  const [type, setType] = useState<(typeof typeOptions)[number]>((initialData?.type as (typeof typeOptions)[number]) ?? "llm");
  const [version, setVersion] = useState(initialData?.version ?? "2026.1");
  const [status, setStatus] = useState<(typeof statusOptions)[number]>((initialData?.status as (typeof statusOptions)[number]) ?? "available");
  const [contextWindow, setContextWindow] = useState(initialData?.contextWindow ?? 128000);
  const [costPer1kTokens, setCostPer1kTokens] = useState(initialData?.costPer1kTokens ?? 0.01);
  const [latencyMs, setLatencyMs] = useState(initialData?.latencyMs ?? 200);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = "Model name is required";
    if (!version.trim()) errs.version = "Version is required";
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    if (isEdit && initialData) {
      useAiModelsStore.setState((s) => ({
        data: s.data.map((m) => m.id === initialData.id ? { ...m, name: name.trim(), provider, version: version.trim(), type, status, contextWindow, costPer1kTokens, latencyMs } : m),
      }));
      toast.success(`Model "${name.trim()}" updated successfully!`);
    } else {
      const newModel = { id: mockId("aim"), name: name.trim(), provider, version: version.trim(), type, status, contextWindow, costPer1kTokens, latencyMs, createdAt: new Date().toISOString() };
      useAiModelsStore.setState((s) => ({ data: [newModel, ...s.data] }));
      toast.success(`Model "${name.trim()}" registered successfully!`);
    }
    onSuccess?.();
  };

  const inputClass =
    "w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none";
  const labelClass =
    "block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1";

  return (
    <form onSubmit={handleSubmit} className="max-w-4xl space-y-6">
      <div className="bg-surface-container-lowest shadow-brutalist p-6 space-y-4">
        <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface">
          Model Details
        </h2>
        <div>
          <label className={labelClass}>Model Name</label>
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. GPT-5" className={inputClass} />
          {errors.name && <p className="text-error font-label text-[length:var(--text-label-sm)] mt-1">{errors.name}</p>}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Provider</label>
            <select value={provider} onChange={(e) => setProvider(e.target.value)} className={inputClass}>
              {providerOptions.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div>
            <label className={labelClass}>Type</label>
            <select value={type} onChange={(e) => setType(e.target.value as typeof type)} className={inputClass}>
              {typeOptions.map((t) => <option key={t} value={t}>{t.toUpperCase()}</option>)}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Version</label>
            <input type="text" value={version} onChange={(e) => setVersion(e.target.value)} className={inputClass} />
            {errors.version && <p className="text-error font-label text-[length:var(--text-label-sm)] mt-1">{errors.version}</p>}
          </div>
          <div>
            <label className={labelClass}>Status</label>
            <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={inputClass}>
              {statusOptions.map((s) => <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}
            </select>
          </div>
        </div>
      </div>

      <div className="bg-surface-container-lowest shadow-brutalist p-6 space-y-4">
        <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface">
          Performance
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className={labelClass}>Context Window</label>
            <input type="number" value={contextWindow} onChange={(e) => setContextWindow(parseInt(e.target.value) || 0)} min={0} className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>Cost per 1k Tokens ($)</label>
            <input type="number" value={costPer1kTokens} onChange={(e) => setCostPer1kTokens(parseFloat(e.target.value) || 0)} min={0} step={0.001} className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>Latency (ms)</label>
            <input type="number" value={latencyMs} onChange={(e) => setLatencyMs(parseInt(e.target.value) || 0)} min={0} className={inputClass} />
          </div>
        </div>
      </div>

      <div className="flex justify-end gap-3">
        <button type="button" onClick={onCancel} className="px-6 py-2.5 font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-on-surface border border-outline hover:bg-surface-container-high transition-colors">
          Cancel
        </button>
        <button type="submit" className="bg-primary text-on-primary px-6 py-2.5 font-label text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform">
          {isEdit ? "Save Model" : "Register Model"}
        </button>
      </div>
    </form>
  );
}
