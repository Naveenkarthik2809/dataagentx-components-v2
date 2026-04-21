"use client";

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { Icon } from "@/components/ui/icon";

const popularBlueprints = [
  "Build a customer 360 pipeline",
  "Set up real-time event streaming",
  "Create a data quality dashboard",
  "Deploy an anomaly detection agent",
  "Generate compliance reports",
  "Design a semantic data model",
];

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

      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-10">
        {/* Headline */}
        <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface text-center">
          What would you like to build?
        </h1>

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
    </div>
  );
}
