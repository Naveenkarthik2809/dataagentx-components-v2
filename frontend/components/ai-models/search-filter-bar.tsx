"use client";

import {
  SearchFilterBar as BaseSearchFilterBar,
  SelectFilter,
} from "@/components/ui/search-filter";
import { useAiModelsStore } from "@/stores/ai-models-store";

const STATUS_OPTIONS = [
  { label: "Available", value: "available" },
  { label: "Deployed", value: "deployed" },
  { label: "Deprecated", value: "deprecated" },
];

const TYPE_OPTIONS = [
  { label: "LLM", value: "llm" },
  { label: "Embedding", value: "embedding" },
  { label: "Vision", value: "vision" },
  { label: "Audio", value: "audio" },
  { label: "Multimodal", value: "multimodal" },
];

const PROVIDER_OPTIONS = [
  { label: "Alibaba", value: "Alibaba" },
  { label: "Anthropic", value: "Anthropic" },
  { label: "Cohere", value: "Cohere" },
  { label: "DeepSeek", value: "DeepSeek" },
  { label: "Google", value: "Google" },
  { label: "Meta", value: "Meta" },
  { label: "Mistral", value: "Mistral" },
  { label: "OpenAI", value: "OpenAI" },
  { label: "Voyage AI", value: "Voyage AI" },
];

const SORT_OPTIONS = [
  { label: "Newest First", value: "newest" },
  { label: "Name A-Z", value: "nameAsc" },
  { label: "Name Z-A", value: "nameDesc" },
  { label: "Lowest Cost", value: "lowestCost" },
  { label: "Lowest Latency", value: "lowestLatency" },
];

export function AiModelsSearchFilterBar() {
  const searchQuery = useAiModelsStore((s) => s.searchQuery);
  const filters = useAiModelsStore((s) => s.filters);
  const sortBy = useAiModelsStore((s) => s.sortBy);
  const setSearchQuery = useAiModelsStore((s) => s.setSearchQuery);
  const setFilter = useAiModelsStore((s) => s.setFilter);
  const setSortBy = useAiModelsStore((s) => s.setSortBy);

  return (
    <BaseSearchFilterBar
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Search models..."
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
        label="Provider"
        value={filters.provider === "all" ? "" : filters.provider}
        options={PROVIDER_OPTIONS}
        onChange={(v) => setFilter("provider", v || "all")}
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
