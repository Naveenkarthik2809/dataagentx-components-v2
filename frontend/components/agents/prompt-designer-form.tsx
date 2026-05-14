"use client";

import { useState, useMemo } from "react";
import { Icon } from "@/components/ui/icon";
import { usePromptsStore } from "@/stores/prompts-store";
import { toast } from "sonner";
import type { Prompt } from "@/lib/mock/generators/agents";

const defaultTemplate = `You are a {{role}} specializing in {{domain}}.

Analyze the following {{input_type}}:
---
{{input_data}}
---

Provide your analysis in {{output_format}} format.
Focus on: {{focus_areas}}`;

interface PromptDesignerFormProps {
  onSuccess?: () => void;
  initialData?: Prompt;
}

export function PromptDesignerForm({ onSuccess, initialData }: PromptDesignerFormProps) {
  const isEdit = !!initialData;
  const [name, setName] = useState(initialData?.name ?? "");
  // For edit mode: show the saved template (even if empty). Default template only for new prompts.
  const [template, setTemplate] = useState(
    isEdit ? (initialData?.template ?? "") : defaultTemplate
  );
  const [version, setVersion] = useState(initialData?.version ?? "1.0");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const savedDefaults = (initialData as unknown as Record<string, any>)?.variable_defaults ?? {};
  const [testVars, setTestVars] = useState<Record<string, string>>(savedDefaults);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [nameError, setNameError] = useState("");

  const variables = useMemo(() => {
    const matches = template.match(/\{\{(\w+)\}\}/g) ?? [];
    return [...new Set(matches.map((m) => m.replace(/\{\{|\}\}/g, "")))];
  }, [template]);

  const handleTest = () => {
    let result = template;
    for (const [key, value] of Object.entries(testVars)) {
      result = result.replaceAll(`{{${key}}}`, value || `[${key}]`);
    }
    setTestResult(result);
  };

  const promptsStore = usePromptsStore();

  const handleSave = async () => {
    if (!name.trim()) { setNameError("Prompt name is required"); return; }
    setNameError("");

    const payload = {
      name: name.trim(),
      template,
      variables,
      version,
      variable_defaults: testVars,
    };

    if (isEdit && initialData) {
      await promptsStore.update(initialData.id, payload);
      toast.success(`Prompt "${name.trim()}" updated successfully!`);
    } else {
      await promptsStore.create(payload as Partial<Prompt>);
      toast.success(`Prompt "${name.trim()}" created successfully!`);
    }
    onSuccess?.();
  };

  return (
    <div className="space-y-6">
      <div className="bg-surface-container-lowest shadow-brutalist p-6 space-y-4 max-w-4xl">
        <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface">Prompt Details</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">Prompt Name</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Data Quality Checker Prompt v1" className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none" />
            {nameError && <p className="text-error font-label text-[length:var(--text-label-sm)] mt-1">{nameError}</p>}
          </div>
          <div>
            <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">Version</label>
            <input type="text" value={version} onChange={(e) => setVersion(e.target.value)} className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="space-y-4">
          <div className="bg-surface-container-lowest shadow-brutalist p-6">
            <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-3">Template</h2>
            <textarea value={template} onChange={(e) => setTemplate(e.target.value)} rows={12} className="w-full bg-surface-container-low border border-outline-variant p-3 font-mono text-[length:var(--text-body-sm)] text-on-surface focus:border-primary focus:outline-none resize-y" />
          </div>
          <div className="bg-surface-container-lowest shadow-brutalist p-6">
            <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-3">Variables ({variables.length})</h2>
            <div className="flex flex-wrap gap-2">
              {variables.map((v) => (<span key={v} className="px-2 py-1 bg-primary text-on-primary font-mono text-[length:var(--text-label-sm)]">{`{{${v}}}`}</span>))}
              {variables.length === 0 && <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">No variables detected. Use {"{{variable_name}}"} syntax.</span>}
            </div>
          </div>
        </div>
        <div className="space-y-4">
          <div className="bg-surface-container-lowest shadow-brutalist p-6">
            <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-3">Test Variables</h2>
            <div className="space-y-3">
              {variables.map((v) => (<div key={v}><label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">{v}</label><input type="text" value={testVars[v] ?? ""} onChange={(e) => setTestVars((prev) => ({ ...prev, [v]: e.target.value }))} placeholder={`Enter ${v}...`} className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none" /></div>))}
            </div>
            <button type="button" onClick={handleTest} className="mt-4 flex items-center gap-1.5 bg-surface-container-high text-on-surface px-4 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform">
              <Icon name="play_arrow" size={16} />Test Prompt
            </button>
          </div>
          {testResult && (<div className="bg-surface-container-lowest shadow-brutalist p-6"><h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-3">Preview</h2><pre className="bg-surface-container-low p-3 font-mono text-[length:var(--text-body-sm)] text-on-surface whitespace-pre-wrap overflow-auto max-h-[300px]">{testResult}</pre></div>)}
        </div>
      </div>

      <div className="flex justify-end max-w-4xl">
        <button type="button" onClick={handleSave} className="bg-primary text-on-primary px-6 py-2.5 font-label text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform">
          {isEdit ? "Save Prompt" : "Create Prompt"}
        </button>
      </div>
    </div>
  );
}
