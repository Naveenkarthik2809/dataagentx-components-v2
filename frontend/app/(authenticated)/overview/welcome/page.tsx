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
    <div className="relative min-h-full overflow-hidden">
      {/* Page content */}
      <div className="relative z-10 p-[var(--content-padding)] max-w-6xl mx-auto">
        {/* ── Hero Section ── */}
        <div className="flex flex-col items-center justify-center pt-16 pb-12 gap-10">
          <div className="flex flex-col items-center gap-3">
            <span className="font-label text-[length:var(--text-label-lg)] text-brand dark:text-indigo-300 tracking-widest uppercase font-medium">
              Welcome back
            </span>
            <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface dark:text-white text-center leading-tight font-bold">
              What would you like to build?
            </h1>
          </div>

          {/* Natural-language input */}
          <div className="flex items-center w-full max-w-2xl bg-surface-container-lowest dark:bg-white/5 border border-outline dark:border-white/10 rounded-2xl shadow-card-hover dark:shadow-lg dark:backdrop-blur-sm focus-within:border-brand dark:focus-within:border-indigo-400/50 focus-within:shadow-[0_8px_30px_rgba(99,102,241,0.1)] dark:focus-within:shadow-[0_8px_30px_rgba(99,102,241,0.15)] transition-all">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Describe your data pipeline, agent, or workflow…"
              className="flex-1 min-w-0 bg-transparent py-4 pl-6 pr-2 font-body text-[length:var(--text-body-lg)] text-on-surface dark:text-white placeholder:text-on-surface-variant/60 dark:placeholder:text-white/40 focus:outline-none"
            />
            <div className="pr-2 py-2 shrink-0">
              <button
                type="button"
                onClick={handleSubmit}
                aria-label="Submit"
                className="p-3 bg-brand dark:bg-indigo-500 text-white rounded-xl transition-all hover:bg-brand-dark dark:hover:bg-indigo-400 hover:-translate-y-0.5 hover:shadow-[0_4px_12px_rgba(99,102,241,0.3)] dark:hover:shadow-[0_4px_12px_rgba(99,102,241,0.4)] active:scale-95"
              >
                <Icon name="arrow_forward" size={22} />
              </button>
            </div>
          </div>

          {/* Popular blueprints */}
          <div className="flex flex-col items-center gap-4 w-full max-w-2xl">
            <span className="font-label text-[length:var(--text-label-md)] text-on-surface-variant dark:text-white/50 uppercase tracking-widest">
              Popular Blueprints
            </span>
            <div className="flex flex-wrap justify-center gap-2.5">
              {popularBlueprints.map((bp) => (
                <button
                  key={bp}
                  type="button"
                  onClick={() => setQuery(bp)}
                  className="px-4 py-2 bg-surface-container-low dark:bg-white/5 border border-outline-variant dark:border-white/10 rounded-full font-label text-[length:var(--text-body-sm)] text-on-surface-variant dark:text-white/70 hover:bg-brand-muted dark:hover:bg-indigo-500/15 hover:text-brand dark:hover:text-indigo-300 hover:border-brand/30 dark:hover:border-indigo-400/30 transition-all hover:-translate-y-0.5"
                >
                  {bp}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* ── Quick Actions ── */}
        <div className="mt-10 mb-10">
          <h2 className="font-headline text-[length:var(--text-headline-md)] font-semibold text-on-surface dark:text-white mb-6">
            Quick Actions
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {quickActions.map((action) => (
              <a
                key={action.label}
                href={action.href}
                className="group flex flex-col items-center gap-3.5 p-6 bg-surface-container-lowest dark:bg-white/5 border border-outline-variant dark:border-white/10 rounded-2xl shadow-card dark:shadow-none hover:shadow-card-hover dark:hover:shadow-[0_4px_20px_rgba(99,102,241,0.15)] hover:-translate-y-1 hover:border-brand/20 dark:hover:border-indigo-400/30 transition-all"
              >
                <span className="flex items-center justify-center w-14 h-14 bg-brand-muted dark:bg-indigo-500/15 text-brand dark:text-indigo-300 rounded-2xl transition-all group-hover:scale-110 group-hover:bg-brand dark:group-hover:bg-indigo-500 group-hover:text-white group-hover:shadow-[0_4px_16px_rgba(99,102,241,0.25)] dark:group-hover:shadow-[0_4px_16px_rgba(99,102,241,0.3)]">
                  <Icon name={action.icon} size={28} />
                </span>
                <span className="font-label text-[length:var(--text-body-sm)] text-on-surface dark:text-white/80 text-center leading-snug font-medium">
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
                <Icon name="history" size={18} className="text-on-surface-variant dark:text-white/50" />
                <h2 className="font-headline text-[length:var(--text-title-md)] font-semibold text-on-surface dark:text-white">
                  Recent Activity
                </h2>
              </div>
              <button
                type="button"
                onClick={() => router.push("/overview/dashboard")}
                className="font-label text-[length:var(--text-label-md)] text-accent dark:text-indigo-300 hover:text-on-surface dark:hover:text-white transition-colors flex items-center gap-1"
              >
                View all
                <Icon name="arrow_forward" size={14} />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {recentActivities.map((activity) => (
                <article
                  key={activity.id}
                  className="group bg-surface-container-lowest dark:bg-white/5 border border-outline-variant dark:border-white/10 rounded-2xl shadow-card dark:shadow-none hover:shadow-card-hover dark:hover:shadow-[0_4px_20px_rgba(99,102,241,0.1)] transition-all flex flex-col justify-between p-4"
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2">
                        <span className="flex items-center justify-center w-8 h-8 bg-surface-container-high dark:bg-indigo-500/15 rounded-lg">
                          <Icon name={activity.icon} size={18} className="text-brand dark:text-indigo-300" />
                        </span>
                        <span className="px-2 py-0.5 font-label text-[length:var(--text-label-sm)] rounded-full bg-brand-subtle dark:bg-white/10 text-brand dark:text-white/60">
                          {activity.tag}
                        </span>
                      </div>
                      <StatusBadge status={activity.status} />
                    </div>

                    <div className="flex flex-col gap-1">
                      <h3 className="font-headline text-[length:var(--text-body-md)] font-medium text-on-surface dark:text-white leading-snug">
                        {activity.title}
                      </h3>
                      <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant dark:text-white/50 leading-relaxed line-clamp-2">
                        {activity.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between mt-4 pt-3 border-t border-outline-variant dark:border-white/10">
                    <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant dark:text-white/40">
                      {activity.updatedAt}
                    </span>
                    <button
                      type="button"
                      onClick={() => router.push(activity.href)}
                      className="flex items-center gap-1 px-3 py-1.5 bg-brand dark:bg-indigo-500 text-white font-label text-[length:var(--text-label-md)] font-medium rounded-lg hover:bg-brand-dark dark:hover:bg-indigo-400 transition-colors"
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
    </div>
  );
}
