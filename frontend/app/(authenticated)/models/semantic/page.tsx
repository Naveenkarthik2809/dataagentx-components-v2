"use client";

import { useCallback, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { SemanticModelListingCard } from "@/components/semantic-architect/semantic-model-listing-card";
import { Icon } from "@/components/ui/icon";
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
  const fetchModels = useSemanticModelStore((s) => s.fetch);

  useEffect(() => {
    fetchModels();
  }, [fetchModels]);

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
      {/* Search & Filters */}
      <SearchFilterBar
        searchValue={urlState.search}
        onSearchChange={handleSearchChange}
        searchPlaceholder="Search semantic models…"
        className="mb-4"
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

      {/* Empty State */}
      {filteredAndSorted.length === 0 && (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <Icon name="schema" size={48} className="text-on-surface-variant/40 mb-4" />
          <h3 className="text-lg font-medium text-on-surface mb-2">No semantic models found</h3>
          <p className="text-sm text-on-surface-variant max-w-md">
            {urlState.search || urlState.status
              ? "No models match your current filters. Try adjusting your search or filter criteria."
              : "Get started by creating your first semantic model."}
          </p>
        </div>
      )}

      {/* Card Grid */}
      {filteredAndSorted.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5 4xl:grid-cols-6 gap-4 mb-4">
          {paginatedModels.map((model) => (
            <SemanticModelListingCard
              key={model.id}
              model={model}
              onOpen={() => router.push(`/models/semantic/${model.id}`)}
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
