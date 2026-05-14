"use client";

import { use, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { PromptDesignerForm } from "@/components/agents/prompt-designer-form";
import { usePromptsStore } from "@/stores/prompts-store";

export default function EditPromptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();

  const prompt = usePromptsStore((s) => s.data.find((p) => p.id === id));
  const loading = usePromptsStore((s) => s.loading);
  const fetch = usePromptsStore((s) => s.fetch);

  // Track whether we have attempted at least one fetch so we don't flash "not found"
  // before the store has had a chance to load.
  const fetchedRef = useRef(false);

  useEffect(() => {
    fetchedRef.current = false;
    fetch().then(() => { fetchedRef.current = true; });
  // Run once on mount to ensure fresh data
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Still loading or haven't fetched yet
  if (loading || !fetchedRef.current) {
    return (
      <div className="p-[var(--content-padding)] flex items-center gap-3 text-on-surface-variant">
        <Icon name="sync" size={20} className="animate-spin" />
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest">Loading prompt…</span>
      </div>
    );
  }

  if (!prompt) {
    return (
      <div className="p-[var(--content-padding)]">
        <p className="text-on-surface-variant mb-2">Prompt not found.</p>
        <Link href="/agents/prompts" className="text-primary underline">Back to Prompts</Link>
      </div>
    );
  }

  return (
    <div className="p-[var(--content-padding)]">
      <Link
        href="/agents/prompts"
        className="inline-flex items-center gap-2 mb-4 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-primary transition-colors"
      >
        <Icon name="arrow_back" size={18} />
        Back to Prompts
      </Link>
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">Edit Prompt</h1>
      <PromptDesignerForm initialData={prompt} onSuccess={() => router.push("/agents/prompts")} />
    </div>
  );
}
