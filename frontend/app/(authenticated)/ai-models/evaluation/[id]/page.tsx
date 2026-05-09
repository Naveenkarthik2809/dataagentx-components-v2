"use client";

import { use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { NewBenchmarkForm } from "@/components/ai-models/new-benchmark-form";

export default function EditBenchmarkPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();

  // Benchmark data is local state in the evaluation page, so we pass via searchParams
  // For now, redirect back — the evaluation page manages its own state
  return (
    <div className="p-[var(--content-padding)]">
      <Link href="/ai-models/evaluation" className="inline-flex items-center gap-2 mb-4 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-primary transition-colors">
        <Icon name="arrow_back" size={18} />Back to Evaluation
      </Link>
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">Edit Benchmark</h1>
      <p className="text-on-surface-variant">Benchmark editing is handled inline on the evaluation page.</p>
      <Link href="/ai-models/evaluation" className="mt-4 inline-block text-primary underline">Return to Evaluation</Link>
    </div>
  );
}
