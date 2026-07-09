"use client";

import { useMemo } from "react";
import {
  SearchFilterBar as BaseSearchFilterBar,
  SelectFilter,
} from "@/components/ui/search-filter";
import { useDataSourcesStore } from "@/stores/data-sources-store";
import { useConnectorsStore } from "@/stores/connectors-store";

const STATUS_OPTIONS = [
  { label: "Healthy", value: "healthy" },
  { label: "Syncing", value: "syncing" },
  { label: "Failed", value: "failed" },
  { label: "Paused", value: "paused" },
];

const SORT_OPTIONS = [
  { label: "Newest First", value: "newest" },
  { label: "Name A-Z", value: "nameAsc" },
  { label: "Name Z-A", value: "nameDesc" },
  { label: "Most Records", value: "mostRecords" },
];

export function SourcesSearchFilterBar() {
  const searchQuery = useDataSourcesStore((s) => s.searchQuery);
  const filters = useDataSourcesStore((s) => s.filters);
  const sortBy = useDataSourcesStore((s) => s.sortBy);
  const setSearchQuery = useDataSourcesStore((s) => s.setSearchQuery);
  const setFilter = useDataSourcesStore((s) => s.setFilter);
  const setSortBy = useDataSourcesStore((s) => s.setSortBy);

  const connectors = useConnectorsStore((s) => s.data);
  const connectorTypeOptions = useMemo(
    () =>
      connectors.map((c) => ({ label: c.name, value: c.name })),
    [connectors],
  );

  return (
    <BaseSearchFilterBar
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Search sources..."
      className="mb-6"
    >
      <SelectFilter
        label="Status"
        value={filters.status === "all" ? "" : filters.status}
        options={STATUS_OPTIONS}
        onChange={(v) => setFilter("status", v || "all")}
      />
      <SelectFilter
        label="Connector Type"
        value={filters.connectorType === "all" ? "" : filters.connectorType}
        options={connectorTypeOptions}
        onChange={(v) => setFilter("connectorType", v || "all")}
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
