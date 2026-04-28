"use client";

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { Icon } from "@/components/ui/icon";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";

const popularBlueprints = [
  "Build a customer 360 pipeline",
  "Set up real-time event streaming",
  "Create a data quality dashboard",
  "Deploy an anomaly detection agent",
  "Generate compliance reports",
  "Design a semantic data model",
];

interface RecentActivity {
  id: string;
  type: "pipeline" | "semantic-model" | "domain-model";
  title: string;
  description: string;
  icon: string;
  status: StatusType;
  updatedAt: string;
  href: string;
  tag: string;
}

const recentActivities: RecentActivity[] = [
  {
    id: "pipe-001",
    type: "pipeline",
    title: "Customer 360 Ingestion",
    description:
      "Real-time CDC pipeline syncing customer events from PostgreSQL to the unified data lake.",
    icon: "hub",
    status: "running",
    updatedAt: "2 hours ago",
    href: "/pipelines/dashboard",
    tag: "Pipeline",
  },
  {
    id: "sem-001",
    type: "semantic-model",
    title: "Revenue Analytics Model",
    description:
      "Semantic layer mapping revenue metrics, subscription tiers, and churn indicators.",
    icon: "schema",
    status: "healthy",
    updatedAt: "5 hours ago",
    href: "/models/semantic",
    tag: "Semantic Model",
  },
  {
    id: "dom-001",
    type: "domain-model",
    title: "E-Commerce Product Catalog",
    description:
      "Domain model defining product entities, categories, pricing rules, and inventory relationships.",
    icon: "category",
    status: "syncing",
    updatedAt: "1 day ago",
    href: "/models/domain-models",
    tag: "Domain Model",
  },
];

const quickActions = [
  { label: "Create Pipeline", icon: "add_circle", href: "/pipelines/builder", color: "bg-primary text-on-primary" },
  { label: "Add Source", icon: "database", href: "/data/connections", color: "bg-secondary text-on-primary" },
  { label: "Add Semantic Model", icon: "schema", href: "/models/semantic/builder", color: "bg-tertiary-container text-on-primary" },
  { label: "Add Domain Model", icon: "category", href: "/models/domain-models", color: "bg-primary-container text-on-primary-container" },
  { label: "Deploy Agent", icon: "smart_toy", href: "/agents/builder", color: "bg-primary text-on-primary" },
  { label: "View Reports", icon: "assessment", href: "/reports/explorer", color: "bg-secondary text-on-primary" },
];

const tagColors: Record<string, string> = {
  Pipeline: "bg-primary text-on-primary",
  "Semantic Model": "bg-tertiary-container text-on-primary",
  "Domain Model": "bg-secondary text-on-primary",
};

export default function WelcomePage() {
  const [query, setQuery] = useState("");
  const router = useRouter();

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
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />

      {/* ── Hero Section ── */}
      <div className="flex flex-col items-center justify-center min-h-[50vh] gap-10">
        <div className="flex flex-col items-center gap-3">
          <span className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-on-surface-variant">
            Welcome back
          </span>
          <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface text-center leading-tight">
            What would you like to build?
          </h1>
        </div>

        {/* Natural-language input */}
        <div className="flex items-center w-full max-w-2xl bg-surface-container-lowest border-b-2 border-outline shadow-brutalist focus-within:border-primary transition-colors">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Describe your data pipeline, agent, or workflow…"
            className="flex-1 min-w-0 bg-transparent py-4 pl-4 pr-2 font-headline text-[length:var(--text-headline-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none"
          />
          <div className="flex items-center gap-2 pr-2 shrink-0">
            <kbd className="hidden sm:inline-block px-2 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
              Enter
            </kbd>
            <button
              type="button"
              onClick={handleSubmit}
              aria-label="Submit"
              className="p-2 bg-primary text-on-primary transition-transform hover:-translate-y-0.5"
            >
              <Icon name="arrow_forward" size={20} />
            </button>
          </div>
        </div>

        {/* Popular blueprints */}
        <div className="flex flex-col items-center gap-4 w-full max-w-2xl">
          <span className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-on-surface-variant">
            Popular Blueprints
          </span>
          <div className="flex flex-wrap justify-center gap-2">
            {popularBlueprints.map((bp) => (
              <button
                key={bp}
                type="button"
                onClick={() => setQuery(bp)}
                className="px-3 py-1.5 bg-surface-container-high font-label text-[length:var(--text-label-md)] text-on-surface-variant hover:bg-primary hover:text-on-primary transition-colors"
              >
                {bp}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── Quick Actions ── */}
      <div className="mt-12 mb-8 max-w-5xl mx-auto">
        <h2 className="border-l-4 border-primary pl-3 py-2 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
          Quick Actions
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {quickActions.map((action) => (
            <a
              key={action.label}
              href={action.href}
              className="group flex flex-col items-center gap-3 p-5 bg-surface-container-lowest border border-outline-variant shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 hover:shadow-none transition-all"
            >
              <span className={`flex items-center justify-center w-11 h-11 ${action.color} transition-transform group-hover:scale-110`}>
                <Icon name={action.icon} size={24} />
              </span>
              <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface text-center leading-snug">
                {action.label}
              </span>
            </a>
          ))}
        </div>
      </div>

      {/* ── Recent Activity Section ── */}
      <div className="mt-12 mb-8 max-w-5xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <Icon
              name="history"
              size={20}
              className="text-on-surface-variant"
            />
            <h2 className="font-headline text-[length:var(--text-title-md)] text-on-surface">
              Recent Activity
            </h2>
          </div>
          <button
            type="button"
            onClick={() => router.push("/overview/dashboard")}
            className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-primary hover:text-on-surface transition-colors flex items-center gap-1"
          >
            View all
            <Icon name="arrow_forward" size={16} />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {recentActivities.map((activity) => (
            <article
              key={activity.id}
              className="group bg-surface-container-lowest border border-outline-variant shadow-brutalist flex flex-col justify-between p-5 transition-all hover:-translate-y-0.5 hover:translate-x-0.5 hover:shadow-none"
            >
              {/* Card header */}
              <div className="flex flex-col gap-4">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="flex items-center justify-center w-9 h-9 bg-surface-container-high">
                      <Icon
                        name={activity.icon}
                        size={20}
                        className="text-primary"
                      />
                    </span>
                    <span
                      className={`px-2 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest ${tagColors[activity.tag] ?? "bg-surface-container-high text-on-surface-variant"}`}
                    >
                      {activity.tag}
                    </span>
                  </div>
                  <StatusBadge status={activity.status} />
                </div>

                <div className="flex flex-col gap-1.5">
                  <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface leading-snug">
                    {activity.title}
                  </h3>
                  <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant leading-relaxed line-clamp-2">
                    {activity.description}
                  </p>
                </div>
              </div>

              {/* Card footer */}
              <div className="flex items-center justify-between mt-5 pt-4 border-t border-outline-variant">
                <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                  {activity.updatedAt}
                </span>
                <button
                  type="button"
                  onClick={() => router.push(activity.href)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-transform hover:-translate-y-0.5 active:translate-y-0"
                >
                  Open
                  <Icon name="arrow_forward" size={14} />
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
