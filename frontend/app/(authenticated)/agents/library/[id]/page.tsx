"use client";

import { use, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { AgentBuilderForm } from "@/components/agents/agent-builder-form";
import { useAgentsStore } from "@/stores/agents-store";

export default function EditAgentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();

  const agent = useAgentsStore((s) => s.data.find((a) => a.id === id));
  const loading = useAgentsStore((s) => s.loading);
  const fetch = useAgentsStore((s) => s.fetch);

  const fetchedRef = useRef(false);

  useEffect(() => {
    fetchedRef.current = false;
    fetch().then(() => { fetchedRef.current = true; });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading || !fetchedRef.current) {
    return (
      <div className="p-[var(--content-padding)] flex items-center gap-3 text-on-surface-variant">
        <Icon name="sync" size={20} className="animate-spin" />
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest">Loading agent…</span>
      </div>
    );
  }

  if (!agent) {
    return (
      <div className="p-[var(--content-padding)]">
        <p className="text-on-surface-variant mb-2">Agent not found.</p>
        <Link href="/agents/library" className="text-primary underline">Back to Library</Link>
      </div>
    );
  }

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
        Edit Agent
      </h1>
      <AgentBuilderForm
        initialData={agent}
        onSuccess={() => router.push("/agents/library")}
      />
    </div>
  );
}
