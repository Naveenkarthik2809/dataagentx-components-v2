"use client";

import { useState, useMemo } from "react";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { Icon } from "@/components/ui/icon";

const defaultTemplate = `You are a {{role}} specializing in {{domain}}.

Analyze the following {{input_type}}:
---
{{input_data}}
---

Provide your analysis in {{output_format}} format.
Focus on: {{focus_areas}}`;

export default function PromptDesignerPage() {
  const [template, setTemplate] = useState(defaultTemplate);
  const [testVars, setTestVars] = useState<Record<string, string>>({});
  const [testResult, setTestResult] = useState<string | null>(null);

  // Extract variables from template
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

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">
        Prompt Designer
      </h1>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Template editor */}
        <div className="space-y-4">
          <div className="bg-surface-container-lowest shadow-brutalist p-6">
            <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-3">
              Template
            </h2>
            <textarea
              value={template}
              onChange={(e) => setTemplate(e.target.value)}
              rows={12}
              className="w-full bg-surface-container-low border border-outline-variant p-3 font-mono text-[length:var(--text-body-sm)] text-on-surface focus:border-primary focus:outline-none resize-y"
            />
          </div>

          {/* Extracted variables */}
          <div className="bg-surface-container-lowest shadow-brutalist p-6">
            <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-3">
              Variables ({variables.length})
            </h2>
            <div className="flex flex-wrap gap-2">
              {variables.map((v) => (
                <span key={v} className="px-2 py-1 bg-primary text-on-primary font-mono text-[length:var(--text-label-sm)]">
                  {`{{${v}}}`}
                </span>
              ))}
              {variables.length === 0 && (
                <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                  No variables detected. Use {"{{variable_name}}"} syntax.
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Test panel */}
        <div className="space-y-4">
          <div className="bg-surface-container-lowest shadow-brutalist p-6">
            <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-3">
              Test Variables
            </h2>
            <div className="space-y-3">
              {variables.map((v) => (
                <div key={v}>
                  <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">
                    {v}
                  </label>
                  <input
                    type="text"
                    value={testVars[v] ?? ""}
                    onChange={(e) => setTestVars((prev) => ({ ...prev, [v]: e.target.value }))}
                    placeholder={`Enter ${v}...`}
                    className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={handleTest}
              className="mt-4 flex items-center gap-1.5 bg-primary text-on-primary px-4 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
            >
              <Icon name="play_arrow" size={16} />
              Test Prompt
            </button>
          </div>

          {testResult && (
            <div className="bg-surface-container-lowest shadow-brutalist p-6">
              <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-3">
                Preview
              </h2>
              <pre className="bg-surface-container-low p-3 font-mono text-[length:var(--text-body-sm)] text-on-surface whitespace-pre-wrap overflow-auto max-h-[300px]">
                {testResult}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
