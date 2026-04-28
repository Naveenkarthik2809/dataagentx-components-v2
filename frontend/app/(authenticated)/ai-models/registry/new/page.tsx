"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { NewModelForm } from "@/components/ai-models/new-model-form";

export default function NewModelPage() {
  const router = useRouter();

  return (
    <div className="p-[var(--content-padding)]">
      <Link
        href="/ai-models/registry"
        className="inline-flex items-center gap-2 mb-4 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-primary transition-colors"
      >
        <Icon name="arrow_back" size={18} />
        Back to Registry
      </Link>

      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">
        Register New Model
      </h1>

      <NewModelForm
        onSuccess={() => router.push("/ai-models/registry")}
        onCancel={() => router.push("/ai-models/registry")}
      />
    </div>
  );
}
