"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { useToolsStore } from "@/stores/tools-store";
import { mockId } from "@/lib/mock/generators/helpers";
import { toast } from "sonner";
import type { AgentTool } from "@/lib/mock/generators/agents";

interface NewToolFormProps {
  onSuccess?: () => void;
  onCancel?: () => void;
  initialData?: AgentTool;
}

const toolTypes = ["mcp", "function", "api", "webhook"] as const;
const authOptions = ["none", "api_key", "bearer_token", "oauth2"] as const;

const typeLabels: Record<string, string> = {
  mcp: "MCP",
  function: "FUNCTION",
  api: "API",
  webhook: "WEBHOOK",
};

const typeBadgeColors: Record<string, string> = {
  mcp: "bg-primary text-on-primary",
  function: "bg-tertiary text-on-primary",
  api: "bg-secondary text-on-primary",
  webhook: "bg-surface-container-high text-on-surface-variant",
};

const authLabels: Record<string, string> = {
  none: "None",
  api_key: "API Key",
  bearer_token: "Bearer Token",
  oauth2: "OAuth2",
};

export function NewToolForm({ onSuccess, onCancel, initialData }: NewToolFormProps) {
  const isEdit = !!initialData;
  const [name, setName] = useState(initialData?.name ?? "");
  const [type, setType] = useState<(typeof toolTypes)[number]>((initialData?.type as (typeof toolTypes)[number]) ?? "mcp");
  const [description, setDescription] = useState(initialData?.description ?? "");
  const [endpoint, setEndpoint] = useState(initialData?.endpoint ?? "");
  const [auth, setAuth] = useState<(typeof authOptions)[number]>((initialData?.auth as (typeof authOptions)[number]) ?? "none");
  const [timeoutMs, setTimeoutMs] = useState(initialData?.timeoutMs ?? 5000);
  const [tagInput, setTagInput] = useState("");
  const [tags, setTags] = useState<string[]>(initialData?.tags ?? []);

  const [errors, setErrors] = useState<Record<string, string>>({});

  const toolsStore = useToolsStore();

  const handleTagKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if ((e.key === "Enter" || e.key === ",") && tagInput.trim()) {
      e.preventDefault();
      const newTag = tagInput.trim().replace(/,+$/, "");
      if (newTag && !tags.includes(newTag)) {
        setTags((prev) => [...prev, newTag]);
      }
      setTagInput("");
    }
  };

  const removeTag = (tag: string) => {
    setTags((prev) => prev.filter((t) => t !== tag));
  };

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = "Tool name is required";
    if (!description.trim()) errs.description = "Description is required";
    if (!endpoint.trim()) errs.endpoint = "Endpoint URL is required";
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    if (isEdit && initialData) {
      useToolsStore.setState((s) => ({
        data: s.data.map((t) => t.id === initialData.id ? { ...t, name: name.trim(), type, description: description.trim(), endpoint: endpoint.trim(), auth, timeoutMs, tags: tags.length > 0 ? tags : undefined } : t),
      }));
      toast.success(`Tool "${name.trim()}" updated successfully!`);
    } else {
      const newTool = {
        id: mockId("tool"),
        name: name.trim(),
        type,
        description: description.trim(),
        endpoint: endpoint.trim(),
        agentId: "",
        createdAt: new Date().toISOString(),
        auth,
        timeoutMs,
        tags: tags.length > 0 ? tags : undefined,
      };
      useToolsStore.setState({ data: [newTool, ...toolsStore.data] });
      toast.success(`Tool "${name.trim()}" created successfully!`);
    }
    onSuccess?.();
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-4xl space-y-6">
      {/* Basic info */}
      <div className="bg-surface-container-lowest shadow-brutalist p-6 space-y-4">
        <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface">
          Tool Configuration
        </h2>

        {/* Tool Name */}
        <div>
          <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">
            Tool Name
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. query_database"
            className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
          />
          {errors.name && <p className="text-error font-label text-[length:var(--text-label-sm)] mt-1">{errors.name}</p>}
        </div>

        {/* Type */}
        <div>
          <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">
            Type
          </label>
          <div className="flex items-center gap-3">
            <select
              value={type}
              onChange={(e) => setType(e.target.value as (typeof toolTypes)[number])}
              className="flex-1 bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
            >
              {toolTypes.map((t) => (
                <option key={t} value={t}>{typeLabels[t]}</option>
              ))}
            </select>
            <span className={`px-2 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest ${typeBadgeColors[type]}`}>
              {typeLabels[type]}
            </span>
          </div>
        </div>

        {/* Description */}
        <div>
          <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">
            Description
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            placeholder="Describe what this tool does..."
            className="w-full bg-surface-container-low border border-outline-variant p-3 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none resize-y"
          />
          {errors.description && <p className="text-error font-label text-[length:var(--text-label-sm)] mt-1">{errors.description}</p>}
        </div>

        {/* Endpoint URL */}
        <div>
          <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">
            Endpoint URL
          </label>
          <input
            type="text"
            value={endpoint}
            onChange={(e) => setEndpoint(e.target.value)}
            placeholder="https://tools.example.com/v1/my-tool"
            className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-mono text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
          />
          {errors.endpoint && <p className="text-error font-label text-[length:var(--text-label-sm)] mt-1">{errors.endpoint}</p>}
        </div>
      </div>

      {/* Advanced settings */}
      <div className="bg-surface-container-lowest shadow-brutalist p-6 space-y-4">
        <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface">
          Advanced
        </h2>

        {/* Authentication */}
        <div>
          <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">
            Authentication
          </label>
          <select
            value={auth}
            onChange={(e) => setAuth(e.target.value as (typeof authOptions)[number])}
            className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
          >
            {authOptions.map((a) => (
              <option key={a} value={a}>{authLabels[a]}</option>
            ))}
          </select>
        </div>

        {/* Timeout */}
        <div>
          <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">
            Timeout (ms)
          </label>
          <input
            type="number"
            value={timeoutMs}
            onChange={(e) => setTimeoutMs(parseInt(e.target.value) || 0)}
            min={0}
            className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-mono text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
          />
        </div>

        {/* Tags */}
        <div>
          <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">
            Tags
          </label>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {tags.map((tag) => (
              <span key={tag} className="flex items-center gap-1 px-2 py-0.5 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)]">
                {tag}
                <button type="button" onClick={() => removeTag(tag)} className="hover:opacity-70" aria-label={`Remove tag ${tag}`}>
                  <Icon name="close" size={14} />
                </button>
              </span>
            ))}
          </div>
          <input
            type="text"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={handleTagKeyDown}
            placeholder="Type a tag and press Enter or comma..."
            className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
          />
        </div>
      </div>

      {/* Actions */}
      <div className="flex justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="px-6 py-2.5 font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-on-surface border border-outline hover:bg-surface-container-high transition-colors"
        >
          Cancel
        </button>
        <button
          type="submit"
          className="bg-primary text-on-primary px-6 py-2.5 font-label text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
        >
          {isEdit ? "Save Tool" : "Create Tool"}
        </button>
      </div>
    </form>
  );
}
