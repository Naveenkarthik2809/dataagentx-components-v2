"use client";

import { useMemo } from "react";
import Link from "next/link";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { PermissionGate } from "@/components/ui/permission-gate";
import { Icon } from "@/components/ui/icon";
import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";
import { FeaturedModelCard } from "@/components/semantic-architect/featured-model-card";
import { ModelCardGrid } from "@/components/semantic-architect/model-card-grid";
import { ActivityFeed } from "@/components/semantic-architect/activity-feed";
import { SemanticSearchFilterBar } from "@/components/models/semantic-search-filter-bar";

export default function SemanticArchitectDashboardPage() {
  const featuredModel = useSemanticArchitectStore((s) => s.featuredModel);
  const models = useSemanticArchitectStore((s) => s.models);
  const activityFeed = useSemanticArchitectStore((s) => s.activityFeed);
  const searchQuery = useSemanticArchitectStore((s) => s.searchQuery);
  const sortBy = useSemanticArchitectStore((s) => s.sortBy);
  const draftSavedAt = useSemanticArchitectStore((s) => s.draftSavedAt);

  const filteredSortedModels = useMemo(() => {
    let result = [...models];

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter((m) => m.name.toLowerCase().includes(q));
    }

    result.sort((a, b) => {
      switch (sortBy) {
        case "nameAsc":
          return a.name.localeCompare(b.name);
        case "nameDesc":
          return b.name.localeCompare(a.name);
        default:
          return 0;
      }
    });

    return result;
  }, [models, searchQuery, sortBy]);

  return (
    <PermissionGate resource="models.semantic" action="view">
      <div className="p-[var(--content-padding)]">
        <BreadcrumbNav />

        <div className="flex items-start justify-between mb-8">
          <div>
            <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface">
              Data Model Management
            </h1>
            <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mt-1">
              Manage and deploy enterprise data schemas
            </p>
          </div>

          <PermissionGate resource="models.semantic" action="create">
            <Link
              href="/models/semantic/builder"
              className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist hover:opacity-90 transition-opacity"
            >
              <Icon name="add" size={18} />
              Create New Model
            </Link>
          </PermissionGate>
        </div>

        {/* Draft indicator */}
        {draftSavedAt && (
          <div className="mb-4 flex items-center gap-2 bg-primary/10 border-l-4 border-primary px-4 py-3">
            <Icon name="edit_note" size={18} className="text-primary" />
            <span className="font-label text-[length:var(--text-label-sm)] text-on-surface">
              You have an unsaved draft — last saved {new Date(draftSavedAt).toLocaleString()}
            </span>
            <Link href="/models/semantic/builder"
              className="ml-auto font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-primary hover:underline">
              CONTINUE EDITING →
            </Link>
          </div>
        )}

        <section className="mb-8">
          <FeaturedModelCard model={featuredModel} />
        </section>

        <section className="mb-8">
          <SemanticSearchFilterBar />
          {filteredSortedModels.length > 0 ? (
            <ModelCardGrid models={filteredSortedModels} />
          ) : (
            <p className="text-on-surface-variant text-center py-8">
              No models match the current criteria.
            </p>
          )}
        </section>

        <section>
          <h2 className="font-headline text-[length:var(--text-title-md)] text-on-surface mb-4">
            Recent Activity
          </h2>
          <ActivityFeed entries={activityFeed} />
        </section>
      </div>
    </PermissionGate>
  );
}
