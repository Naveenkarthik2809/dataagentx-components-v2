"use client";

import {
  SearchFilterBar as BaseSearchFilterBar,
  SelectFilter,
} from "@/components/ui/search-filter";
import { useAgentsStore } from "@/stores/agents-store";

const STATUS_OPTIONS = [
  { label: "Active", value: "active" },
  { label: "Inactive", value: "inactive" },
  { label: "Error", value: "error" },
];

const MODEL_NAME_OPTIONS = [
  { label: "GPT-4o", value: "gpt-4o" },
  { label: "GPT-4o Mini", value: "gpt-4o-mini" },
  { label: "Claude 3.5 Sonnet", value: "claude-3.5-sonnet" },
  { label: "Claude 3 Haiku", value: "claude-3-haiku" },
  { label: "Llama 3.1 70B", value: "llama-3.1-70b" },
  { label: "Mistral Large", value: "mistral-large" },
];

const SORT_OPTIONS = [
  { label: "Name A-Z", value: "nameAsc" },
  { label: "Name Z-A", value: "nameDesc" },
  { label: "Most Runs", value: "mostRuns" },
  { label: "Highest Success Rate", value: "highestSuccessRate" },
];

export function AgentsSearchFilterBar() {
  const searchQuery = useAgentsStore((s) => s.searchQuery);
  const filters = useAgentsStore((s) => s.filters);
  const sortBy = useAgentsStore((s) => s.sortBy);
  const setSearchQuery = useAgentsStore((s) => s.setSearchQuery);
  const setFilter = useAgentsStore((s) => s.setFilter);
  const setSortBy = useAgentsStore((s) => s.setSortBy);

  return (
    <BaseSearchFilterBar
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Search agents..."
      className="mb-6"
    >
      <SelectFilter
        label="Status"
        value={filters.status === "all" ? "" : filters.status}
        options={STATUS_OPTIONS}
        onChange={(v) => setFilter("status", v || "all")}
      />
      <SelectFilter
        label="Model"
        value={filters.modelName === "all" ? "" : filters.modelName}
        options={MODEL_NAME_OPTIONS}
        onChange={(v) => setFilter("modelName", v || "all")}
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
