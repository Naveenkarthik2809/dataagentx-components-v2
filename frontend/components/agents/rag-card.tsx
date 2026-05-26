"use client";

import { Icon } from "@/components/ui/icon";
import type { RagContext } from "@/lib/mock/generators/agents";

interface RagCardProps {
  context: RagContext;
  onOpen: () => void;
  onDelete: () => void;
}

export function RagCard({ context, onOpen, onDelete }: RagCardProps) {
  return (
    <article className="bg-surface-container-lowest border border-transparent rounded-lg shadow-card hover:shadow-lg transition-all p-4 flex flex-col">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-9 h-9 bg-surface-container-low flex items-center justify-center shrink-0 rounded-lg border border-transparent">
          <Icon name="folder_open" size={20} className="text-primary" filled />
        </div>
        <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface tracking-tight truncate flex-1 min-w-0">
          {context.name}
        </h3>
        <button type="button" onClick={onOpen} className="text-on-surface-variant hover:text-primary p-0.5 shrink-0 transition-colors" aria-label="View">
          <Icon name="open_in_new" size={14} />
        </button>
      </div>

      <p className="font-body text-xs text-on-surface-variant mb-3">
        {context.embeddingModel}
      </p>

      <div className="flex flex-col gap-1 mb-3 flex-1">
        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          Chunk: {context.chunkSize} · Overlap: {context.overlapSize}
        </span>
        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          Indexed: {new Date(context.lastIndexedAt).toLocaleDateString()}
        </span>
      </div>

      <div className="flex items-center justify-between border-t border-outline-variant/15 pt-3 mt-auto">
        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          {context.documentCount} docs
        </span>
      </div>
    </article>
  );
}
