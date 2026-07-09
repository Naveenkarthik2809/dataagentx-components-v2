"use client";

import { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { navigationItems } from "@/lib/navigation";
import { useWorkspaceSetupStore } from "@/stores/workspace-store";
import { useAgentsStore } from "@/stores/agents-store";
import { useAiModelsStore } from "@/stores/ai-models-store";
import { usePipelinesStore } from "@/stores/pipelines-store";
import { useDomainModelerStore } from "@/stores/domain-modeler-store";

interface SearchResult {
  id: string;
  label: string;
  category: string;
  icon: string;
  href: string;
}

interface SearchBarProps {
  className?: string;
}

export function SearchBar({ className = "" }: SearchBarProps) {
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  // Pull data from stores
  const workspaces = useWorkspaceSetupStore((s) => s.workspaces ?? []);
  const agents = useAgentsStore((s) => (Array.isArray(s.data) ? s.data : []));
  const aiModels = useAiModelsStore((s) => (Array.isArray(s.data) ? s.data : []));
  const pipelines = usePipelinesStore((s) => (Array.isArray(s.data) ? s.data : []));
  const domainModels = useDomainModelerStore((s) => (Array.isArray(s.data) ? s.data : []));

  // Build searchable index
  const allResults = useMemo<SearchResult[]>(() => {
    const results: SearchResult[] = [];

    // Navigation items (menus + submenus)
    for (const nav of navigationItems) {
      results.push({
        id: `nav-${nav.href}`,
        label: nav.label,
        category: "Menu",
        icon: nav.icon,
        href: nav.href,
      });
      if (nav.children) {
        for (const child of nav.children) {
          results.push({
            id: `nav-child-${child.href}`,
            label: `${nav.label} › ${child.label}`,
            category: "Menu",
            icon: nav.icon,
            href: child.href,
          });
        }
      }
    }

    // Workspaces
    for (const ws of workspaces) {
      results.push({
        id: `ws-${ws.id}`,
        label: ws.name,
        category: "Workspace",
        icon: "folder_special",
        href: `/projects/${ws.id}`,
      });
    }

    // Pipelines
    for (const p of pipelines) {
      results.push({
        id: `pipeline-${p.id}`,
        label: p.name,
        category: "Pipeline",
        icon: "hub",
        href: "/pipelines/dashboard",
      });
    }

    // Agents
    for (const a of agents) {
      results.push({
        id: `agent-${a.id}`,
        label: a.name,
        category: "Agent",
        icon: "smart_toy",
        href: "/agents/library",
      });
    }

    // AI Models
    for (const m of aiModels) {
      results.push({
        id: `aimodel-${m.id}`,
        label: `${m.name} (${m.provider})`,
        category: "AI Model",
        icon: "model_training",
        href: "/ai-models/registry",
      });
    }

    // Domain Models
    for (const dm of domainModels) {
      results.push({
        id: `domain-${dm.id}`,
        label: dm.name,
        category: "Domain Model",
        icon: "category",
        href: "/models/domain-models",
      });
    }

    // Workspace resources (pipelines, agents, semantic models, domain models inside workspaces)
    for (const ws of workspaces) {
      for (const r of ws.resources.pipelines) {
        results.push({
          id: `ws-res-p-${ws.id}-${r.id}`,
          label: `${r.name}`,
          category: `Pipeline · ${ws.name}`,
          icon: "hub",
          href: `/projects/${ws.id}`,
        });
      }
      for (const r of ws.resources.agents) {
        results.push({
          id: `ws-res-a-${ws.id}-${r.id}`,
          label: `${r.name}`,
          category: `Agent · ${ws.name}`,
          icon: "smart_toy",
          href: `/projects/${ws.id}`,
        });
      }
      for (const r of ws.resources.semanticModels) {
        results.push({
          id: `ws-res-sm-${ws.id}-${r.id}`,
          label: `${r.name}`,
          category: `Semantic Model · ${ws.name}`,
          icon: "schema",
          href: `/projects/${ws.id}`,
        });
      }
      for (const r of ws.resources.domainModels) {
        results.push({
          id: `ws-res-dm-${ws.id}-${r.id}`,
          label: `${r.name}`,
          category: `Domain Model · ${ws.name}`,
          icon: "category",
          href: `/projects/${ws.id}`,
        });
      }
    }

    return results;
  }, [workspaces, agents, aiModels, pipelines, domainModels]);

  // Filter results based on query
  const filtered = useMemo(() => {
    if (!query.trim()) return [];
    const q = query.toLowerCase();
    return allResults
      .filter(
        (r) =>
          r.label.toLowerCase().includes(q) ||
          r.category.toLowerCase().includes(q),
      )
      .slice(0, 12);
  }, [query, allResults]);

  const showDropdown = focused && query.trim().length > 0;

  const handleSelect = useCallback(
    (result: SearchResult) => {
      router.push(result.href);
      setQuery("");
      setFocused(false);
      setSelectedIndex(-1);
      inputRef.current?.blur();
    },
    [router],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (!showDropdown) return;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          prev < filtered.length - 1 ? prev + 1 : 0,
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          prev > 0 ? prev - 1 : filtered.length - 1,
        );
      } else if (e.key === "Enter" && selectedIndex >= 0) {
        e.preventDefault();
        handleSelect(filtered[selectedIndex]);
      } else if (e.key === "Escape") {
        setFocused(false);
        setSelectedIndex(-1);
        inputRef.current?.blur();
      }
    },
    [showDropdown, filtered, selectedIndex, handleSelect],
  );

  // Reset selection when query changes
  useEffect(() => {
    setSelectedIndex(-1);
  }, [query]);

  // Scroll selected item into view
  useEffect(() => {
    if (selectedIndex >= 0 && resultsRef.current) {
      const items = resultsRef.current.querySelectorAll("[data-search-item]");
      items[selectedIndex]?.scrollIntoView({ block: "nearest" });
    }
  }, [selectedIndex]);

  return (
    <div
      className={`hidden lg:block min-w-[320px] max-w-[480px] w-full relative ${className}`.trim()}
    >
      <div className="relative">
        <Icon
          name="search"
          size={18}
          className="absolute left-2 top-1/2 -translate-y-1/2 text-on-surface-variant"
        />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => setFocused(true)}
          onKeyDown={handleKeyDown}
          placeholder="Search…"
          className={`pl-8 pr-3 py-1.5 w-full bg-surface-container-low dark:bg-[rgba(0,0,0,0.72)] rounded-lg text-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none transition-colors border ${
            focused ? "border-primary" : "border-outline-variant/50"
          }`}
        />
      </div>

      {/* Results dropdown */}
      {showDropdown && (
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 z-40"
            onClick={() => {
              setFocused(false);
              setSelectedIndex(-1);
            }}
          />
          <div
            ref={resultsRef}
            className="absolute left-0 right-0 top-full mt-1 z-50 bg-surface-container dark:bg-[rgba(0,0,0,0.72)] rounded-lg shadow-card max-h-80 overflow-y-auto backdrop-blur-[20px]"
          >
            {filtered.length === 0 ? (
              <div className="px-4 py-6 text-center text-sm text-on-surface-variant">
                No results for &ldquo;{query}&rdquo;
              </div>
            ) : (
              filtered.map((result, idx) => (
                <button
                  key={result.id}
                  data-search-item
                  onClick={() => handleSelect(result)}
                  className={`flex items-center gap-3 w-full px-3 py-2.5 text-left transition-colors ${
                    idx === selectedIndex
                      ? "bg-surface-dim"
                      : "hover:bg-surface-dim"
                  }`}
                >
                  <Icon
                    name={result.icon}
                    size={18}
                    className="text-on-surface-variant shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm text-on-surface truncate">
                      {result.label}
                    </div>
                    <div className="text-xs text-on-surface-variant truncate">
                      {result.category}
                    </div>
                  </div>
                  <Icon
                    name="arrow_forward"
                    size={14}
                    className="text-on-surface-variant/50 shrink-0"
                  />
                </button>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}
