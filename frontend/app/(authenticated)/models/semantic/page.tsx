"use client";

import { useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { SemanticModelListingCard } from "@/components/semantic-architect/semantic-model-listing-card";
import { Pagination } from "@/components/ui/pagination";
import { SearchFilterBar, SelectFilter } from "@/components/ui/search-filter";
import { useUrlState } from "@/hooks/use-url-state";
import { useSemanticModelStore } from "@/stores/semantic-model-store";

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(12),
  search: z.string().default(""),
  status: z.string().default(""),
  sort: z.string().default("name"),
});

const statusOptions = [
  { label: "Active", value: "active" },
  { label: "Draft", value: "draft" },
  { label: "Deprecated", value: "deprecated" },
];

const sortOptions = [
  { label: "Name", value: "name" },
  { label: "Version", value: "version" },
  { label: "Entities", value: "entities" },
];

export default function SemanticModelsListingPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);
  const router = useRouter();
  const allModels = useSemanticModelStore((s) => s.data);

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

    if (urlState.status) {
      result = result.filter((m) => m.status === urlState.status);
    }

    result.sort((a, b) => {
      switch (urlState.sort) {
        case "version":
          return a.version.localeCompare(b.version);
        case "entities":
          return b.entityCount - a.entityCount;
        case "name":
        default:
          return a.name.localeCompare(b.name);
      }
    });

    return result;
  }, [allModels, urlState.search, urlState.status, urlState.sort]);

  const paginatedModels = useMemo(() => {
    const start = (urlState.page - 1) * urlState.pageSize;
    return filteredAndSorted.slice(start, start + urlState.pageSize);
  }, [filteredAndSorted, urlState.page, urlState.pageSize]);

  const handleSearchChange = useCallback(
    (search: string) => setUrlState({ search, page: 1 }),
    [setUrlState],
  );
  const handleStatusChange = useCallback(
    (status: string) => setUrlState({ status, page: 1 }),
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

  return (
    <div className="p-[var(--content-padding)]">
      {/* Page Header */}
      <header className="mb-12 max-w-5xl">
        <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface tracking-tight leading-none mb-4">
          Semantic Models
        </h1>
        <p className="text-lg text-on-surface-variant font-body max-w-2xl border-l-4 border-primary pl-4">
          Manage and deploy enterprise data schemas with full governance, metrics, and security controls.
        </p>
      </header>

      {/* Search & Filters */}
      <SearchFilterBar
        searchValue={urlState.search}
        onSearchChange={handleSearchChange}
        searchPlaceholder="Search semantic models…"
        className="mb-8"
      >
        <SelectFilter
          label="Status"
          value={urlState.status}
          options={statusOptions}
          onChange={handleStatusChange}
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
          <SemanticModelListingCard
            key={model.id}
            model={model}
            onOpen={() => router.push(`/models/semantic/${model.id}`)}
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
