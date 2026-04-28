"use client";

import { use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { NewRunForm } from "@/components/agents/new-run-form";
import { useAgentRunsStore } from "@/stores/agent-runs-store";

export default function EditRunPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const run = useAgentRunsStore((s) => s.data.find((r) => r.id === id));

  if (!run) {
    return (
      <div className="p-[var(--content-padding)]">
        <p className="text-on-surface-variant">Run not found.</p>
        <Link href="/agents/monitoring" className="text-primary underline mt-2 inline-block">Back to Monitoring</Link>
      </div>
    );
  }

  return (
    <div className="p-[var(--content-padding)]">
      <Link href="/agents/monitoring" className="inline-flex items-center gap-2 mb-4 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-primary transition-colors">
        <Icon name="arrow_back" size={18} />Back to Monitoring
      </Link>
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">Edit Run</h1>
      <NewRunForm initialData={run} onSuccess={() => router.push("/agents/monitoring")} onCancel={() => router.push("/agents/monitoring")} />
    </div>
  );
}
