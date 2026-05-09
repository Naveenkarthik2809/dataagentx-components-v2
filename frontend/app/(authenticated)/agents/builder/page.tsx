"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { AgentBuilderForm } from "@/components/agents/agent-builder-form";

export default function AgentBuilderPage() {
  const router = useRouter();

  return (
    <div className="p-[var(--content-padding)]">
      <Link
        href="/agents/library"
        className="inline-flex items-center gap-2 mb-4 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-primary transition-colors"
      >
        <Icon name="arrow_back" size={18} />
        Back to Library
      </Link>

      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">
        Agent Builder
      </h1>

      <AgentBuilderForm onSuccess={() => router.push("/agents/library")} />
    </div>
  );
}
