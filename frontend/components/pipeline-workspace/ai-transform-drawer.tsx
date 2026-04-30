"use client";

import { useState, useCallback } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";

type Phase = "input" | "processing" | "result";

export function AITransformDrawer() {
  const { addNode, closeSidebar } = useWorkspaceStore();
  const [prompt, setPrompt] = useState("");
  const [phase, setPhase] = useState<Phase>("input");
  const [result, setResult] = useState<{ name: string; description: string; code: string } | null>(null);

  const handleTransform = useCallback(() => {
    if (!prompt.trim()) return;
    setPhase("processing");

    // Simulate AI processing
    setTimeout(() => {
      const name = prompt.trim().split(/\s+/).slice(0, 3).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join("");
      setResult({
        name: `AI_${name}`,
        description: `AI-generated transformation: ${prompt.trim()}`,
        code: `-- AI Generated Transform\n-- Prompt: ${prompt.trim()}\nSELECT\n  *,\n  -- AI transformation logic\n  CASE\n    WHEN condition THEN result\n    ELSE default_value\n  END AS ai_computed_column\nFROM {{ ref('upstream') }}`,
      });
      setPhase("result");
    }, 2000);
  }, [prompt]);

  const handleAccept = useCallback(() => {
    if (!result) return;
    addNode("transform", { x: 400 + Math.random() * 200, y: 200 + Math.random() * 200 }, result.name, {
      transformType: "custom-expression",
      description: result.description,
      code: result.code,
      codeLanguage: "sql",
    });
    closeSidebar();
    // Reset state
    setPrompt("");
    setPhase("input");
    setResult(null);
  }, [result, addNode, closeSidebar]);

  const handleReset = useCallback(() => {
    setPhase("input");
    setResult(null);
  }, []);

  return (
    <div className="flex flex-col h-full">
      {/* Input phase */}
      {phase === "input" && (
        <div className="flex flex-col gap-4 p-4 flex-1">
          <div className="flex items-center gap-2 text-primary">
            <Icon name="auto_awesome" size={20} />
            <span className="font-headline text-sm">Describe your transformation</span>
          </div>
          <p className="text-xs text-on-surface-variant">
            Describe what you want to transform in natural language. AI will generate the transformation logic for you.
          </p>
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="e.g., Remove duplicate records based on email, keeping the most recent entry..."
            rows={6}
            className="w-full bg-surface-container-low border border-outline-variant px-3 py-2 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none resize-none font-body"
          />
          <button
            type="button"
            onClick={handleTransform}
            disabled={!prompt.trim()}
            className="flex items-center justify-center gap-2 px-4 py-2.5 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none disabled:translate-y-0 disabled:translate-x-0"
          >
            <Icon name="auto_awesome" size={16} />
            Transform
          </button>
        </div>
      )}

      {/* Processing phase */}
      {phase === "processing" && (
        <div className="flex flex-col items-center justify-center gap-6 p-8 flex-1">
          <div className="relative">
            <div className="w-16 h-16 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
            <Icon name="auto_awesome" size={24} className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-primary" />
          </div>
          <div className="text-center space-y-2">
            <span className="font-headline text-sm text-on-surface block">AI is analyzing your transformation...</span>
            <span className="text-xs text-on-surface-variant block">Generating optimized SQL logic</span>
          </div>
          <div className="flex gap-1.5">
            <div className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
            <div className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
            <div className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
          </div>
        </div>
      )}

      {/* Result phase */}
      {phase === "result" && result && (
        <div className="flex flex-col gap-4 p-4 flex-1">
          <div className="flex items-center gap-2 text-tertiary">
            <Icon name="check_circle" size={20} />
            <span className="font-headline text-sm">Transformation Ready</span>
          </div>

          {/* Result card */}
          <div className="border border-outline-variant bg-surface-container-low p-3 space-y-3">
            <div>
              <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">Name</span>
              <span className="text-sm text-on-surface font-headline">{result.name}</span>
            </div>
            <div>
              <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">Description</span>
              <span className="text-xs text-on-surface-variant">{result.description}</span>
            </div>
            <div>
              <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">Generated SQL</span>
              <pre className="bg-surface-container-highest p-2 text-xs text-on-surface font-mono overflow-x-auto whitespace-pre-wrap border border-outline-variant">
                {result.code}
              </pre>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 border border-outline-variant font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-on-surface hover:border-primary transition-colors"
            >
              <Icon name="refresh" size={14} />
              Retry
            </button>
            <button
              type="button"
              onClick={handleAccept}
              className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
            >
              <Icon name="check" size={14} />
              OK — Add to Canvas
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
