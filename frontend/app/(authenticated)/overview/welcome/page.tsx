"use client";

import { useState, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { useRecentActivityStore } from "@/stores/recent-activity-store";

const popularBlueprints = [
  "Build a customer 360 pipeline",
  "Set up real-time event streaming",
  "Create a data quality dashboard",
  "Deploy an anomaly detection agent",
  "Generate compliance reports",
  "Design a semantic data model",
];

const quickActions = [
  { label: "Create Pipeline", icon: "add_circle", href: "/pipelines/builder" },
  { label: "Add Connection", icon: "database", href: "/data/connections" },
  { label: "Add Semantic Model", icon: "schema", href: "/models/semantic/builder" },
  { label: "Add Domain Model", icon: "category", href: "/models/domain-models" },
  { label: "Deploy Agent", icon: "smart_toy", href: "/agents/builder" },
  { label: "View Reports", icon: "assessment", href: "/reports/explorer" },
];

const tagColors: Record<string, string> = {
  Pipeline: "bg-brand-subtle text-brand",
  "Semantic Model": "bg-brand-subtle text-brand",
  "Domain Model": "bg-brand-subtle text-brand",
};

export default function WelcomePage() {
  const [query, setQuery] = useState("");
  const router = useRouter();

  const recentActivities = useRecentActivityStore((s) => s.data);
  const fetchRecentActivity = useRecentActivityStore((s) => s.fetch);

  useEffect(() => {
    fetchRecentActivity();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSubmit = useCallback(() => {
    if (query.trim()) {
      router.push("/overview/dashboard");
    }
  }, [query, router]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter") handleSubmit();
    },
    [handleSubmit],
  );

  return (
    <div className="p-[var(--content-padding)] max-w-6xl mx-auto">
      {/* ── Hero Section ── */}
      <div className="flex flex-col items-center justify-center pt-16 pb-12 gap-10">
        <div className="flex flex-col items-center gap-3">
          <span className="font-label text-[length:var(--text-label-lg)] text-brand tracking-widest uppercase font-medium">
            Welcome back
          </span>
          <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface text-center leading-tight font-bold">
            What would you like to build?
          </h1>
        </div>

        {/* Natural-language input */}
        <div className="flex items-center w-full max-w-2xl bg-surface-container-lowest border border-outline rounded-2xl shadow-card-hover focus-within:border-brand focus-within:shadow-[0_8px_30px_rgba(124,58,237,0.1)] transition-all">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Describe your data pipeline, agent, or workflow…"
            className="flex-1 min-w-0 bg-transparent py-4 pl-6 pr-2 font-body text-[length:var(--text-body-lg)] text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none"
          />
          <div className="pr-3 shrink-0">
            <button
              type="button"
              onClick={handleSubmit}
              aria-label="Submit"
              className="p-3 bg-brand text-white rounded-xl transition-all hover:bg-brand-dark hover:-translate-y-0.5 hover:shadow-[0_4px_12px_rgba(124,58,237,0.3)] active:scale-95"
            >
              <Icon name="arrow_forward" size={22} />
            </button>
          </div>
        </div>

        {/* Popular blueprints */}
        <div className="flex flex-col items-center gap-4 w-full max-w-2xl">
          <span className="font-label text-[length:var(--text-label-md)] text-on-surface-variant uppercase tracking-widest">
            Popular Blueprints
          </span>
          <div className="flex flex-wrap justify-center gap-2.5">
            {popularBlueprints.map((bp) => (
              <button
                key={bp}
                type="button"
                onClick={() => setQuery(bp)}
                className="px-4 py-2 bg-surface-container-low border border-outline-variant rounded-full font-label text-[length:var(--text-body-sm)] text-on-surface-variant hover:bg-brand-muted hover:text-brand hover:border-brand/30 transition-all hover:-translate-y-0.5"
              >
                {bp}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── Quick Actions ── */}
      <div className="mt-10 mb-10">
        <h2 className="font-headline text-[length:var(--text-headline-md)] font-semibold text-on-surface mb-6">
          Quick Actions
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {quickActions.map((action) => (
            <a
              key={action.label}
              href={action.href}
              className="group flex flex-col items-center gap-3.5 p-6 bg-surface-container-lowest border border-outline-variant rounded-2xl shadow-card hover:shadow-card-hover hover:-translate-y-1 hover:border-brand/20 transition-all"
            >
              <span className="flex items-center justify-center w-14 h-14 bg-brand-muted text-brand rounded-2xl transition-all group-hover:scale-110 group-hover:bg-brand group-hover:text-white group-hover:shadow-[0_4px_16px_rgba(124,58,237,0.25)]">
                <Icon name={action.icon} size={28} />
              </span>
              <span className="font-label text-[length:var(--text-body-sm)] text-on-surface text-center leading-snug font-medium">
                {action.label}
              </span>
            </a>
          ))}
        </div>
      </div>

      {/* ── Recent Activity ── */}
      {recentActivities.length > 0 && (
        <div className="mt-8 mb-8">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Icon name="history" size={18} className="text-on-surface-variant" />
              <h2 className="font-headline text-[length:var(--text-title-md)] font-semibold text-on-surface">
                Recent Activity
              </h2>
            </div>
            <button
              type="button"
              onClick={() => router.push("/overview/dashboard")}
              className="font-label text-[length:var(--text-label-md)] text-accent hover:text-on-surface transition-colors flex items-center gap-1"
            >
              View all
              <Icon name="arrow_forward" size={14} />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {recentActivities.map((activity) => (
              <article
                key={activity.id}
                className="group bg-surface-container-lowest border border-outline-variant rounded-2xl shadow-card hover:shadow-card-hover transition-all flex flex-col justify-between p-4"
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2">
                      <span className="flex items-center justify-center w-8 h-8 bg-surface-container-high rounded-lg">
                        <Icon name={activity.icon} size={18} className="text-brand" />
                      </span>
                      <span
                        className={`px-2 py-0.5 font-label text-[length:var(--text-label-sm)] rounded-full ${tagColors[activity.tag] ?? "bg-surface-container-high text-on-surface-variant"}`}
                      >
                        {activity.tag}
                      </span>
                    </div>
                    <StatusBadge status={activity.status} />
                  </div>

                  <div className="flex flex-col gap-1">
                    <h3 className="font-headline text-[length:var(--text-body-md)] font-medium text-on-surface leading-snug">
                      {activity.title}
                    </h3>
                    <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant leading-relaxed line-clamp-2">
                      {activity.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between mt-4 pt-3 border-t border-outline-variant">
                  <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                    {activity.updatedAt}
                  </span>
                  <button
                    type="button"
                    onClick={() => router.push(activity.href)}
                    className="flex items-center gap-1 px-3 py-1.5 bg-brand text-white font-label text-[length:var(--text-label-md)] font-medium rounded-lg hover:bg-brand-dark transition-colors"
                  >
                    Open
                    <Icon name="arrow_forward" size={14} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
