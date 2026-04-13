"use client";

import { useState } from "react";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { Icon } from "@/components/ui/icon";
import { ragContexts } from "@/lib/mock/generators";

export default function RagPage() {
  const [selected, setSelected] = useState(ragContexts[0]);

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">
        RAG Context Manager
      </h1>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Document collections */}
        <div className="lg:col-span-2">
          <h2 className="border-l-4 border-primary pl-3 py-2 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
            Document Collections
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {ragContexts.map((ctx) => (
              <button
                key={ctx.id}
                type="button"
                onClick={() => setSelected(ctx)}
                className={`text-left bg-surface-container-lowest shadow-brutalist p-4 transition-all ${
                  selected.id === ctx.id ? "ring-2 ring-primary" : "hover:-translate-y-0.5 hover:translate-x-0.5"
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">{ctx.name}</span>
                  <Icon name="folder" size={18} className="text-primary" />
                </div>
                <div className="flex items-center justify-between text-on-surface-variant">
                  <span className="font-label text-[length:var(--text-label-sm)]">{ctx.documentCount} docs</span>
                  <span className="font-label text-[length:var(--text-label-sm)]">{ctx.embeddingModel}</span>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Retrieval parameters */}
        <div className="space-y-4">
          <div className="bg-surface-container-lowest shadow-brutalist p-6">
            <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
              Embedding Model
            </h2>
            <select
              value={selected.embeddingModel}
              onChange={() => {}}
              className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
            >
              {["text-embedding-3-small", "text-embedding-3-large", "voyage-3", "bge-large-en-v1.5"].map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>

          <div className="bg-surface-container-lowest shadow-brutalist p-6 space-y-4">
            <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface">
              Retrieval Parameters
            </h2>
            <div>
              <div className="flex justify-between mb-1">
                <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Chunk Size</label>
                <span className="font-mono text-[length:var(--text-label-md)] text-on-surface">{selected.chunkSize}</span>
              </div>
              <input
                type="range"
                min={128} max={2048} step={128}
                value={selected.chunkSize}
                readOnly
                className="w-full accent-[var(--color-primary)]"
              />
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Overlap Size</label>
                <span className="font-mono text-[length:var(--text-label-md)] text-on-surface">{selected.overlapSize}</span>
              </div>
              <input
                type="range"
                min={0} max={256} step={25}
                value={selected.overlapSize}
                readOnly
                className="w-full accent-[var(--color-primary)]"
              />
            </div>
          </div>

          <div className="bg-surface-container-lowest shadow-brutalist p-6">
            <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-3">
              Details
            </h2>
            <div className="space-y-2 font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
              <div className="flex justify-between">
                <span>Documents</span>
                <span className="text-on-surface">{selected.documentCount}</span>
              </div>
              <div className="flex justify-between">
                <span>Last Indexed</span>
                <span className="text-on-surface">{new Date(selected.lastIndexedAt).toLocaleDateString()}</span>
              </div>
              <div className="flex justify-between">
                <span>Created</span>
                <span className="text-on-surface">{new Date(selected.createdAt).toLocaleDateString()}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
