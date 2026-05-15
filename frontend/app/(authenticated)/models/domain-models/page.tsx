"use client";

import { useCallback, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { DomainModelCard } from "@/components/domain-modeler/domain-model-card";
import { Pagination } from "@/components/ui/pagination";
import { SearchFilterBar, SelectFilter } from "@/components/ui/search-filter";
import { Icon } from "@/components/ui/icon";
import { useUrlState } from "@/hooks/use-url-state";
import { useModelCreationStore } from "@/stores/model-creation-store";
import { useDomainModelerStore } from "@/stores/domain-modeler-store";

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(12),
  search: z.string().default(""),
  category: z.string().default(""),
  sort: z.string().default("name"),
});

const industryOptions = [
  { label: "Healthcare", value: "healthcare" },
  { label: "Insurance", value: "insurance" },
  { label: "Manufacturing", value: "manufacturing" },
  { label: "Retail", value: "retail" },
  { label: "Finance", value: "finance" },
  { label: "Logistics", value: "logistics" },
  { label: "Energy", value: "energy" },
  { label: "Telecommunications", value: "telecommunications" },
];

const sortOptions = [
  { label: "Name", value: "name" },
  { label: "Version", value: "version" },
  { label: "Entities", value: "entities" },
];

export default function DomainModelsListingPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);
  const router = useRouter();
  const allModels = useDomainModelerStore((s) => s.data);
  const fetchModels = useDomainModelerStore((s) => s.fetch);

  useEffect(() => {
    fetchModels();
  }, [fetchModels]);

  // Draft state
  const draftActive = useModelCreationStore((s) => s.active);
  const draftSavedAt = useModelCreationStore((s) => s.draftSavedAt);
  const draftModelName = useModelCreationStore((s) => s.modelName);
  const draftStep = useModelCreationStore((s) => s.currentStep);
  const draftDeployed = useModelCreationStore((s) => s.deployed);

  const draftMode = useModelCreationStore((s) => s.mode);
  const draftModelId = useModelCreationStore((s) => s.modelId);

  const stepHrefs = draftMode === "edit" && draftModelId
    ? [
        `/models/domain-models/entities?mode=edit&id=${draftModelId}`,
        `/models/domain-models/events?mode=edit&id=${draftModelId}`,
        `/models/domain-models/actions?mode=edit&id=${draftModelId}`,
      ]
    : [
        "/models/domain-models/entities?mode=new",
        "/models/domain-models/events?mode=new",
        "/models/domain-models/actions?mode=new",
      ];

  const filteredAndSorted = useMemo(() => {
    let result = [...allModels];

    if (urlState.search) {
      const q = urlState.search.toLowerCase();
      result = result.filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          m.description.toLowerCase().includes(q),
      );
    }

    if (urlState.category) {
      result = result.filter((m) => m.industry === urlState.category);
    }

    result.sort((a, b) => {
      switch (urlState.sort) {
        case "version":
          return a.version.localeCompare(b.version);
        case "entities":
          return b.entities.length - a.entities.length;
        case "name":
        default:
          return a.name.localeCompare(b.name);
      }
    });

    return result;
  }, [allModels, urlState.search, urlState.category, urlState.sort]);

  const paginatedModels = useMemo(() => {
    const start = (urlState.page - 1) * urlState.pageSize;
    return filteredAndSorted.slice(start, start + urlState.pageSize);
  }, [filteredAndSorted, urlState.page, urlState.pageSize]);

  const handleSearchChange = useCallback(
    (search: string) => setUrlState({ search, page: 1 }),
    [setUrlState],
  );
  const handleCategoryChange = useCallback(
    (category: string) => setUrlState({ category, page: 1 }),
    [setUrlState],
  );
  const handleSortChange = useCallback(
    (sort: string) => setUrlState({ sort, page: 1 }),
    [setUrlState],
  );
  const handlePageChange = useCallback(
    (page: number) => setUrlState({ page }),
    [setUrlState],
  );
  const handlePageSizeChange = useCallback(
    (pageSize: number) => setUrlState({ pageSize, page: 1 }),
    [setUrlState],
  );

  const handleNewModel = useCallback(async () => {
    // Reset creation store for fresh start
    useModelCreationStore.getState().reset();
    router.push("/models/domain-models/entities?mode=new");
  }, [router]);

  return (
    <div className="p-[var(--content-padding)]">
      {/* Draft continuation banner */}
      {draftActive && !draftDeployed && draftSavedAt && (
        <div className="mb-4 flex items-center gap-3 bg-primary/10 border-l-4 border-primary px-4 py-3">
          <Icon name="edit_note" size={20} className="text-primary shrink-0" />
          <div className="flex-1">
            <span className="font-label text-[length:var(--text-label-sm)] text-on-surface">
              You have an unsaved draft — <span className="font-bold">{draftModelName}</span> · Last saved {new Date(draftSavedAt).toLocaleString()}
            </span>
          </div>
          <button
            type="button"
            onClick={() => router.push(stepHrefs[draftStep - 1])}
            className="px-4 py-2 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest shrink-0"
          >
            Continue Draft
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <SearchFilterBar
        searchValue={urlState.search}
        onSearchChange={handleSearchChange}
        searchPlaceholder="Search domain models…"
        className="mb-4"
      >
        <SelectFilter
          label="Industry"
          value={urlState.category}
          options={industryOptions}
          onChange={handleCategoryChange}
        />
        <SelectFilter
          label="Sort"
          value={urlState.sort}
          options={sortOptions}
          onChange={handleSortChange}
        />
      </SearchFilterBar>

      {/* Empty State */}
      {filteredAndSorted.length === 0 && (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <Icon name="account_tree" size={48} className="text-on-surface-variant/40 mb-4" />
          <h3 className="text-lg font-medium text-on-surface mb-2">No domain models found</h3>
          <p className="text-sm text-on-surface-variant max-w-md">
            {urlState.search || urlState.category
              ? "No models match your current filters. Try adjusting your search or filter criteria."
              : "Get started by creating your first domain model."}
          </p>
        </div>
      )}

      {/* Card Grid */}
      {filteredAndSorted.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5 4xl:grid-cols-6 gap-4 mb-4">
          {paginatedModels.map((model) => (
            <DomainModelCard
              key={model.id}
              model={model}
              onOpen={() => router.push(`/models/domain-models/${model.id}`)}
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      <Pagination
        page={urlState.page}
        pageSize={urlState.pageSize}
        totalCount={filteredAndSorted.length}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
      />
    </div>
  );
}
