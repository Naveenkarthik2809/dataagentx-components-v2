"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";

type DestinationType = "new-model" | "existing-model" | "new-table" | "incremental";

const destinationTypes: { value: DestinationType; label: string; icon: string; desc: string }[] = [
  { value: "new-model", label: "New Model", icon: "add_circle", desc: "Create a new dbt model" },
  { value: "existing-model", label: "Existing Model", icon: "edit", desc: "Write to an existing model" },
  { value: "new-table", label: "New Table", icon: "table_chart", desc: "Create a new database table" },
  { value: "incremental", label: "Incremental Load", icon: "update", desc: "Append only new/changed records" },
];

export function DestinationSelector() {
  const { destinationModalOpen, setDestinationModalOpen, nodes, connections } = useWorkspaceStore();
  const [destType, setDestType] = useState<DestinationType>("new-model");
  const [modelName, setModelName] = useState("dim_customers");
  const [materialization, setMaterialization] = useState("table");
  const [targetSchema, setTargetSchema] = useState("marts");
  const [description, setDescription] = useState("Customer dimension table with masked PII");
  const [tags, setTags] = useState("production, pii-compliant");

  if (!destinationModalOpen) return null;

  const sourceNodes = nodes.filter((n) => n.type === "source" || n.type === "source-table");
  const transformNodes = nodes.filter((n) => n.type === "transform");
  const modelNodes = nodes.filter((n) => n.type === "model");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-surface/80 backdrop-blur-sm" onClick={() => setDestinationModalOpen(false)} />

      <div className="relative bg-surface-container-lowest border border-outline-variant shadow-brutalist w-full max-w-lg max-h-[85vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-outline-variant">
          <div className="flex items-center gap-2">
            <Icon name="cloud_upload" size={20} className="text-primary" />
            <h2 className="font-headline text-[length:var(--text-title-md)] text-on-surface">Configure Destination</h2>
          </div>
          <button type="button" onClick={() => setDestinationModalOpen(false)} className="p-1 hover:bg-surface-container-high transition-colors" aria-label="Close">
            <Icon name="close" size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Destination type */}
          <div>
            <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-2">Load Type</label>
            <div className="grid grid-cols-2 gap-2">
              {destinationTypes.map((dt) => (
                <button
                  key={dt.value}
                  type="button"
                  onClick={() => setDestType(dt.value)}
                  className={`flex flex-col items-start gap-1 p-3 border transition-colors ${
                    destType === dt.value
                      ? "border-primary bg-primary-container/20"
                      : "border-outline-variant hover:border-outline hover:bg-surface-container-high"
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <Icon name={dt.icon} size={16} className={destType === dt.value ? "text-primary" : "text-on-surface-variant"} />
                    <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface">{dt.label}</span>
                  </div>
                  <span className="text-xs text-on-surface-variant">{dt.desc}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Model name */}
          <div>
            <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">Model Name</label>
            <input
              value={modelName}
              onChange={(e) => setModelName(e.target.value)}
              className="w-full bg-surface-container-low border border-outline-variant px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>

          {/* Materialization */}
          <div>
            <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">Materialization</label>
            <select
              value={materialization}
              onChange={(e) => setMaterialization(e.target.value)}
              className="w-full bg-surface-container-low border border-outline-variant px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="table">Table</option>
              <option value="view">View</option>
              <option value="incremental">Incremental</option>
              <option value="ephemeral">Ephemeral (CTE)</option>
            </select>
          </div>

          {/* Target schema */}
          <div>
            <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">Target Schema</label>
            <select
              value={targetSchema}
              onChange={(e) => setTargetSchema(e.target.value)}
              className="w-full bg-surface-container-low border border-outline-variant px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="raw">Raw</option>
              <option value="staging">Staging</option>
              <option value="intermediate">Intermediate</option>
              <option value="marts">Marts</option>
            </select>
          </div>

          {/* Description */}
          <div>
            <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">Description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              className="w-full bg-surface-container-low border border-outline-variant px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none resize-none"
            />
          </div>

          {/* Tags */}
          <div>
            <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">Tags (comma-separated)</label>
            <input
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              className="w-full bg-surface-container-low border border-outline-variant px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>

          {/* Pipeline summary */}
          <div className="border-t border-outline-variant pt-3">
            <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-2">Pipeline Summary</label>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="flex items-center gap-1 px-2 py-1 bg-primary-container text-on-primary-container font-label text-[length:var(--text-label-sm)]">
                <Icon name="database" size={12} />
                {sourceNodes.length} sources
              </span>
              <Icon name="arrow_forward" size={14} className="text-on-surface-variant" />
              <span className="flex items-center gap-1 px-2 py-1 bg-tertiary-container text-on-surface font-label text-[length:var(--text-label-sm)]">
                <Icon name="transform" size={12} />
                {transformNodes.length} transforms
              </span>
              <Icon name="arrow_forward" size={14} className="text-on-surface-variant" />
              <span className="flex items-center gap-1 px-2 py-1 bg-secondary-container text-on-surface font-label text-[length:var(--text-label-sm)]">
                <Icon name="view_in_ar" size={12} />
                {modelNodes.length} models
              </span>
            </div>
            <div className="mt-2 flex items-center gap-3 font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
              <span>{nodes.length} nodes</span>
              <span>{connections.length} connections</span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-4 py-3 border-t border-outline-variant">
          <button type="button" onClick={() => setDestinationModalOpen(false)} className="px-4 py-2 border border-outline-variant font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-on-surface transition-colors">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => setDestinationModalOpen(false)}
            className="px-4 py-2 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
          >
            Save Destination
          </button>
        </div>
      </div>
    </div>
  );
}
