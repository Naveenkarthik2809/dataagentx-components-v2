"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Icon } from "@/components/ui/icon";
import { agentSchema, type AgentInput } from "@/lib/schemas/agent";
import { aiModels } from "@/lib/mock/generators";
import { useAgentsStore } from "@/stores/agents-store";
import { usePromptsStore } from "@/stores/prompts-store";
import { useToolsStore } from "@/stores/tools-store";
import { toast } from "sonner";
import type { Agent } from "@/lib/mock/generators/agents";

interface AgentBuilderFormProps {
  onSuccess?: () => void;
  initialData?: Agent;
}

export function AgentBuilderForm({ onSuccess, initialData }: AgentBuilderFormProps) {
  const isEdit = !!initialData;
  const llmModels = aiModels.filter((m) => m.type === "llm");

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<AgentInput>({
    resolver: zodResolver(agentSchema),
    defaultValues: initialData
      ? {
          name: initialData.name,
          modelId: initialData.modelId ?? initialData.modelName ?? "",
          temperature: initialData.temperature ?? 0.7,
          maxTokens: initialData.maxTokens ?? 4096,
          topP: initialData.topP ?? 0.9,
        }
      : { name: "", modelId: "", temperature: 0.7, maxTokens: 4096, topP: 0.9 },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ext = initialData as unknown as Record<string, any> | undefined;
  const [selectedPrompts, setSelectedPrompts] = useState<string[]>(
    () => (Array.isArray(ext?.prompt_ids) ? (ext.prompt_ids as string[]) : [])
  );
  const [selectedTools, setSelectedTools] = useState<string[]>(
    () => (Array.isArray(ext?.tool_ids) ? (ext.tool_ids as string[]) : [])
  );

  const promptsData = usePromptsStore((s) => s.data);
  const toolsData = useToolsStore((s) => s.data);
  const fetchPrompts = usePromptsStore((s) => s.fetch);
  const fetchTools = useToolsStore((s) => s.fetch);

  useEffect(() => {
    fetchPrompts();
    fetchTools();
  }, [fetchPrompts, fetchTools]);

  const temperature = watch("temperature");
  const maxTokens = watch("maxTokens");
  const topP = watch("topP");

  const onSubmit = async (data: AgentInput) => {
    // modelId holds the model name (e.g. "GPT-4o") — find full model for provider
    const selectedModel = llmModels.find((m) => m.name === data.modelId);
    const payload = {
      name: data.name,
      model_name: data.modelId,
      model_provider: selectedModel?.provider ?? "Unknown",
      config: { temperature: data.temperature, max_tokens: data.maxTokens, top_p: data.topP },
      tool_ids: selectedTools,
      prompt_ids: selectedPrompts,
    };
    if (isEdit && initialData) {
      await useAgentsStore.getState().update(initialData.id, payload as Partial<Agent>);
      toast.success(`Agent "${data.name}" updated successfully!`);
    } else {
      await useAgentsStore.getState().create({
        ...payload,
        description: `AI agent for ${data.name.toLowerCase()} tasks`,
        status: "active",
      } as Partial<Agent>);
      toast.success(`Agent "${data.name}" created successfully!`);
    }
    onSuccess?.();
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="max-w-4xl space-y-6">
      <div className="bg-surface-container-lowest shadow-brutalist p-6 space-y-4">
        <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface">
          Configuration
        </h2>
        <div>
          <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">Agent Name</label>
          <input {...register("name")} className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none" placeholder="e.g. Data Quality Checker" />
          {errors.name && <p className="text-error font-label text-[length:var(--text-label-sm)] mt-1">{errors.name.message}</p>}
        </div>
        <div>
          <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">Model</label>
          <select {...register("modelId")} className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none">
            <option value="">Select a model...</option>
            {llmModels.map((m) => (<option key={m.id} value={m.name}>{m.name} ({m.provider})</option>))}
          </select>
          {errors.modelId && <p className="text-error font-label text-[length:var(--text-label-sm)] mt-1">{errors.modelId.message}</p>}
        </div>
      </div>

      <div className="bg-surface-container-lowest shadow-brutalist p-6 space-y-5">
        <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface">Parameters</h2>
        <div>
          <div className="flex justify-between mb-1">
            <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Temperature</label>
            <span className="font-mono text-[length:var(--text-label-md)] text-on-surface">{temperature}</span>
          </div>
          <input type="range" min={0} max={2} step={0.1} value={temperature} onChange={(e) => setValue("temperature", parseFloat(e.target.value))} className="w-full accent-[var(--color-primary)]" />
        </div>
        <div>
          <div className="flex justify-between mb-1">
            <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Max Tokens</label>
            <span className="font-mono text-[length:var(--text-label-md)] text-on-surface">{(maxTokens ?? 0).toLocaleString()}</span>
          </div>
          <input type="range" min={1} max={128000} step={1024} value={maxTokens} onChange={(e) => setValue("maxTokens", parseInt(e.target.value))} className="w-full accent-[var(--color-primary)]" />
        </div>
        <div>
          <div className="flex justify-between mb-1">
            <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Top P</label>
            <span className="font-mono text-[length:var(--text-label-md)] text-on-surface">{topP}</span>
          </div>
          <input type="range" min={0} max={1} step={0.05} value={topP} onChange={(e) => setValue("topP", parseFloat(e.target.value))} className="w-full accent-[var(--color-primary)]" />
        </div>
      </div>

      <div className="bg-surface-container-lowest shadow-brutalist p-6 space-y-3">
        <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface">Prompts</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[200px] overflow-y-auto">
          {promptsData.slice(0, 10).map((p) => (
            <label key={p.id} className="flex items-center gap-2 p-2 bg-surface-container-low hover:bg-surface-container-high transition-colors cursor-pointer">
              <input type="checkbox" checked={selectedPrompts.includes(p.id)} onChange={(e) => { setSelectedPrompts((prev) => e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id)); }} />
              <span className="font-body text-[length:var(--text-body-sm)] text-on-surface">{p.name}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="bg-surface-container-lowest shadow-brutalist p-6 space-y-3">
        <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface">Tools</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[200px] overflow-y-auto">
          {toolsData.slice(0, 10).map((t) => (
            <label key={t.id} className="flex items-center gap-2 p-2 bg-surface-container-low hover:bg-surface-container-high transition-colors cursor-pointer">
              <input type="checkbox" checked={selectedTools.includes(t.id)} onChange={(e) => { setSelectedTools((prev) => e.target.checked ? [...prev, t.id] : prev.filter((id) => id !== t.id)); }} />
              <div className="flex flex-col">
                <span className="font-body text-[length:var(--text-body-sm)] text-on-surface">{t.name}</span>
                <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">{t.type}</span>
              </div>
            </label>
          ))}
        </div>
      </div>

      <div className="flex justify-end">
        <button type="submit" className="bg-primary text-on-primary px-6 py-2.5 font-label text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform">
          {isEdit ? "Save Agent" : "Create Agent"}
        </button>
      </div>
    </form>
  );
}
