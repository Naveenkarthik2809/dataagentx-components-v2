"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { TransformationBuilder } from "./transformation-builder";
import { mockGeneratedSQL } from "@/lib/pipeline-workspace/mock-data";
import type { TransformSubtype } from "@/lib/pipeline-workspace/types";

type InspectorTab = "properties" | "columns" | "transform" | "code" | "ai";

export function InspectorPanel() {
  const {
    inspectorOpen, inspectorNodeId, toggleInspector,
    nodes, updateNodeConfig, updateNodeLabel,
    setColumnMapperOpen, setDestinationModalOpen,
  } = useWorkspaceStore();

  const [activeTab, setActiveTab] = useState<InspectorTab>("properties");
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiCode, setAiCode] = useState("");

  if (!inspectorOpen || !inspectorNodeId) return null;

  const node = nodes.find((n) => n.id === inspectorNodeId);
  if (!node) return null;

  const tabs: { id: InspectorTab; label: string; icon: string }[] = [
    { id: "properties", label: "Props", icon: "tune" },
    { id: "columns", label: "Columns", icon: "view_column" },
    ...(node.type === "transform" ? [{ id: "transform" as InspectorTab, label: "Config", icon: "settings" }] : []),
    { id: "code", label: "Code", icon: "code" },
    { id: "ai", label: "AI", icon: "auto_awesome" },
  ];

  const handleAiGenerate = () => {
    if (!aiPrompt.trim()) return;
    setAiGenerating(true);
    setAiCode("");
    // Simulate streaming
    const lines = mockGeneratedSQL.split("\n");
    let idx = 0;
    const interval = setInterval(() => {
      if (idx < lines.length) {
        setAiCode((prev) => prev + (idx > 0 ? "\n" : "") + lines[idx]);
        idx++;
      } else {
        clearInterval(interval);
        setAiGenerating(false);
      }
    }, 50);
  };

  const handleApplyAiCode = () => {
    updateNodeConfig(node.id, { code: aiCode, codeLanguage: "sql" });
  };

  return (
    <div className="w-80 border-l border-outline-variant bg-surface-container-lowest flex flex-col shrink-0 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-outline-variant">
        <div className="flex items-center gap-2 min-w-0">
          <Icon name="info" size={16} className="text-on-surface-variant shrink-0" />
          <span className="font-headline text-[length:var(--text-title-sm)] text-on-surface truncate">
            {node.label}
          </span>
        </div>
        <button type="button" onClick={() => toggleInspector()} className="p-1 hover:bg-surface-container-high transition-colors" aria-label="Close inspector">
          <Icon name="close" size={16} />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-outline-variant overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-1 px-2.5 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest whitespace-nowrap transition-colors ${
              activeTab === tab.id
                ? "text-primary border-b-2 border-primary"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <Icon name={tab.icon} size={12} />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-y-auto p-3">
        {activeTab === "properties" && (
          <PropertiesTab node={node} updateNodeLabel={updateNodeLabel} updateNodeConfig={updateNodeConfig} onOpenDestination={() => setDestinationModalOpen(true)} />
        )}
        {activeTab === "columns" && (
          <ColumnsTab node={node} onOpenMapper={() => setColumnMapperOpen(true)} />
        )}
        {activeTab === "transform" && node.type === "transform" && (
          <TransformationBuilder node={node} />
        )}
        {activeTab === "code" && (
          <CodeTab node={node} />
        )}
        {activeTab === "ai" && (
          <AiTab
            prompt={aiPrompt}
            setPrompt={setAiPrompt}
            generating={aiGenerating}
            code={aiCode}
            onGenerate={handleAiGenerate}
            onApply={handleApplyAiCode}
          />
        )}
      </div>
    </div>
  );
}

// ── Sub-tabs ────────────────────────────────────────────────────────────────

function PropertiesTab({ node, updateNodeLabel, updateNodeConfig, onOpenDestination }: {
  node: ReturnType<typeof useWorkspaceStore.getState>["nodes"][0];
  updateNodeLabel: (id: string, label: string) => void;
  updateNodeConfig: (id: string, config: Record<string, unknown>) => void;
  onOpenDestination: () => void;
}) {
  const [name, setName] = useState(node.label);

  return (
    <div className="space-y-4">
      <div>
        <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">Name</label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => updateNodeLabel(node.id, name)}
          className="w-full bg-surface-container-low border border-outline-variant px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none transition-colors"
        />
      </div>

      <div>
        <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">Type</label>
        <span className="px-2 py-1 bg-surface-container-high font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
          {node.type}
        </span>
      </div>

      {node.config.database && (
        <div>
          <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">Source</label>
          <span className="text-sm text-on-surface">{node.config.database}.{node.config.schema}.{node.config.table}</span>
        </div>
      )}

      {node.config.description !== undefined && (
        <div>
          <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">Description</label>
          <textarea
            value={node.config.description ?? ""}
            onChange={(e) => updateNodeConfig(node.id, { description: e.target.value })}
            rows={3}
            className="w-full bg-surface-container-low border border-outline-variant px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none transition-colors resize-none"
          />
        </div>
      )}

      {node.type === "model" && (
        <>
          <div>
            <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">Materialization</label>
            <select
              value={node.config.materialization ?? "table"}
              onChange={(e) => updateNodeConfig(node.id, { materialization: e.target.value })}
              className="w-full bg-surface-container-low border border-outline-variant px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="table">Table</option>
              <option value="view">View</option>
              <option value="incremental">Incremental</option>
              <option value="ephemeral">Ephemeral (CTE)</option>
            </select>
          </div>
          <div>
            <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">Target Schema</label>
            <select
              value={node.config.targetSchema ?? "staging"}
              onChange={(e) => updateNodeConfig(node.id, { targetSchema: e.target.value })}
              className="w-full bg-surface-container-low border border-outline-variant px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="raw">Raw</option>
              <option value="staging">Staging</option>
              <option value="intermediate">Intermediate</option>
              <option value="marts">Marts</option>
            </select>
          </div>
          <button type="button" onClick={onOpenDestination} className="w-full flex items-center justify-center gap-1.5 px-3 py-2 border border-primary text-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest hover:bg-primary hover:text-on-primary transition-colors">
            <Icon name="settings" size={14} />
            Configure Destination
          </button>
        </>
      )}

      {node.config.tags && node.config.tags.length > 0 && (
        <div>
          <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">Tags</label>
          <div className="flex flex-wrap gap-1">
            {node.config.tags.map((tag) => (
              <span key={tag} className="px-2 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                {tag}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function ColumnsTab({ node, onOpenMapper }: {
  node: ReturnType<typeof useWorkspaceStore.getState>["nodes"][0];
  onOpenMapper: () => void;
}) {
  const columns = node.config.columns ?? [];

  return (
    <div className="space-y-3">
      {columns.length === 0 ? (
        <p className="text-sm text-on-surface-variant">No columns defined for this node.</p>
      ) : (
        <>
          <div className="flex items-center justify-between">
            <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
              {columns.length} columns
            </span>
            <button type="button" onClick={onOpenMapper} className="flex items-center gap-1 text-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest hover:underline">
              <Icon name="swap_horiz" size={12} />
              Map
            </button>
          </div>
          <div className="space-y-1">
            {columns.map((col) => (
              <div key={col.name} className="flex items-center justify-between py-1.5 px-2 bg-surface-container-low border-l-2 border-outline-variant">
                <div className="flex items-center gap-2 min-w-0">
                  {col.isPii && <Icon name="shield" size={12} className="text-error shrink-0" />}
                  <span className="text-sm text-on-surface truncate">{col.name}</span>
                </div>
                <span className="font-mono text-[length:var(--text-label-sm)] text-on-surface-variant shrink-0 ml-2">
                  {col.type}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function CodeTab({ node }: { node: ReturnType<typeof useWorkspaceStore.getState>["nodes"][0] }) {
  const code = node.config.code ?? mockGeneratedSQL;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
          Generated {node.config.codeLanguage?.toUpperCase() ?? "SQL"}
        </span>
        <button
          type="button"
          onClick={() => navigator.clipboard.writeText(code)}
          className="flex items-center gap-1 text-on-surface-variant hover:text-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors"
        >
          <Icon name="content_copy" size={12} />
          Copy
        </button>
      </div>
      <pre className="bg-surface-container-low border border-outline-variant p-3 text-xs font-mono text-on-surface overflow-auto max-h-[60vh] whitespace-pre">
        {code}
      </pre>
    </div>
  );
}

function AiTab({ prompt, setPrompt, generating, code, onGenerate, onApply }: {
  prompt: string;
  setPrompt: (v: string) => void;
  generating: boolean;
  code: string;
  onGenerate: () => void;
  onApply: () => void;
}) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-on-surface-variant">Describe the transformation you want in natural language.</p>
      <textarea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        placeholder="e.g. Join users with orders, deduplicate by email, mask PII columns..."
        rows={4}
        className="w-full bg-surface-container-low border border-outline-variant px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none transition-colors resize-none"
      />
      <button
        type="button"
        onClick={onGenerate}
        disabled={generating || !prompt.trim()}
        className="w-full flex items-center justify-center gap-1.5 px-3 py-2 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
      >
        <Icon name={generating ? "hourglass_empty" : "auto_awesome"} size={14} className={generating ? "animate-spin" : ""} />
        {generating ? "Generating..." : "Generate Code"}
      </button>

      {code && (
        <>
          <pre className="bg-surface-container-low border border-outline-variant p-3 text-xs font-mono text-on-surface overflow-auto max-h-48 whitespace-pre">
            {code}
          </pre>
          {!generating && (
            <button
              type="button"
              onClick={onApply}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 border border-primary text-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest hover:bg-primary hover:text-on-primary transition-colors"
            >
              <Icon name="check" size={14} />
              Apply to Node
            </button>
          )}
        </>
      )}
    </div>
  );
}
