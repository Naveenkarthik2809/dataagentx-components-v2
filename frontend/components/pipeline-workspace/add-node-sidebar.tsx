"use client";

import React, { useEffect, useRef, useState, useMemo, useCallback } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { usePipelineNodeTypesStore, type NodeTypeDefinition } from "@/stores/pipeline-node-types-store";
import type { NodeCategory, NodeCardMeta } from "@/lib/pipeline-workspace/types";

const MIN_WIDTH = 320;
const MAX_WIDTH = 520;

/** Category accent colors — theme tokens only */
const categoryColors: Record<string, string> = {
  "source-target": "text-accent",
  "transform": "text-tertiary",
  "prepare": "text-secondary",
  "join-parse": "text-secondary",
  "logic": "text-accent",
  "rules": "text-on-surface-variant",
  "ddl-transaction": "text-on-surface-variant",
  "action": "text-tertiary",
  "report": "text-on-surface-variant",
  "semantic-models": "text-accent",
  "domain-models": "text-error",
  "custom": "text-secondary",
};

const categoryIcons: Record<string, string> = {
  "source-target": "swap_horiz",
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
};

const categoryLabels: Record<string, string> = {
  "source-target": "Source & Target",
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
};

function groupNodeTypesByCategory(nodeTypes: NodeTypeDefinition[]): NodeCategory[] {
  const categoryMap = new Map<string, NodeCardMeta[]>();

  for (const nt of nodeTypes) {
    if (!nt.isActive) continue;
    const card: NodeCardMeta = {
      nodeType: nt.baseType,
      label: nt.label,
      description: nt.description ?? "",
      icon: nt.icon ?? "code",
      defaultConfig: nt.defaultConfig,
    };
    const existing = categoryMap.get(nt.category);
    if (existing) existing.push(card);
    else categoryMap.set(nt.category, [card]);
  }

  const categories: NodeCategory[] = [];
  for (const [categoryId, cards] of categoryMap) {
    categories.push({ id: categoryId, label: categoryLabels[categoryId] ?? categoryId, cards });
  }
  return categories;
}

/**
 * AddNodeSidebar — Floating panel overlaying the canvas from the left.
 * Rounded corners, shadow, theme tokens only.
 */
export function AddNodeSidebar() {
  const addNodeSidebarOpen = useWorkspaceStore((s) => s.addNodeSidebarOpen);
  const addNodeSearchQuery = useWorkspaceStore((s) => s.addNodeSearchQuery);
  const toggleAddNodeSidebar = useWorkspaceStore((s) => s.toggleAddNodeSidebar);
  const setAddNodeSearchQuery = useWorkspaceStore((s) => s.setAddNodeSearchQuery);
  const addNode = useWorkspaceStore((s) => s.addNode);

  const nodeTypes = usePipelineNodeTypesStore((s) => s.nodeTypes);
  const nodeTypesLoading = usePipelineNodeTypesStore((s) => s.loading);
  const nodeTypesError = usePipelineNodeTypesStore((s) => s.error);
  const fetchNodeTypes = usePipelineNodeTypesStore((s) => s.fetchNodeTypes);
  const getConfigSchema = usePipelineNodeTypesStore((s) => s.getConfigSchema);

  const sidebarRef = useRef<HTMLDivElement>(null);
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());
  const [sidebarWidth, setSidebarWidth] = useState(380);

  useEffect(() => {
    if (addNodeSidebarOpen) fetchNodeTypes();
  }, [addNodeSidebarOpen, fetchNodeTypes]);

  const nodeCategories = useMemo(() => groupNodeTypesByCategory(nodeTypes), [nodeTypes]);

  const handleResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = sidebarWidth;
    const handleMouseMove = (moveEvent: MouseEvent) => {
      const delta = moveEvent.clientX - startX;
      setSidebarWidth(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, startWidth + delta)));
    };
    const handleMouseUp = () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };
    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
  }, [sidebarWidth]);

  useEffect(() => {
    if (!addNodeSidebarOpen) return;
    function handleClickOutside(event: MouseEvent) {
      if (sidebarRef.current && !sidebarRef.current.contains(event.target as Node)) {
        toggleAddNodeSidebar();
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [addNodeSidebarOpen, toggleAddNodeSidebar]);

  const { filteredCategories, matchingCategoryIds } = useMemo(() => {
    const query = addNodeSearchQuery.toLowerCase().trim();
    if (!query) return { filteredCategories: nodeCategories, matchingCategoryIds: new Set<string>() };
    const matchingIds = new Set<string>();
    const filtered: NodeCategory[] = [];
    for (const category of nodeCategories) {
      const matchingCards = category.cards.filter(
        (card) => card.label.toLowerCase().includes(query) || card.description.toLowerCase().includes(query)
      );
      if (matchingCards.length > 0) {
        matchingIds.add(category.id);
        filtered.push({ ...category, cards: matchingCards });
      }
    }
    return { filteredCategories: filtered, matchingCategoryIds: matchingIds };
  }, [nodeCategories, addNodeSearchQuery]);

  useEffect(() => {
    if (addNodeSearchQuery.trim()) setExpandedCategories(new Set(matchingCategoryIds));
    else setExpandedCategories(new Set());
  }, [addNodeSearchQuery, matchingCategoryIds]);

  function toggleCategory(categoryId: string) {
    setExpandedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(categoryId)) next.delete(categoryId);
      else next.add(categoryId);
      return next;
    });
  }

  function handleCardClick(card: NodeCardMeta) {
    addNode(card.nodeType as Parameters<typeof addNode>[0], { x: 300, y: 200 }, card.label, card.defaultConfig);
    getConfigSchema(card.nodeType);
    toggleAddNodeSidebar();
  }

  function isCardHighlighted(card: NodeCardMeta): boolean {
    const query = addNodeSearchQuery.toLowerCase().trim();
    if (!query) return false;
    return card.label.toLowerCase().includes(query) || card.description.toLowerCase().includes(query);
  }

  return (
    <div
      ref={sidebarRef}
      className={`absolute left-3 bottom-3 z-50 bg-surface border border-outline/40 rounded-xl shadow-lg flex flex-col transition-all duration-300 ease-in-out ${
        addNodeSidebarOpen ? "opacity-100 translate-x-0" : "opacity-0 -translate-x-4 pointer-events-none"
      }`}
      style={{ width: `${sidebarWidth}px`, top: "120px" }}
      aria-label="Add Node Sidebar"
    >
      {/* Resize handle */}
      <div
        className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-primary/20 active:bg-primary/30 z-10 rounded-r-xl"
        onMouseDown={handleResizeStart}
      />

      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-outline/30">
        <h2 className="text-sm font-semibold text-on-surface">Add Node</h2>
        <button
          onClick={toggleAddNodeSidebar}
          className="p-1 rounded-md text-on-surface-variant/60 hover:text-on-surface hover:bg-surface-container-low transition-colors"
          aria-label="Close sidebar"
        >
          <Icon name="close" size={16} />
        </button>
      </div>

      {/* Search */}
      <div className="px-3 py-2.5 border-b border-outline/30">
        <div className="relative">
          <Icon name="search" size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant/50" />
          <input
            type="text"
            placeholder="Search nodes..."
            value={addNodeSearchQuery}
            onChange={(e) => setAddNodeSearchQuery(e.target.value)}
            className="w-full pl-8 pr-3 py-2 text-xs border border-outline/50 rounded-lg bg-surface-container-lowest text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:border-on-surface-variant/40 focus:ring-1 focus:ring-on-surface-variant/10 transition-all"
          />
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-2 py-2">
        {nodeTypesLoading && (
          <div className="px-4 py-8 text-center text-xs text-on-surface-variant">
            <div className="animate-spin inline-block w-4 h-4 border-2 border-outline border-t-primary rounded-full mb-2" />
            <p>Loading node types...</p>
          </div>
        )}

        {!nodeTypesLoading && nodeTypesError && (
          <div className="px-4 py-8 text-center text-xs text-error">
            <p>Failed to load node types</p>
            <button onClick={() => fetchNodeTypes()} className="mt-2 text-[10px] text-accent underline">
              Retry
            </button>
          </div>
        )}

        {!nodeTypesLoading && !nodeTypesError && filteredCategories.length === 0 && (
          <div className="px-4 py-8 text-center text-xs text-on-surface-variant">
            No nodes match your search
          </div>
        )}

        {!nodeTypesLoading && !nodeTypesError && filteredCategories.map((category) => (
          <div key={category.id} className="mb-0.5">
            <button
              onClick={() => toggleCategory(category.id)}
              className="w-full flex items-center justify-between px-2 py-2 text-xs font-medium text-on-surface-variant hover:bg-surface-container-low rounded-lg transition-colors"
            >
              <span className="flex items-center gap-2">
                <Icon name={categoryIcons[category.id] ?? "folder"} size={15} className={categoryColors[category.id] ?? "text-on-surface-variant"} />
                {category.label}
              </span>
              <Icon
                name="expand_more"
                size={16}
                className={`text-on-surface-variant/50 transition-transform duration-200 ${expandedCategories.has(category.id) ? "rotate-180" : ""}`}
              />
            </button>

            {expandedCategories.has(category.id) && (
              <div className="grid grid-cols-2 gap-1.5 px-1 pb-2 pt-1">
                {category.cards.map((card) => (
                  <button
                    key={`${card.nodeType}-${card.label}`}
                    onClick={() => handleCardClick(card)}
                    className={`flex flex-col items-start p-2.5 rounded-lg border text-left transition-all duration-150 ${
                      isCardHighlighted(card)
                        ? "border-accent/40 bg-accent-muted"
                        : "border-outline/40 bg-surface-container-lowest hover:border-on-surface-variant/30 hover:shadow-sm"
                    }`}
                  >
                    <Icon name={card.icon} size={18} className={`${categoryColors[category.id] ?? "text-on-surface-variant"} mb-1`} />
                    <span className="text-xs font-medium text-on-surface leading-tight">
                      {card.label}
                    </span>
                    <span className="text-[10px] text-on-surface-variant mt-0.5 line-clamp-2 leading-tight">
                      {card.description}
                    </span>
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
