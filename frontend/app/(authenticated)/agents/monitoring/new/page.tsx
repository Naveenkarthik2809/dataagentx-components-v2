"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { NewRunForm } from "@/components/agents/new-run-form";

export default function NewRunPage() {
  const router = useRouter();

  return (
    <div className="p-[var(--content-padding)]">
      <Link
        href="/agents/monitoring"
        className="inline-flex items-center gap-2 mb-4 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-primary transition-colors"
      >
        <Icon name="arrow_back" size={18} />
        Back to Monitoring
      </Link>

      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">
        Trigger Agent Run
      </h1>

      <NewRunForm
        onSuccess={() => router.push("/agents/monitoring")}
        onCancel={() => router.push("/agents/monitoring")}
      />
    </div>
  );
}
