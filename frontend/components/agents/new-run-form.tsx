"use client";

import { useState } from "react";
import { toast } from "sonner";
import { mockId } from "@/lib/mock/generators/helpers";
import { agents } from "@/lib/mock/generators";
import { useAgentRunsStore } from "@/stores/agent-runs-store";

interface NewRunFormProps {
  onSuccess?: () => void;
  onCancel?: () => void;
}

const statusOptions = ["success", "failed", "running"] as const;

export function NewRunForm({ onSuccess, onCancel }: NewRunFormProps) {
  const [agentName, setAgentName] = useState(agents[0]?.name ?? "");
  const [status, setStatus] = useState<(typeof statusOptions)[number]>("running");
  const [duration, setDuration] = useState("2.5s");
  const [tokensUsed, setTokensUsed] = useState(1500);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!agentName) errs.agentName = "Select an agent";
    if (!duration.trim()) errs.duration = "Duration is required";
    if (tokensUsed < 0) errs.tokensUsed = "Must be positive";
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    const newRun = {
      id: mockId("run"),
      agentName,
      status,
      duration: duration.trim(),
      tokensUsed,
      timestamp: new Date().toISOString(),
    };

    useAgentRunsStore.setState((s) => ({ data: [newRun, ...s.data] }));
    toast.success(`Run for "${agentName}" triggered successfully!`);
    onSuccess?.();
  };

  const inputClass =
    "w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none";
  const labelClass =
    "block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1";

  return (
    <form onSubmit={handleSubmit} className="max-w-4xl space-y-6">
      <div className="bg-surface-container-lowest shadow-brutalist p-6 space-y-4">
        <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface">
          Trigger Agent Run
        </h2>
        <div>
          <label className={labelClass}>Agent</label>
          <select value={agentName} onChange={(e) => setAgentName(e.target.value)} className={inputClass}>
            {agents.map((a) => <option key={a.id} value={a.name}>{a.name}</option>)}
          </select>
          {errors.agentName && <p className="text-error font-label text-[length:var(--text-label-sm)] mt-1">{errors.agentName}</p>}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className={labelClass}>Status</label>
            <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={inputClass}>
              {statusOptions.map((s) => <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}
            </select>
          </div>
          <div>
            <label className={labelClass}>Duration</label>
            <input type="text" value={duration} onChange={(e) => setDuration(e.target.value)} placeholder="e.g. 2.5s" className={inputClass} />
            {errors.duration && <p className="text-error font-label text-[length:var(--text-label-sm)] mt-1">{errors.duration}</p>}
          </div>
          <div>
            <label className={labelClass}>Tokens Used</label>
            <input type="number" value={tokensUsed} onChange={(e) => setTokensUsed(parseInt(e.target.value) || 0)} min={0} className={inputClass} />
            {errors.tokensUsed && <p className="text-error font-label text-[length:var(--text-label-sm)] mt-1">{errors.tokensUsed}</p>}
          </div>
        </div>
      </div>

      <div className="flex justify-end gap-3">
        <button type="button" onClick={onCancel} className="px-6 py-2.5 font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-on-surface border border-outline hover:bg-surface-container-high transition-colors">
          Cancel
        </button>
        <button type="submit" className="bg-primary text-on-primary px-6 py-2.5 font-label text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform">
          Trigger Run
        </button>
      </div>
    </form>
  );
}
