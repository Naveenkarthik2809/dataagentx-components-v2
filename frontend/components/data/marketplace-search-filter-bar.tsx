"use client";

import {
  SearchFilterBar as BaseSearchFilterBar,
  SelectFilter,
} from "@/components/ui/search-filter";
import { useConnectorsStore } from "@/stores/connectors-store";

const CATEGORY_OPTIONS = [
  { label: "Database", value: "database" },
  { label: "Warehouse", value: "warehouse" },
  { label: "File", value: "file" },
  { label: "Streaming", value: "streaming" },
  { label: "SaaS", value: "saas" },
  { label: "API", value: "api" },
];

const STATUS_OPTIONS = [
  { label: "Available", value: "available" },
  { label: "Installed", value: "installed" },
  { label: "Deprecated", value: "deprecated" },
];

const SORT_OPTIONS = [
  { label: "Name A-Z", value: "nameAsc" },
  { label: "Name Z-A", value: "nameDesc" },
];

export function MarketplaceSearchFilterBar() {
  const searchQuery = useConnectorsStore((s) => s.searchQuery);
  const filters = useConnectorsStore((s) => s.filters);
  const sortBy = useConnectorsStore((s) => s.sortBy);
  const setSearchQuery = useConnectorsStore((s) => s.setSearchQuery);
  const setFilter = useConnectorsStore((s) => s.setFilter);
  const setSortBy = useConnectorsStore((s) => s.setSortBy);

  return (
    <BaseSearchFilterBar
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Search connectors..."
      className="mb-6"
    >
      <SelectFilter
        label="Category"
        value={filters.category === "all" ? "" : filters.category}
        options={CATEGORY_OPTIONS}
        onChange={(v) => setFilter("category", v || "all")}
      />
      <SelectFilter
        label="Status"
        value={filters.status === "all" ? "" : filters.status}
        options={STATUS_OPTIONS}
        onChange={(v) => setFilter("status", v || "all")}
      />
      <SelectFilter
        label="Sort By"
        value={sortBy}
        options={SORT_OPTIONS}
        onChange={(v) => setSortBy((v || "nameAsc") as typeof sortBy)}
      />
    </BaseSearchFilterBar>
  );
}
