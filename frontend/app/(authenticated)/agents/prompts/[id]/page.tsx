"use client";

import { use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { PromptDesignerForm } from "@/components/agents/prompt-designer-form";
import { usePromptsStore } from "@/stores/prompts-store";

export default function EditPromptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const prompt = usePromptsStore((s) => s.data.find((p) => p.id === id));

  if (!prompt) {
    return (
      <div className="p-[var(--content-padding)]">
        <p className="text-on-surface-variant">Prompt not found.</p>
        <Link href="/agents/prompts" className="text-primary underline mt-2 inline-block">Back to Prompts</Link>
      </div>
    );
  }

  return (
    <div className="p-[var(--content-padding)]">
      <Link href="/agents/prompts" className="inline-flex items-center gap-2 mb-4 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-primary transition-colors">
        <Icon name="arrow_back" size={18} />Back to Prompts
      </Link>
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">Edit Prompt</h1>
      <PromptDesignerForm initialData={prompt} onSuccess={() => router.push("/agents/prompts")} />
    </div>
  );
}
