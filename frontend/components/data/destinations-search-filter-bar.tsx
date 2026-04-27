"use client";

import {
  SearchFilterBar as BaseSearchFilterBar,
  SelectFilter,
} from "@/components/ui/search-filter";
import { useDestinationsStore } from "@/stores/destinations-store";

const STATUS_OPTIONS = [
  { label: "Active", value: "active" },
  { label: "Inactive", value: "inactive" },
  { label: "Error", value: "error" },
];

const TYPE_OPTIONS = [
  { label: "Snowflake", value: "Snowflake" },
  { label: "BigQuery", value: "BigQuery" },
  { label: "Redshift", value: "Redshift" },
  { label: "S3", value: "S3" },
  { label: "Azure Blob", value: "Azure Blob" },
  { label: "GCS", value: "GCS" },
  { label: "PostgreSQL", value: "PostgreSQL" },
  { label: "Databricks", value: "Databricks" },
  { label: "Elasticsearch", value: "Elasticsearch" },
  { label: "ClickHouse", value: "ClickHouse" },
];

const OWNER_OPTIONS = [
  { label: "alice@dataagentx.io", value: "alice@dataagentx.io" },
  { label: "bob@dataagentx.io", value: "bob@dataagentx.io" },
  { label: "carol@dataagentx.io", value: "carol@dataagentx.io" },
];

const SORT_OPTIONS = [
  { label: "Newest First", value: "newest" },
  { label: "Name A-Z", value: "nameAsc" },
  { label: "Name Z-A", value: "nameDesc" },
  { label: "Most Records Written", value: "mostRecordsWritten" },
];

export function DestinationsSearchFilterBar() {
  const searchQuery = useDestinationsStore((s) => s.searchQuery);
  const filters = useDestinationsStore((s) => s.filters);
  const sortBy = useDestinationsStore((s) => s.sortBy);
  const setSearchQuery = useDestinationsStore((s) => s.setSearchQuery);
  const setFilter = useDestinationsStore((s) => s.setFilter);
  const setSortBy = useDestinationsStore((s) => s.setSortBy);

  return (
    <BaseSearchFilterBar
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Search destinations..."
      className="mb-6"
    >
      <SelectFilter
        label="Status"
        value={filters.status === "all" ? "" : filters.status}
        options={STATUS_OPTIONS}
        onChange={(v) => setFilter("status", v || "all")}
      />
      <SelectFilter
        label="Type"
        value={filters.type === "all" ? "" : filters.type}
        options={TYPE_OPTIONS}
        onChange={(v) => setFilter("type", v || "all")}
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
