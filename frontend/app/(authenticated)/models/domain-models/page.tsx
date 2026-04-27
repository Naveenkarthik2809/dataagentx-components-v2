"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { DomainModelCard } from "@/components/domain-modeler/domain-model-card";
import { Pagination } from "@/components/ui/pagination";
import { SearchFilterBar, SelectFilter } from "@/components/ui/search-filter";
import { Icon } from "@/components/ui/icon";
import { useUrlState } from "@/hooks/use-url-state";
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
  const createModel = useDomainModelerStore((s) => s.create);
  const [creating, setCreating] = useState(false);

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
    setCreating(true);
    await createModel({
      name: "New Domain Model",
      description: "A new domain model. Click to configure.",
      industry: "healthcare",
      version: "1.0.0",
    });
    const latest = useDomainModelerStore.getState().data;
    const newModel = latest[latest.length - 1];
    setCreating(false);
    if (newModel) {
      router.push(`/models/domain-models/${newModel.id}`);
    }
  }, [createModel, router]);

  return (
    <div className="p-[var(--content-padding)]">
      {/* Page Header */}
      <header className="mb-12 max-w-5xl">
        <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface tracking-tight leading-none mb-4">
          Industry Domain Models
        </h1>
        <p className="text-lg text-on-surface-variant font-body max-w-2xl border-l-4 border-primary pl-4">
          Explore curated, production-ready data architectures and rule sets tailored for specific vertical markets.
        </p>
      </header>

      {/* Search & Filters */}
      <SearchFilterBar
        searchValue={urlState.search}
        onSearchChange={handleSearchChange}
        searchPlaceholder="Search domain models…"
        className="mb-8"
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

      {/* Card Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5 4xl:grid-cols-6 gap-8 mb-6">
        {paginatedModels.map((model) => (
          <DomainModelCard
            key={model.id}
            model={model}
            onOpen={() => router.push(`/models/domain-models/${model.id}`)}
            onEdit={() => router.push(`/models/domain-models/${model.id}`)}
          />
        ))}
      </div>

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
