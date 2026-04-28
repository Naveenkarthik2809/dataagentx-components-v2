"use client";

import { use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { NewToolForm } from "@/components/agents/new-tool-form";
import { useToolsStore } from "@/stores/tools-store";

export default function EditToolPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const tool = useToolsStore((s) => s.data.find((t) => t.id === id));

  if (!tool) {
    return (
      <div className="p-[var(--content-padding)]">
        <p className="text-on-surface-variant">Tool not found.</p>
        <Link href="/agents/tools" className="text-primary underline mt-2 inline-block">Back to Tools</Link>
      </div>
    );
  }

  return (
    <div className="p-[var(--content-padding)]">
      <Link href="/agents/tools" className="inline-flex items-center gap-2 mb-4 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-primary transition-colors">
        <Icon name="arrow_back" size={18} />Back to Tools
      </Link>
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">Edit Tool</h1>
      <NewToolForm initialData={tool} onSuccess={() => router.push("/agents/tools")} onCancel={() => router.push("/agents/tools")} />
    </div>
  );
}
