"use client";

import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { Icon } from "@/components/ui/icon";
import { Fab } from "@/components/ui/fab";
import { aiModels } from "@/lib/mock/generators";
import { mockId } from "@/lib/mock/generators/helpers";
import { useRouter } from "next/navigation";

interface RuntimeInstance {
  id: string;
  modelName: string;
  provider: string;
  status: "running" | "stopped" | "scaling";
  replicas: number;
  cpu: string;
  memory: string;
  gpu: string;
  requestsPerMin: number;
}

const runtimeInstances: RuntimeInstance[] = aiModels
  .filter((m) => m.status === "deployed")
  .slice(0, 8)
  .map((m, i) => ({
    id: mockId("rt"),
    modelName: m.name,
    provider: m.provider,
    status: (["running", "running", "running", "stopped", "scaling"] as RuntimeInstance["status"][])[i % 5],
    replicas: 1 + (i % 4),
    cpu: `${2 + (i % 4)} vCPU`,
    memory: `${8 + (i % 4) * 8} GB`,
    gpu: i % 3 === 0 ? "A100 40GB" : i % 3 === 1 ? "T4 16GB" : "None",
    requestsPerMin: 50 + i * 30,
  }));

const statusMap: Record<string, StatusType> = {
  running: "running",
  stopped: "stopped",
  scaling: "syncing",
};

export default function RuntimePage() {
  const router = useRouter();

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">
        Runtime Manager
      </h1>

      <h2 className="border-l-4 border-primary pl-3 py-2 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
        Active Instances
      </h2>

      <div className="space-y-3">
        {runtimeInstances.map((inst) => (
          <div key={inst.id} className="bg-surface-container-lowest shadow-brutalist p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-3">
                <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">{inst.modelName}</span>
                <span className="px-2 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                  {inst.provider}
                </span>
              </div>
              <StatusBadge status={statusMap[inst.status] ?? "pending"} label={inst.status} />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
              <div>
                <span className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Replicas</span>
                <span className="font-headline text-[length:var(--text-title-sm)] text-on-surface">{inst.replicas}</span>
              </div>
              <div>
                <span className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">CPU</span>
                <span className="font-headline text-[length:var(--text-title-sm)] text-on-surface">{inst.cpu}</span>
              </div>
              <div>
                <span className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Memory</span>
                <span className="font-headline text-[length:var(--text-title-sm)] text-on-surface">{inst.memory}</span>
              </div>
              <div>
                <span className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">GPU</span>
                <span className="font-headline text-[length:var(--text-title-sm)] text-on-surface">{inst.gpu}</span>
              </div>
              <div>
                <span className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Req/min</span>
                <span className="font-headline text-[length:var(--text-title-sm)] text-on-surface">{inst.requestsPerMin}</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      <Fab label="Register Model" onClick={() => router.push("/ai-models/runtime/register")} />
    </div>
  );
}
