"use client";

import { useState, useRef, useEffect } from "react";
import { Icon } from "@/components/ui/icon";
import { useSchemaBrowserStore } from "@/stores/schema-browser-store";
import type { SchemaTreeNode } from "@/lib/pipeline-workspace/types";

// ── Helpers ─────────────────────────────────────────────────────────────────

/** Get the appropriate icon for a tree node type */
function getNodeIcon(type: SchemaTreeNode["type"]): string {
  switch (type) {
    case "schema":
      return "dataset";
    case "tables-folder":
      return "folder";
    case "views-folder":
      return "folder";
    case "table":
      return "grid_on";
    case "view":
      return "visibility";
    default:
      return "description";
  }
}

/** Check if a node or any of its descendants match the search query */
function nodeMatchesSearch(node: SchemaTreeNode, query: string): boolean {
  const lowerQuery = query.toLowerCase();
  if (node.name.toLowerCase().includes(lowerQuery)) return true;
  if (node.children) {
    return node.children.some((child) => nodeMatchesSearch(child, lowerQuery));
  }
  return false;
}

/** Get the parent schema ID for a tables-folder */
function getParentSchemaId(
  tree: SchemaTreeNode[],
  tablesFolderId: string,
): string | null {
  for (const schema of tree) {
    if (schema.children?.some((c) => c.id === tablesFolderId)) {
      return schema.id;
    }
  }
  return null;
}

// ── TreeNode Component ──────────────────────────────────────────────────────

function TreeNodeItem({
  node,
  depth,
  searchQuery,
}: {
  node: SchemaTreeNode;
  depth: number;
  searchQuery: string;
}) {
  const {
    expandedNodes,
    toggleNode,
    contextMenuTarget,
    setContextMenuTarget,
    creatingSchemaIn,
    startCreateSchema,
    schemaTree,
  } = useSchemaBrowserStore();

  const isExpanded = expandedNodes.has(node.id);
  const hasChildren = node.children && node.children.length > 0;
  const isFolder = node.type === "schema" || node.type === "tables-folder" || node.type === "views-folder";
  const isTablesFolder = node.type === "tables-folder";
  const showContextMenu = contextMenuTarget === node.id;

  // Filter children by search query
  const visibleChildren = node.children?.filter((child) =>
    searchQuery ? nodeMatchesSearch(child, searchQuery) : true,
  );

  // Auto-expand when searching
  const shouldShow = !searchQuery || nodeMatchesSearch(node, searchQuery);
  const shouldExpand = searchQuery ? shouldShow && hasChildren : isExpanded;

  if (!shouldShow) return null;

  return (
    <div>
      {/* Node row */}
      <div
        className="group flex items-center gap-1 py-1.5 px-2 hover:bg-surface-container-high transition-colors cursor-pointer"
        style={{ paddingLeft: `${depth * 16 + 8}px` }}
        onClick={() => {
          if (isFolder) toggleNode(node.id);
        }}
        role="treeitem"
        aria-expanded={isFolder ? shouldExpand : undefined}
      >
        {/* Expand/collapse chevron */}
        {isFolder ? (
          <Icon
            name={shouldExpand ? "expand_more" : "chevron_right"}
            size={16}
            className="text-on-surface-variant shrink-0"
          />
        ) : (
          <span className="w-4 shrink-0" />
        )}

        {/* Icon */}
        <Icon
          name={getNodeIcon(node.type)}
          size={16}
          className={`shrink-0 ${
            node.type === "schema"
              ? "text-primary"
              : node.type === "table"
              ? "text-on-surface-variant"
              : node.type === "view"
              ? "text-secondary"
              : "text-on-surface-variant"
          }`}
        />

        {/* Label */}
        <span className="flex-1 text-sm text-on-surface truncate font-mono">
          {node.name}
        </span>

        {/* Context menu trigger */}
        {isTablesFolder && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setContextMenuTarget(showContextMenu ? null : node.id);
            }}
            className="opacity-0 group-hover:opacity-100 p-0.5 hover:bg-surface-container-low transition-all"
            aria-label="More actions"
          >
            <Icon name="more_horiz" size={16} className="text-on-surface-variant" />
          </button>
        )}
      </div>

      {/* Context menu */}
      {showContextMenu && isTablesFolder && (
        <div
          className="ml-8 mr-2 mb-1 border border-outline-variant bg-surface-container-lowest shadow-brutalist-soft"
          style={{ marginLeft: `${depth * 16 + 24}px` }}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              startCreateSchema(node.id);
            }}
            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-on-surface hover:bg-surface-container-high transition-colors"
          >
            <Icon name="add" size={14} className="text-primary" />
            <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest">
              Create Table
            </span>
          </button>
        </div>
      )}

      {/* Inline create input */}
      {creatingSchemaIn === node.id && (
        <InlineCreateInput
          tablesFolderId={node.id}
          depth={depth + 1}
          schemaTree={schemaTree}
        />
      )}

      {/* Children */}
      {shouldExpand && visibleChildren && (
        <div role="group">
          {visibleChildren.map((child) => (
            <TreeNodeItem
              key={child.id}
              node={child}
              depth={depth + 1}
              searchQuery={searchQuery}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ── Inline Create Input ─────────────────────────────────────────────────────

function InlineCreateInput({
  tablesFolderId,
  depth,
  schemaTree,
}: {
  tablesFolderId: string;
  depth: number;
  schemaTree: SchemaTreeNode[];
}) {
  const {
    newSchemaName,
    setNewSchemaName,
    createSchema,
    cancelCreateSchema,
    validationError,
  } = useSchemaBrowserStore();

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const parentSchemaId = getParentSchemaId(schemaTree, tablesFolderId);

  const handleSubmit = () => {
    if (parentSchemaId) {
      createSchema(parentSchemaId, newSchemaName);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSubmit();
    }
    if (e.key === "Escape") {
      cancelCreateSchema();
    }
  };

  return (
    <div
      className="flex flex-col gap-1 py-1 px-2"
      style={{ paddingLeft: `${depth * 16 + 24}px` }}
    >
      <div className="flex items-center gap-1">
        <Icon name="grid_on" size={14} className="text-on-surface-variant shrink-0" />
        <input
          ref={inputRef}
          type="text"
          value={newSchemaName}
          onChange={(e) => setNewSchemaName(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={() => {
            // Small delay to allow click on confirm button
            setTimeout(() => {
              if (useSchemaBrowserStore.getState().creatingSchemaIn) {
                cancelCreateSchema();
              }
            }, 150);
          }}
          placeholder="Table name..."
          className="flex-1 bg-surface-container-low border border-primary px-2 py-1 text-xs font-mono text-on-surface focus:outline-none"
        />
        <button
          type="button"
          onClick={handleSubmit}
          className="p-1 text-primary hover:bg-surface-container-high transition-colors"
          aria-label="Confirm"
        >
          <Icon name="check" size={14} />
        </button>
        <button
          type="button"
          onClick={cancelCreateSchema}
          className="p-1 text-on-surface-variant hover:bg-surface-container-high transition-colors"
          aria-label="Cancel"
        >
          <Icon name="close" size={14} />
        </button>
      </div>
      {validationError && (
        <span className="text-[10px] text-error pl-5">{validationError}</span>
      )}
    </div>
  );
}

// ── Schema Browser Panel ────────────────────────────────────────────────────

export function SchemaBrowserPanel() {
  const { schemaTree, searchQuery, setSearchQuery } = useSchemaBrowserStore();

  // Filter top-level schemas by search
  const visibleSchemas = schemaTree.filter((schema) =>
    searchQuery ? nodeMatchesSearch(schema, searchQuery) : true,
  );

  return (
    <div className="flex flex-col h-full">
      {/* Search */}
      <div className="px-3 py-2 border-b border-outline-variant/30">
        <div className="flex items-center gap-2 bg-surface-container-low border border-outline-variant px-2 py-1.5">
          <Icon name="search" size={16} className="text-on-surface-variant shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search schemas, tables, views..."
            className="flex-1 bg-transparent text-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none"
            aria-label="Search schema browser"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="p-0.5 hover:bg-surface-container-high transition-colors"
              aria-label="Clear search"
            >
              <Icon name="close" size={14} className="text-on-surface-variant" />
            </button>
          )}
        </div>
      </div>

      {/* Tree */}
      <div className="flex-1 overflow-y-auto py-2" role="tree" aria-label="Schema browser tree">
        {visibleSchemas.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-12 text-on-surface-variant">
            <Icon name="search_off" size={32} className="opacity-40" />
            <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest">
              No matching items
            </p>
          </div>
        ) : (
          visibleSchemas.map((schema) => (
            <TreeNodeItem
              key={schema.id}
              node={schema}
              depth={0}
              searchQuery={searchQuery}
            />
          ))
        )}
      </div>
    </div>
  );
}
