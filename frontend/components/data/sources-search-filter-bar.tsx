"use client";

import {
  SearchFilterBar as BaseSearchFilterBar,
  SelectFilter,
} from "@/components/ui/search-filter";
import { useDataSourcesStore } from "@/stores/data-sources-store";

const STATUS_OPTIONS = [
  { label: "Healthy", value: "healthy" },
  { label: "Syncing", value: "syncing" },
  { label: "Failed", value: "failed" },
  { label: "Paused", value: "paused" },
];

const CONNECTOR_TYPE_OPTIONS = [
  { label: "PostgreSQL", value: "PostgreSQL" },
  { label: "MySQL", value: "MySQL" },
  { label: "Snowflake", value: "Snowflake" },
  { label: "BigQuery", value: "BigQuery" },
  { label: "S3", value: "S3" },
  { label: "Kafka", value: "Kafka" },
  { label: "MongoDB", value: "MongoDB" },
  { label: "Redshift", value: "Redshift" },
  { label: "Salesforce", value: "Salesforce" },
  { label: "HubSpot", value: "HubSpot" },
];

const OWNER_OPTIONS = [
  { label: "alice@dataagentx.io", value: "alice@dataagentx.io" },
  { label: "bob@dataagentx.io", value: "bob@dataagentx.io" },
  { label: "carol@dataagentx.io", value: "carol@dataagentx.io" },
  { label: "dave@dataagentx.io", value: "dave@dataagentx.io" },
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
        options={CONNECTOR_TYPE_OPTIONS}
        onChange={(v) => setFilter("connectorType", v || "all")}
      />
      <SelectFilter
        label="Owner"
        value={filters.owner === "all" ? "" : filters.owner}
        options={OWNER_OPTIONS}
        onChange={(v) => setFilter("owner", v || "all")}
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
