"use client";

import {
  SearchFilterBar as BaseSearchFilterBar,
  SelectFilter,
} from "@/components/ui/search-filter";
import { useRulesStore } from "@/stores/rules-store";

const STATUS_OPTIONS = [
  { label: "Active", value: "active" },
  { label: "Inactive", value: "inactive" },
  { label: "Draft", value: "draft" },
];

const TYPE_OPTIONS = [
  { label: "Validation", value: "validation" },
  { label: "Transformation", value: "transformation" },
  { label: "Routing", value: "routing" },
  { label: "Alerting", value: "alerting" },
  { label: "Compliance", value: "compliance" },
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
  { label: "Priority High→Low", value: "priorityHigh" },
];

export function RulesSearchFilterBar() {
  const searchQuery = useRulesStore((s) => s.searchQuery);
  const filters = useRulesStore((s) => s.filters);
  const sortBy = useRulesStore((s) => s.sortBy);
  const setSearchQuery = useRulesStore((s) => s.setSearchQuery);
  const setFilter = useRulesStore((s) => s.setFilter);
  const setSortBy = useRulesStore((s) => s.setSortBy);

  return (
    <BaseSearchFilterBar
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Search rules..."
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
