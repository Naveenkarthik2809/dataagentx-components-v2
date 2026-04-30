"use client";

import { use } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { useDomainModelerStore } from "@/stores/domain-modeler-store";

// ── Deterministic mock stats ──────────────────────────────────────────────────
function modelStats(id: string) {
  const seed = id.split("").reduce((a, c) => a + c.charCodeAt(0), 0);
  const rng = (n: number) => ((seed * 1103515245 + n * 12345) >>> 0) % 1000;

  const rowsProcessed = 40000 + rng(1) * 300;
  const queryCount    = 80   + rng(2) % 920;
  const avgLatencyMs  = 10   + rng(3) % 90;
  const cacheHitPct   = 55   + rng(4) % 40;
  const errorCount    = rng(5) % 4;
  const lastRunMins   = rng(6) % 90;

  const deployedDate  = new Date(Date.now() - (rng(7) + 1) * 86_400_000 * 4);
  const deployedStr   = deployedDate.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
  const deployedTime  = deployedDate.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });

  return { rowsProcessed, queryCount, avgLatencyMs, cacheHitPct, errorCount, lastRunMins, deployedStr, deployedTime };
}

const industryIconMap: Record<string, string> = {
  healthcare: "local_hospital",
  insurance: "health_and_safety",
  manufacturing: "factory",
  retail: "storefront",
  finance: "account_balance",
  logistics: "local_shipping",
  energy: "bolt",
  telecommunications: "cell_tower",
};

const RUN_LOG = [
  { label: "Schema validation",   status: "passed", duration: "0.2s" },
  { label: "Entity resolution",   status: "passed", duration: "1.0s" },
  { label: "Event processing",    status: "passed", duration: "0.7s" },
  { label: "Rule evaluation",     status: "passed", duration: "1.5s" },
  { label: "Semantic binding",    status: "passed", duration: "0.9s" },
  { label: "Index build",         status: "passed", duration: "2.8s" },
];

export default function DomainModelRunHistoryDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router  = useRouter();
  const model   = useDomainModelerStore((s) => s.data.find((m) => m.id === id));

  if (!model) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <div className="text-center">
          <Icon name="history" size={48} className="text-on-surface-variant/30 mb-4 mx-auto" />
          <p className="font-body text-on-surface-variant">Model not found.</p>
          <button type="button" onClick={() => router.back()}
            className="mt-4 px-4 py-2 border border-outline-variant text-on-surface font-label text-xs uppercase tracking-wider hover:bg-surface-container-low transition-colors">
            ← Back
          </button>
        </div>
      </div>
    );
  }

  const stats     = modelStats(id);
  const iconName  = industryIconMap[model.industry] ?? "account_tree";
  const isDeployed = model.tags.includes("DEPLOYED");

  const kpis = [
    { icon: "table_rows",    label: "Rows Processed",  value: stats.rowsProcessed.toLocaleString(), sub: "total records" },
    { icon: "query_stats",   label: "Queries Run",     value: stats.queryCount.toLocaleString(),     sub: "since deploy" },
    { icon: "speed",         label: "Avg Latency",     value: `${stats.avgLatencyMs} ms`,            sub: "p50 response" },
    { icon: "cached",        label: "Cache Hit Rate",  value: `${stats.cacheHitPct}%`,               sub: "query cache" },
    { icon: "error_outline", label: "Errors",          value: stats.errorCount.toString(),           sub: "total errors" },
    { icon: "schedule",      label: "Last Run",        value: `${stats.lastRunMins}m ago`,           sub: "most recent" },
  ];

  const compositionStats = [
    { label: "Entities",        value: model.entities.length },
    { label: "Events",          value: model.events.length },
    { label: "Rules",           value: model.rules.length },
    { label: "Semantic Models", value: model.semanticModels?.length ?? 0 },
    { label: "Version History", value: model.versionHistory?.length ?? 1 },
  ];

  return (
    <div className="p-[var(--content-padding)] flex flex-col gap-6">

      {/* Back + header */}
      <div>
        <button type="button" onClick={() => router.back()}
          className="flex items-center gap-1.5 font-label text-xs uppercase tracking-widest text-on-surface-variant hover:text-primary transition-colors mb-4">
          <Icon name="arrow_back" size={14} /> Run History
        </button>

        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 bg-surface-container-low flex items-center justify-center border border-outline-variant/15 shrink-0">
              <Icon name={iconName} size={24} className="text-primary" filled />
            </div>
            <div>
              <div className="flex items-center gap-3 mb-1">
                <h1 className="font-headline text-[length:var(--text-headline-lg)] text-on-surface tracking-tight leading-none">
                  {model.name}
                </h1>
                <span className={`px-2 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider ${isDeployed ? "bg-tertiary text-on-primary" : "bg-surface-container-high text-on-surface"}`}>
                  {isDeployed ? "Deployed" : "Draft"}
                </span>
                <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant border border-outline-variant/30 px-2 py-0.5">
                  {model.industry}
                </span>
              </div>
              <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant">
                {model.description}
              </p>
            </div>
          </div>

          {/* Deploy meta */}
          <div className="flex items-end gap-8 shrink-0">
            <div>
              <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mb-0.5">Version</p>
              <p className="font-mono text-sm font-bold text-on-surface">v{model.version}</p>
            </div>
            <div>
              <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mb-0.5">Deployed</p>
              <p className="font-mono text-sm font-bold text-on-surface">
                {stats.deployedStr} <span className="font-normal text-on-surface-variant text-xs">{stats.deployedTime}</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {kpis.map((k) => (
          <div key={k.label} className="bg-surface-container-lowest border border-outline-variant/15 p-4 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.3)] flex flex-col gap-1">
            <div className="flex items-center gap-2 mb-1">
              <Icon name={k.icon} size={16} className="text-primary" />
              <span className="font-label text-[9px] uppercase tracking-widest text-on-surface-variant">{k.label}</span>
            </div>
            <span className="font-display font-bold text-2xl text-on-surface leading-none">{k.value}</span>
            <span className="font-label text-[9px] uppercase tracking-widest text-on-surface-variant">{k.sub}</span>
          </div>
        ))}
      </div>

      {/* Main grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">

        {/* Deployment run log */}
        <div className="xl:col-span-2 bg-surface-container-lowest border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.2)]">
          <div className="px-5 py-3 border-b border-outline-variant/15 bg-surface-container-low flex items-center gap-2">
            <Icon name="rocket_launch" size={16} className="text-primary" />
            <h2 className="font-label text-sm font-bold uppercase tracking-widest text-on-surface">Deployment Run Log</h2>
            <span className="ml-auto font-label text-[9px] uppercase tracking-widest text-on-surface-variant">{stats.deployedStr} · {stats.deployedTime}</span>
          </div>
          <div className="divide-y divide-outline-variant/10">
            {RUN_LOG.map((step, i) => (
              <div key={i} className="flex items-center gap-4 px-5 py-3">
                <div className="w-5 h-5 bg-[#008A00]/10 flex items-center justify-center shrink-0">
                  <Icon name="check" size={12} className="text-[#008A00]" />
                </div>
                <span className="font-body text-sm text-on-surface flex-1">{step.label}</span>
                <span className="font-label text-[9px] uppercase tracking-widest text-on-surface-variant bg-surface-container-high px-2 py-0.5">{step.status}</span>
                <span className="font-mono text-xs text-on-surface-variant w-10 text-right">{step.duration}</span>
              </div>
            ))}
          </div>
          <div className="px-5 py-3 border-t border-outline-variant/15 bg-surface-container-low flex items-center justify-between">
            <span className="font-label text-[10px] uppercase tracking-widest text-[#008A00]">All checks passed · Ready</span>
            <span className="font-mono text-xs text-on-surface-variant">Total: 7.1s</span>
          </div>
        </div>

        {/* Model composition + activity */}
        <div className="flex flex-col gap-4">
          {/* Model composition */}
          <div className="bg-surface-container-lowest border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.2)]">
            <div className="px-5 py-3 border-b border-outline-variant/15 bg-surface-container-low flex items-center gap-2">
              <Icon name="account_tree" size={16} className="text-primary" />
              <h2 className="font-label text-sm font-bold uppercase tracking-widest text-on-surface">Model Composition</h2>
            </div>
            <div className="divide-y divide-outline-variant/10">
              {compositionStats.map((s) => (
                <div key={s.label} className="flex items-center justify-between px-5 py-2.5">
                  <span className="font-label text-xs uppercase tracking-widest text-on-surface-variant">{s.label}</span>
                  <span className="font-display font-bold text-xl text-on-surface">{s.value}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Activity */}
          <div className="bg-surface-container-lowest border border-outline-variant/15 shadow-[4px_4px_0px_0px_rgba(196,197,216,0.2)] flex-1">
            <div className="px-5 py-3 border-b border-outline-variant/15 bg-surface-container-low flex items-center gap-2">
              <Icon name="history" size={16} className="text-primary" />
              <h2 className="font-label text-sm font-bold uppercase tracking-widest text-on-surface">Activity</h2>
            </div>
            <div className="divide-y divide-outline-variant/10">
              {[
                { action: "Deployed",        time: stats.deployedStr,          user: model.industry },
                { action: "Events processed", time: `${stats.lastRunMins}m ago`, user: "System" },
                { action: "Rules evaluated",  time: "1h ago",                   user: "System" },
                { action: "Cache refreshed",  time: "2h ago",                   user: "System" },
              ].map((a, i) => (
                <div key={i} className="flex items-center gap-3 px-5 py-2.5">
                  <div className="w-1.5 h-1.5 rounded-full bg-primary/40 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="font-label text-xs text-on-surface uppercase tracking-wider">{a.action}</p>
                    <p className="font-label text-[9px] text-on-surface-variant uppercase tracking-widest capitalize">{a.user}</p>
                  </div>
                  <span className="font-mono text-[9px] text-on-surface-variant shrink-0">{a.time}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
