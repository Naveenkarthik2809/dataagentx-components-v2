"use client";

import {
  SearchFilterBar as BaseSearchFilterBar,
  SelectFilter,
} from "@/components/ui/search-filter";
import { useDataObjectsStore } from "@/stores/data-objects-store";

const TYPE_OPTIONS = [
  { label: "Table", value: "table" },
  { label: "View", value: "view" },
  { label: "Materialized View", value: "materialized_view" },
  { label: "Stream", value: "stream" },
];

const SOURCE_OPTIONS = [
  { label: "PostgreSQL Main", value: "PostgreSQL_Main" },
  { label: "Snowflake Analytics", value: "Snowflake_Analytics" },
  { label: "BigQuery Prod", value: "BigQuery_Prod" },
  { label: "MySQL Staging", value: "MySQL_Staging" },
];

const SORT_OPTIONS = [
  { label: "Newest First", value: "newest" },
  { label: "Name A-Z", value: "nameAsc" },
  { label: "Name Z-A", value: "nameDesc" },
  { label: "Most Rows", value: "mostRows" },
  { label: "Most Fields", value: "mostFields" },
];

export function DataObjectsSearchFilterBar() {
  const searchQuery = useDataObjectsStore((s) => s.searchQuery);
  const filters = useDataObjectsStore((s) => s.filters);
  const sortBy = useDataObjectsStore((s) => s.sortBy);
  const setSearchQuery = useDataObjectsStore((s) => s.setSearchQuery);
  const setFilter = useDataObjectsStore((s) => s.setFilter);
  const setSortBy = useDataObjectsStore((s) => s.setSortBy);

  return (
    <BaseSearchFilterBar
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Search data objects..."
      className="mb-6"
    >
      <SelectFilter
        label="Type"
        value={filters.type === "all" ? "" : filters.type}
        options={TYPE_OPTIONS}
        onChange={(v) => setFilter("type", v || "all")}
      />
      <SelectFilter
        label="Source"
        value={filters.source === "all" ? "" : filters.source}
        options={SOURCE_OPTIONS}
        onChange={(v) => setFilter("source", v || "all")}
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
