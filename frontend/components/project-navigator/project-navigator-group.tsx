"use client";

import { useMemo, useCallback } from "react";
import { Icon } from "@/components/ui/icon";
import { useProjectNavigatorStore } from "@/stores/project-navigator-store";
import {
  ProjectNavigatorItem,
  type NavigatorItemData,
  type NavigatorResourceType,
} from "./project-navigator-item";

export interface ProjectNavigatorGroupProps {
  groupId: string;
  label: string;
  items: NavigatorItemData[];
  searchQuery: string;
  onNavigate: (type: NavigatorResourceType, id: string, nodeId?: string) => void;
}

export function ProjectNavigatorGroup({
  groupId,
  label,
  items,
  searchQuery,
  onNavigate,
}: ProjectNavigatorGroupProps) {
  const expandedGroups = useProjectNavigatorStore((s) => s.expandedGroups);
  const toggleGroup = useProjectNavigatorStore((s) => s.toggleGroup);
  const isExpanded = expandedGroups.has(groupId);

  const filteredItems = useMemo(() => {
    if (!searchQuery.trim()) return items;
    const query = searchQuery.toLowerCase();
    return items.filter((entry) => entry.item.name.toLowerCase().includes(query));
  }, [items, searchQuery]);

  const handleToggle = useCallback(() => {
    toggleGroup(groupId);
  }, [toggleGroup, groupId]);

  // Hide group entirely when search is active and no items match
  if (filteredItems.length === 0) return null;

  return (
    <div className="border-b border-outline-variant last:border-b-0">
      <button
        type="button"
        onClick={handleToggle}
        className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium text-on-surface hover:bg-surface-dim transition-colors"
        aria-expanded={isExpanded}
      >
        <Icon
          name={isExpanded ? "expand_more" : "chevron_right"}
          size={18}
          className="text-on-surface-variant shrink-0"
        />
        <span className="flex-1 truncate">{label}</span>
        <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-surface-dim text-on-surface-variant text-xs font-medium">
          {filteredItems.length}
        </span>
      </button>
      {isExpanded && (
        <ul className="pb-1">
          {filteredItems.map((entry) => (
            <ProjectNavigatorItem
              key={entry.item.id}
              data={entry}
              onNavigate={onNavigate}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
