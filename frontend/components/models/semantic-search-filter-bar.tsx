"use client";

import {
  SearchFilterBar as BaseSearchFilterBar,
  SelectFilter,
} from "@/components/ui/search-filter";
import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";

const SORT_OPTIONS = [
  { label: "Name A-Z", value: "nameAsc" },
  { label: "Name Z-A", value: "nameDesc" },
];

export function SemanticSearchFilterBar() {
  const searchQuery = useSemanticArchitectStore((s) => s.searchQuery);
  const sortBy = useSemanticArchitectStore((s) => s.sortBy);
  const setSearchQuery = useSemanticArchitectStore((s) => s.setSearchQuery);
  const setSortBy = useSemanticArchitectStore((s) => s.setSortBy);

  return (
    <BaseSearchFilterBar
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Search models..."
      className="mb-6"
    >
      <SelectFilter
        label="Sort By"
        value={sortBy}
        options={SORT_OPTIONS}
        onChange={(v) => setSortBy((v || "nameAsc") as typeof sortBy)}
      />
    </BaseSearchFilterBar>
  );
}
