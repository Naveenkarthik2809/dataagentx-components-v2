"use client";

import {
  SearchFilterBar as BaseSearchFilterBar,
  SelectFilter,
} from "@/components/ui/search-filter";
import { useToolsStore } from "@/stores/tools-store";

const TYPE_OPTIONS = [
  { label: "MCP", value: "mcp" },
  { label: "Function", value: "function" },
  { label: "API", value: "api" },
  { label: "Webhook", value: "webhook" },
];

const SORT_OPTIONS = [
  { label: "Newest First", value: "newest" },
  { label: "Name A-Z", value: "nameAsc" },
  { label: "Name Z-A", value: "nameDesc" },
];

export function ToolsSearchFilterBar() {
  const searchQuery = useToolsStore((s) => s.searchQuery);
  const filters = useToolsStore((s) => s.filters);
  const sortBy = useToolsStore((s) => s.sortBy);
  const setSearchQuery = useToolsStore((s) => s.setSearchQuery);
  const setFilter = useToolsStore((s) => s.setFilter);
  const setSortBy = useToolsStore((s) => s.setSortBy);

  return (
    <BaseSearchFilterBar
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Search tools..."
      className="mb-6"
    >
      <SelectFilter
        label="Type"
        value={filters.type === "all" ? "" : filters.type}
        options={TYPE_OPTIONS}
        onChange={(v) => setFilter("type", v || "all")}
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
