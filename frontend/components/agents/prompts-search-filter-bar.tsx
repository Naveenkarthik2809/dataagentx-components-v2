"use client";

import {
  SearchFilterBar as BaseSearchFilterBar,
  SelectFilter,
} from "@/components/ui/search-filter";
import { usePromptsStore } from "@/stores/prompts-store";

const VERSION_OPTIONS = [
  { label: "1.0", value: "1.0" },
  { label: "2.0", value: "2.0" },
  { label: "3.0", value: "3.0" },
];

const SORT_OPTIONS = [
  { label: "Newest First", value: "newest" },
  { label: "Name A-Z", value: "nameAsc" },
  { label: "Name Z-A", value: "nameDesc" },
];

export function PromptsSearchFilterBar() {
  const searchQuery = usePromptsStore((s) => s.searchQuery);
  const filters = usePromptsStore((s) => s.filters);
  const sortBy = usePromptsStore((s) => s.sortBy);
  const setSearchQuery = usePromptsStore((s) => s.setSearchQuery);
  const setFilter = usePromptsStore((s) => s.setFilter);
  const setSortBy = usePromptsStore((s) => s.setSortBy);

  return (
    <BaseSearchFilterBar
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Search prompts..."
      className="mb-6"
    >
      <SelectFilter
        label="Version"
        value={filters.version === "all" ? "" : filters.version}
        options={VERSION_OPTIONS}
        onChange={(v) => setFilter("version", v || "all")}
      />
      <SelectFilter
        label="Sort By"
        value={sortBy}
        options={SORT_OPTIONS}
        onChange={(v) => setSortBy((v || "newest") as typeof sortBy)}
      />
    </BaseSearchFilterBar>
  );
}
