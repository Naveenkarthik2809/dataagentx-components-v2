"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { PromptDesignerForm } from "@/components/agents/prompt-designer-form";

export default function PromptDesignerPage() {
  const router = useRouter();

  return (
    <div className="p-[var(--content-padding)]">
      <Link
        href="/agents/prompts"
        className="inline-flex items-center gap-2 mb-4 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-primary transition-colors"
      >
        <Icon name="arrow_back" size={18} />
        Back to Prompts
      </Link>

      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">
        Prompt Designer
      </h1>

      <PromptDesignerForm onSuccess={() => router.push("/agents/prompts")} />
    </div>
  );
}
