"use client";

import React, { useEffect, useRef, useState, useMemo, useCallback } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { usePipelineNodeTypesStore, type NodeTypeDefinition } from "@/stores/pipeline-node-types-store";
import type { NodeCategory, NodeCardMeta } from "@/lib/pipeline-workspace/types";

const MIN_WIDTH = 320;
const MAX_WIDTH = 720;

/** Category accent colors for icons and headers */
const categoryColors: Record<string, string> = {
  "source-target": "text-blue-600",
  "bridge": "text-blue-600",
  "input-output": "text-blue-600",
  "transform": "text-teal-600",
  "prepare": "text-teal-600",
  "join-parse": "text-purple-600",
  "logic": "text-blue-700",
  "rules": "text-orange-600",
  "ddl-transaction": "text-blue-700",
  "action": "text-pink-700",
  "report": "text-orange-600",
  "semantic-models": "text-indigo-600",
  "domain-models": "text-teal-800",
  "custom": "text-pink-700",
  "load": "text-blue-700",
};

/** Hex accent colors matching the canvas node icon strip (single source of truth) */
const categoryAccentHex: Record<string, string> = {
  "source-target": "#1e88e5",
  "bridge": "#1e88e5",
  "input-output": "#1e88e5",
  "transform": "#00897b",
  "prepare": "#00897b",
  "join-parse": "#7b1fa2",
  "logic": "#1565c0",
  "rules": "#f57c00",
  "ddl-transaction": "#0277bd",
  "action": "#c2185b",
  "report": "#e65100",
  "semantic-models": "#7c4dff",
  "domain-models": "#00695c",
  "custom": "#c2185b",
  "load": "#0277bd",
};

const categoryIcons: Record<string, string> = {
  "source-target": "swap_horiz",
  "bridge": "swap_horiz",
  "input-output": "swap_horiz",
  "transform": "transform",
  "prepare": "cleaning_services",
  "join-parse": "merge_type",
  "logic": "account_tree",
  "rules": "rule",
  "ddl-transaction": "table_chart",
  "action": "play_circle",
  "report": "bar_chart",
  "semantic-models": "schema",
  "domain-models": "hub",
  "custom": "code",
  "load": "cloud_download",
};

/** Category display labels */
const categoryLabels: Record<string, string> = {
  "source-target": "Bridge",
  "bridge": "Bridge",
  "input-output": "Input/Output",
  "transform": "Transform",
  "prepare": "Prepare",
  "join-parse": "Join & Parse",
  "logic": "Logic",
  "rules": "Rules",
  "ddl-transaction": "DDL & Transaction",
  "action": "Action",
  "report": "Report",
  "semantic-models": "Semantic Models",
  "domain-models": "Domain Models",
  "custom": "Custom",
  "load": "Load",
};

/**
 * Converts flat NodeTypeDefinition[] from the store into grouped NodeCategory[]
 * for rendering in the sidebar.
 */
function groupNodeTypesByCategory(nodeTypes: NodeTypeDefinition[]): NodeCategory[] {
  const categoryMap = new Map<string, NodeCardMeta[]>();

  for (const nt of nodeTypes) {
    if (nt.isActive === false) continue;

    const card: NodeCardMeta = {
      nodeType: nt.nodeType,
      label: nt.label,
      description: nt.description ?? "",
      icon: nt.icon ?? "code",
      defaultConfig: nt.defaultConfig,
    };

    const existing = categoryMap.get(nt.category);
    if (existing) {
      existing.push(card);
    } else {
      categoryMap.set(nt.category, [card]);
    }
  }

  // Sort cards within each category by sortOrder (preserved via original array order)
  const categories: NodeCategory[] = [];
  for (const [categoryId, cards] of categoryMap) {
    categories.push({
      id: categoryId,
      label: categoryLabels[categoryId] ?? categoryId,
      cards,
    });
  }

  return categories;
}

/**
 * AddNodeSidebar — Slide-out panel on the left side of the canvas.
 * Triggered by `addNodeSidebarOpen` from the workspace store.
 * Displays searchable, collapsible categories of node cards in a 2-column grid.
 *
 * Node type data is fetched from the backend via pipeline-node-types-store
 * and cached after first load.
 */
export function AddNodeSidebar() {
  const addNodeSidebarOpen = useWorkspaceStore((s) => s.addNodeSidebarOpen);
  const addNodeSearchQuery = useWorkspaceStore((s) => s.addNodeSearchQuery);
  const toggleAddNodeSidebar = useWorkspaceStore((s) => s.toggleAddNodeSidebar);
  const setAddNodeSearchQuery = useWorkspaceStore((s) => s.setAddNodeSearchQuery);
  const addNode = useWorkspaceStore((s) => s.addNode);

  // Pipeline node types from backend store
  const nodeTypes = usePipelineNodeTypesStore((s) => s.nodeTypes);
  const nodeTypesLoading = usePipelineNodeTypesStore((s) => s.loading);
  const nodeTypesError = usePipelineNodeTypesStore((s) => s.error);
  const fetchNodeTypes = usePipelineNodeTypesStore((s) => s.fetchNodeTypes);
  const getConfigSchema = usePipelineNodeTypesStore((s) => s.getConfigSchema);

  const sidebarRef = useRef<HTMLDivElement>(null);
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());
  const [sidebarWidth, setSidebarWidth] = useState(420);

  // Fetch node types from backend when sidebar opens
  useEffect(() => {
    if (addNodeSidebarOpen) {
      fetchNodeTypes();
    }
  }, [addNodeSidebarOpen, fetchNodeTypes]);

  // Group fetched node types into categories
  const nodeCategories = useMemo(() => groupNodeTypesByCategory(nodeTypes), [nodeTypes]);

  // Resize logic
  const handleResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = sidebarWidth;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const delta = moveEvent.clientX - startX;
      const newWidth = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, startWidth + delta));
      setSidebarWidth(newWidth);
    };

    const handleMouseUp = () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
  }, [sidebarWidth]);

  // Click-outside detection
  useEffect(() => {
    if (!addNodeSidebarOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (
        sidebarRef.current &&
        !sidebarRef.current.contains(event.target as Node)
      ) {
        toggleAddNodeSidebar();
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [addNodeSidebarOpen, toggleAddNodeSidebar]);

  // Client-side filter on fetched node types based on search query
  const { filteredCategories, matchingCategoryIds } = useMemo(() => {
    const query = addNodeSearchQuery.toLowerCase().trim();

    if (!query) {
      return { filteredCategories: nodeCategories, matchingCategoryIds: new Set<string>() };
    }

    const matchingIds = new Set<string>();
    const filtered: NodeCategory[] = [];

    for (const category of nodeCategories) {
      const matchingCards = category.cards.filter(
        (card) =>
          card.label.toLowerCase().includes(query) ||
          card.description.toLowerCase().includes(query)
      );

      if (matchingCards.length > 0) {
        matchingIds.add(category.id);
        filtered.push({ ...category, cards: matchingCards });
      }
    }

    return { filteredCategories: filtered, matchingCategoryIds: matchingIds };
  }, [nodeCategories, addNodeSearchQuery]);

  // Auto-expand ALL matching categories on search; collapse all when search is cleared
  useEffect(() => {
    if (addNodeSearchQuery.trim()) {
      setExpandedCategories(new Set(matchingCategoryIds));
    } else {
      setExpandedCategories(new Set());
    }
  }, [addNodeSearchQuery, matchingCategoryIds]);

  function toggleCategory(categoryId: string) {
    setExpandedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(categoryId)) {
        next.delete(categoryId);
      } else {
        next.add(categoryId);
      }
      return next;
    });
  }

  function handleCardClick(card: NodeCardMeta) {
    // Split qualified node_type (e.g. "ddl:create-table") into canvas type + subtype
    const parts = card.nodeType.split(":");
    const canvasType = parts[0];
    const subtype = parts.length > 1 ? parts.slice(1).join(":") : undefined;

    // Merge subtype into defaultConfig if present
    const config = subtype
      ? { ...card.defaultConfig, subtype }
      : card.defaultConfig;

    addNode(canvasType as Parameters<typeof addNode>[0], { x: 300, y: 200 }, card.label, config);
    // Pre-fetch config schema for the selected node type (for config sidebar)
    // Use qualified key for transform-pipeline nodes with transformType
    let schemaKey = card.nodeType;
    if (canvasType === "transform-pipeline" && card.defaultConfig?.transformType) {
      schemaKey = `transform-pipeline:${card.defaultConfig.transformType}`;
    } else if (canvasType === "custom" && !subtype && card.label) {
      const kebab = card.label.replace(/([a-z])([A-Z])/g, "$1-$2").replace(/\s+/g, "-").toLowerCase();
      schemaKey = `custom:${kebab}`;
    } else if (canvasType === "rules" && !subtype && card.label) {
      const kebab = card.label.replace(/([a-z])([A-Z])/g, "$1-$2").replace(/\s+/g, "-").toLowerCase();
      schemaKey = `rules:${kebab}`;
    }
    getConfigSchema(schemaKey);
    toggleAddNodeSidebar();
  }

  function isCardHighlighted(card: NodeCardMeta): boolean {
    const query = addNodeSearchQuery.toLowerCase().trim();
    if (!query) return false;
    return (
      card.label.toLowerCase().includes(query) ||
      card.description.toLowerCase().includes(query)
    );
  }

  return (
    <div
      ref={sidebarRef}
      className={`absolute left-3 top-[64px] bottom-3 z-50 bg-surface-container-lowest/95 backdrop-blur-sm border border-outline/40 rounded-2xl shadow-lg flex flex-col transition-transform duration-300 ease-in-out overflow-hidden ${
        addNodeSidebarOpen ? "translate-x-0" : "-translate-x-[calc(100%+24px)]"
      }`}
      style={{ width: `${sidebarWidth}px`, maxWidth: "50vw" }}
      aria-label="Add Node Sidebar"
    >
      {/* Resize handle — right edge, visible on hover */}
      <div
        className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize opacity-0 hover:opacity-100 hover:bg-primary/30 active:opacity-100 active:bg-primary/50 z-10 transition-opacity rounded-r-2xl"
        onMouseDown={handleResizeStart}
      />
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-gray-700">
        <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
          Add Node
        </h2>
        <button
          onClick={toggleAddNodeSidebar}
          className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500 dark:text-gray-400"
          aria-label="Close sidebar"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="h-5 w-5"
            viewBox="0 0 20 20"
            fill="currentColor"
          >
            <path
              fillRule="evenodd"
              d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
              clipRule="evenodd"
            />
          </svg>
        </button>
      </div>

      {/* Search Input */}
      <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-700">
        <div className="relative">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400"
            viewBox="0 0 20 20"
            fill="currentColor"
          >
            <path
              fillRule="evenodd"
              d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z"
              clipRule="evenodd"
            />
          </svg>
          <input
            type="text"
            placeholder="Search nodes..."
            value={addNodeSearchQuery}
            onChange={(e) => setAddNodeSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto px-2 py-2">
        {/* Loading state */}
        {nodeTypesLoading && (
          <div className="px-4 py-8 text-center text-sm text-gray-500 dark:text-gray-400">
            <div className="animate-spin inline-block w-5 h-5 border-2 border-gray-300 border-t-blue-500 rounded-full mb-2" />
            <p>Loading node types...</p>
          </div>
        )}

        {/* Error state */}
        {!nodeTypesLoading && nodeTypesError && (
          <div className="px-4 py-8 text-center text-sm text-red-500 dark:text-red-400">
            <p>Failed to load node types</p>
            <button
              onClick={() => fetchNodeTypes()}
              className="mt-2 text-xs text-blue-500 hover:text-blue-600 underline"
            >
              Retry
            </button>
          </div>
        )}

        {/* Empty state (no results from search) */}
        {!nodeTypesLoading && !nodeTypesError && filteredCategories.length === 0 && (
          <div className="px-4 py-8 text-center text-sm text-gray-500 dark:text-gray-400">
            No nodes match your search
          </div>
        )}

        {/* Categories */}
        {!nodeTypesLoading && !nodeTypesError && filteredCategories.map((category) => (
          <div key={category.id} className="mb-1">
            {/* Category Header */}
            <button
              onClick={() => toggleCategory(category.id)}
              className="w-full flex items-center justify-between px-2 py-2 text-xs font-medium text-gray-600 dark:text-gray-300 uppercase tracking-wide hover:bg-gray-50 dark:hover:bg-gray-800 rounded"
            >
              <span className="flex items-center gap-2">
                <Icon name={categoryIcons[category.id] ?? "folder"} size={16} className={categoryColors[category.id] ?? "text-gray-500"} />
                {category.label}
              </span>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className={`h-4 w-4 text-gray-400 transition-transform duration-200 ${
                  expandedCategories.has(category.id) ? "rotate-180" : ""
                }`}
                viewBox="0 0 20 20"
                fill="currentColor"
              >
                <path
                  fillRule="evenodd"
                  d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z"
                  clipRule="evenodd"
                />
              </svg>
            </button>

            {/* Cards Grid */}
            {expandedCategories.has(category.id) && (
              <div className="grid grid-cols-2 gap-2 px-1 pb-2">
                {category.cards.map((card, idx) => (
                  <button
                    key={`${card.nodeType}-${card.label}-${idx}`}
                    onClick={() => handleCardClick(card)}
                    className={`flex items-stretch rounded-lg border text-left transition-colors duration-150 overflow-hidden ${
                      isCardHighlighted(card)
                        ? "border-blue-400 bg-blue-50 dark:bg-blue-900/20 dark:border-blue-500"
                        : "border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:border-gray-300 dark:hover:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-750"
                    }`}
                  >
                    {/* Icon strip — matches canvas node style */}
                    <div
                      className="flex items-center justify-center w-10 min-w-[40px] rounded-l-lg"
                      style={{ background: categoryAccentHex[category.id] ?? "#6b7280" }}
                    >
                      <Icon name={card.icon} size={20} className="text-white" />
                    </div>
                    {/* Label area */}
                    <div className="flex flex-col justify-center py-2.5 px-2.5 min-w-0 flex-1">
                      <span className="text-xs font-medium text-gray-900 dark:text-gray-100 leading-tight truncate">
                        {card.label}
                      </span>
                      <span className="text-[10px] text-gray-500 dark:text-gray-400 mt-0.5 line-clamp-2 leading-tight">
                        {card.description}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
