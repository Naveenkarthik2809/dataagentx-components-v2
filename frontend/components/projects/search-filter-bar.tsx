"use client";

import {
  SearchFilterBar as BaseSearchFilterBar,
  SelectFilter,
} from "@/components/ui/search-filter";
import { useProjectsStore } from "@/stores/projects-store";

const STATUS_OPTIONS = [
  { label: "Active", value: "Active" },
  { label: "Draft", value: "Draft" },
  { label: "Archived", value: "Archived" },
];

const OWNER_OPTIONS = [
  { label: "Alex Admin", value: "Alex Admin" },
  { label: "Finance Ops", value: "Finance Ops" },
  { label: "Supply Chain", value: "Supply Chain" },
  { label: "Clinical Data Team", value: "Clinical Data Team" },
  { label: "SecOps", value: "SecOps" },
];

const ENVIRONMENT_OPTIONS = [
  { label: "DEV", value: "DEV" },
  { label: "STAGING", value: "STAGING" },
  { label: "PROD", value: "PROD" },
];

const SORT_OPTIONS = [
  { label: "Last Updated", value: "lastUpdated" },
  { label: "Name A-Z", value: "nameAsc" },
  { label: "Name Z-A", value: "nameDesc" },
  { label: "Most Resources", value: "mostResources" },
];

export function ProjectsSearchFilterBar() {
  const searchQuery = useProjectsStore((s) => s.searchQuery);
  const filters = useProjectsStore((s) => s.filters);
  const sortBy = useProjectsStore((s) => s.sortBy);
  const setSearchQuery = useProjectsStore((s) => s.setSearchQuery);
  const setFilter = useProjectsStore((s) => s.setFilter);
  const setSortBy = useProjectsStore((s) => s.setSortBy);

  return (
    <BaseSearchFilterBar
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Search projects..."
      className="mb-6"
    >
      <SelectFilter
        label="Status"
        value={filters.status === "all" ? "" : filters.status}
        options={STATUS_OPTIONS}
        onChange={(v) => setFilter("status", v || "all")}
      />
      <SelectFilter
        label="Owner"
        value={filters.owner === "all" ? "" : filters.owner}
        options={OWNER_OPTIONS}
        onChange={(v) => setFilter("owner", v || "all")}
      />
      <SelectFilter
        label="Environment"
        value={filters.environment === "all" ? "" : filters.environment}
        options={ENVIRONMENT_OPTIONS}
        onChange={(v) => setFilter("environment", v || "all")}
      />
      <SelectFilter
        label="Sort By"
        value={sortBy}
        options={SORT_OPTIONS}
        onChange={(v) => setSortBy((v || "lastUpdated") as typeof sortBy)}
      />
    </BaseSearchFilterBar>
  );
}
