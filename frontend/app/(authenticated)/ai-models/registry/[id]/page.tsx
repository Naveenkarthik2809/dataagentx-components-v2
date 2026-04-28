"use client";

import { use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { NewModelForm } from "@/components/ai-models/new-model-form";
import { useAiModelsStore } from "@/stores/ai-models-store";

export default function EditModelPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const model = useAiModelsStore((s) => s.data.find((m) => m.id === id));

  if (!model) {
    return (
      <div className="p-[var(--content-padding)]">
        <p className="text-on-surface-variant">Model not found.</p>
        <Link href="/ai-models/registry" className="text-primary underline mt-2 inline-block">Back to Registry</Link>
      </div>
    );
  }

  return (
    <div className="p-[var(--content-padding)]">
      <Link href="/ai-models/registry" className="inline-flex items-center gap-2 mb-4 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-primary transition-colors">
        <Icon name="arrow_back" size={18} />Back to Registry
      </Link>
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">Edit Model</h1>
      <NewModelForm initialData={model} onSuccess={() => router.push("/ai-models/registry")} onCancel={() => router.push("/ai-models/registry")} />
    </div>
  );
}
