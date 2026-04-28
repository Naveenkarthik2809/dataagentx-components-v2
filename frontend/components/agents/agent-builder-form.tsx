"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Icon } from "@/components/ui/icon";
import { agentSchema, type AgentInput } from "@/lib/schemas/agent";
import { aiModels } from "@/lib/mock/generators";
import { useAgentsStore } from "@/stores/agents-store";
import { usePromptsStore } from "@/stores/prompts-store";
import { useToolsStore } from "@/stores/tools-store";
import { mockId } from "@/lib/mock/generators/helpers";
import { toast } from "sonner";

interface AgentBuilderFormProps {
  onSuccess?: () => void;
}

export function AgentBuilderForm({ onSuccess }: AgentBuilderFormProps) {
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<AgentInput>({
    resolver: zodResolver(agentSchema),
    defaultValues: { name: "", modelId: "", temperature: 0.7, maxTokens: 4096, topP: 0.9 },
  });

  const [selectedPrompts, setSelectedPrompts] = useState<string[]>([]);
  const [selectedTools, setSelectedTools] = useState<string[]>([]);

  const promptsData = usePromptsStore((s) => s.data);
  const toolsData = useToolsStore((s) => s.data);

  const temperature = watch("temperature");
  const maxTokens = watch("maxTokens");
  const topP = watch("topP");

  const onSubmit = (data: AgentInput) => {
    const selectedModel = llmModels.find((m) => m.id === data.modelId);
    const newAgent = {
      id: mockId("agt"),
      name: data.name,
      description: `AI agent for ${data.name.toLowerCase()} tasks`,
      modelId: data.modelId,
      modelName: selectedModel?.name ?? "Unknown",
      status: "active" as const,
      temperature: data.temperature,
      maxTokens: data.maxTokens,
      topP: data.topP,
      totalRuns: 0,
      successRate: 100,
      createdAt: new Date().toISOString(),
      owner: "user@dataagentx.io",
    };
    useAgentsStore.setState((s) => ({ data: [newAgent, ...s.data] }));
    toast.success(`Agent "${data.name}" created successfully!`);
    onSuccess?.();
  };

  const llmModels = aiModels.filter((m) => m.type === "llm");

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="max-w-4xl space-y-6">
      {/* Basic info */}
      <div className="bg-surface-container-lowest shadow-brutalist p-6 space-y-4">
        <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface">
          Configuration
        </h2>
        <div>
          <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">
            Agent Name
          </label>
          <input
            {...register("name")}
            className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
            placeholder="e.g. Data Quality Checker"
          />
          {errors.name && <p className="text-error font-label text-[length:var(--text-label-sm)] mt-1">{errors.name.message}</p>}
        </div>
        <div>
          <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">
            Model
          </label>
          <select
            {...register("modelId")}
            className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
          >
            <option value="">Select a model...</option>
            {llmModels.map((m) => (
              <option key={m.id} value={m.id}>{m.name} ({m.provider})</option>
            ))}
          </select>
          {errors.modelId && <p className="text-error font-label text-[length:var(--text-label-sm)] mt-1">{errors.modelId.message}</p>}
        </div>
      </div>

      {/* Sliders */}
      <div className="bg-surface-container-lowest shadow-brutalist p-6 space-y-5">
        <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface">
          Parameters
        </h2>
        <div>
          <div className="flex justify-between mb-1">
            <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Temperature</label>
            <span className="font-mono text-[length:var(--text-label-md)] text-on-surface">{temperature}</span>
          </div>
          <input
            type="range"
            min={0} max={2} step={0.1}
            value={temperature}
            onChange={(e) => setValue("temperature", parseFloat(e.target.value))}
            className="w-full accent-[var(--color-primary)]"
          />
          {errors.temperature && <p className="text-error font-label text-[length:var(--text-label-sm)] mt-1">{errors.temperature.message}</p>}
        </div>
        <div>
          <div className="flex justify-between mb-1">
            <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Max Tokens</label>
            <span className="font-mono text-[length:var(--text-label-md)] text-on-surface">{maxTokens.toLocaleString()}</span>
          </div>
          <input
            type="range"
            min={1} max={128000} step={1024}
            value={maxTokens}
            onChange={(e) => setValue("maxTokens", parseInt(e.target.value))}
            className="w-full accent-[var(--color-primary)]"
          />
          {errors.maxTokens && <p className="text-error font-label text-[length:var(--text-label-sm)] mt-1">{errors.maxTokens.message}</p>}
        </div>
        <div>
          <div className="flex justify-between mb-1">
            <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Top P</label>
            <span className="font-mono text-[length:var(--text-label-md)] text-on-surface">{topP}</span>
          </div>
          <input
            type="range"
            min={0} max={1} step={0.05}
            value={topP}
            onChange={(e) => setValue("topP", parseFloat(e.target.value))}
            className="w-full accent-[var(--color-primary)]"
          />
          {errors.topP && <p className="text-error font-label text-[length:var(--text-label-sm)] mt-1">{errors.topP.message}</p>}
        </div>
      </div>

      {/* Prompt assignment */}
      <div className="bg-surface-container-lowest shadow-brutalist p-6 space-y-3">
        <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface">
          Prompts
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[200px] overflow-y-auto">
          {promptsData.slice(0, 10).map((p) => (
            <label key={p.id} className="flex items-center gap-2 p-2 bg-surface-container-low hover:bg-surface-container-high transition-colors cursor-pointer">
              <input
                type="checkbox"
                checked={selectedPrompts.includes(p.id)}
                onChange={(e) => {
                  setSelectedPrompts((prev) =>
                    e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id),
                  );
                }}
              />
              <span className="font-body text-[length:var(--text-body-sm)] text-on-surface">{p.name}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Tool selection */}
      <div className="bg-surface-container-lowest shadow-brutalist p-6 space-y-3">
        <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface">
          Tools
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[200px] overflow-y-auto">
          {toolsData.slice(0, 10).map((t) => (
            <label key={t.id} className="flex items-center gap-2 p-2 bg-surface-container-low hover:bg-surface-container-high transition-colors cursor-pointer">
              <input
                type="checkbox"
                checked={selectedTools.includes(t.id)}
                onChange={(e) => {
                  setSelectedTools((prev) =>
                    e.target.checked ? [...prev, t.id] : prev.filter((id) => id !== t.id),
                  );
                }}
              />
              <div className="flex flex-col">
                <span className="font-body text-[length:var(--text-body-sm)] text-on-surface">{t.name}</span>
                <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">{t.type}</span>
              </div>
            </label>
          ))}
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          className="bg-primary text-on-primary px-6 py-2.5 font-label text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
        >
          Create Agent
        </button>
      </div>
    </form>
  );
}
