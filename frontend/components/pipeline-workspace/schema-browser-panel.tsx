"use client";

import { useState, useRef, useEffect } from "react";
import { Icon } from "@/components/ui/icon";
import { useSchemaBrowserStore } from "@/stores/schema-browser-store";
import type { SchemaTreeNode } from "@/lib/pipeline-workspace/types";

// ── Helpers ─────────────────────────────────────────────────────────────────

function getNodeIcon(type: SchemaTreeNode["type"]): string {
  switch (type) {
    case "schema": return "dataset";
    case "tables-folder": return "folder";
    case "views-folder": return "folder";
    case "table": return "grid_on";
    case "view": return "visibility";
    default: return "description";
  }
}

function nodeMatchesSearch(node: SchemaTreeNode, query: string): boolean {
  const lowerQuery = query.toLowerCase();
  if (node.name.toLowerCase().includes(lowerQuery)) return true;
  if (node.children) {
    return node.children.some((child) => nodeMatchesSearch(child, lowerQuery));
  }
  return false;
}

function getParentSchemaId(tree: SchemaTreeNode[], tablesFolderId: string): string | null {
  for (const schema of tree) {
    if (schema.children?.some((c) => c.id === tablesFolderId)) {
      return schema.id;
    }
  }
  return null;
}

const DATA_TYPES = ["VARCHAR", "INTEGER", "BIGINT", "BOOLEAN", "TIMESTAMP", "DATE", "FLOAT", "DOUBLE", "TEXT", "JSON", "UUID"];

// ── TreeNode Component ──────────────────────────────────────────────────────

function TreeNodeItem({ node, depth, searchQuery }: { node: SchemaTreeNode; depth: number; searchQuery: string }) {
  const {
    expandedNodes, toggleNode, contextMenuTarget, setContextMenuTarget,
    creatingSchemaIn, startCreateSchema, schemaTree,
  } = useSchemaBrowserStore();

  const isExpanded = expandedNodes.has(node.id);
  const hasChildren = node.children && node.children.length > 0;
  const isFolder = node.type === "schema" || node.type === "tables-folder" || node.type === "views-folder";
  const isTablesFolder = node.type === "tables-folder";
  const isTable = node.type === "table";
  const showContextMenu = contextMenuTarget === node.id;

  const visibleChildren = node.children?.filter((child) =>
    searchQuery ? nodeMatchesSearch(child, searchQuery) : true,
  );

  const shouldShow = !searchQuery || nodeMatchesSearch(node, searchQuery);
  const shouldExpand = searchQuery ? shouldShow && hasChildren : isExpanded;

  if (!shouldShow) return null;

  return (
    <div>
      {/* Node row */}
      <div
        className="group flex items-center gap-1 py-1.5 px-2 hover:bg-surface-container-high transition-colors cursor-pointer"
        style={{ paddingLeft: `${depth * 16 + 8}px` }}
        onClick={() => { if (isFolder) toggleNode(node.id); }}
        role="treeitem"
        aria-expanded={isFolder ? shouldExpand : undefined}
      >
        {isFolder ? (
          <Icon name={shouldExpand ? "expand_more" : "chevron_right"} size={16} className="text-on-surface-variant shrink-0" />
        ) : (
          <span className="w-4 shrink-0" />
        )}
        <Icon
          name={getNodeIcon(node.type)}
          size={16}
          className={`shrink-0 ${node.type === "schema" ? "text-primary" : node.type === "view" ? "text-secondary" : "text-on-surface-variant"}`}
        />
        <span className="flex-1 text-sm text-on-surface truncate font-mono">{node.name}</span>

        {/* Show column count for tables */}
        {isTable && node.columns && node.columns.length > 0 && (
          <span className="text-[10px] text-on-surface-variant font-label">{node.columns.length} cols</span>
        )}

        {isTablesFolder && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); startCreateSchema(node.id); }}
            className="opacity-0 group-hover:opacity-100 p-0.5 hover:bg-surface-container-low transition-all"
            aria-label="Add table"
          >
            <Icon name="add" size={16} className="text-primary" />
          </button>
        )}
      </div>

      {/* Inline create input — shown AFTER children (at the bottom) */}

      {/* Children */}
      {shouldExpand && visibleChildren && (
        <div role="group">
          {visibleChildren.map((child) => (
            <TreeNodeItem key={child.id} node={child} depth={depth + 1} searchQuery={searchQuery} />
          ))}
          {/* Inline create form — at the end after all tables */}
          {isTablesFolder && creatingSchemaIn === node.id && (
            <InlineCreateInput tablesFolderId={node.id} depth={depth + 1} schemaTree={schemaTree} />
          )}
          {/* Add Table button — below last table in tables-folder */}
          {isTablesFolder && !creatingSchemaIn && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); startCreateSchema(node.id); }}
              className="flex items-center gap-2 py-1.5 px-2 text-on-surface-variant hover:text-primary hover:bg-surface-container-high transition-colors w-full"
              style={{ paddingLeft: `${(depth + 1) * 16 + 8}px` }}
            >
              <Icon name="add_circle_outline" size={16} className="shrink-0" />
              <span className="text-xs font-label uppercase tracking-widest">Add Table</span>
            </button>
          )}
        </div>
      )}

      {/* Table columns (shown when table is expanded) */}
      {isTable && shouldExpand && node.columns && node.columns.length > 0 && (
        <div style={{ paddingLeft: `${(depth + 1) * 16 + 24}px` }}>
          {node.columns.map((col, i) => (
            <div key={i} className="flex items-center gap-2 py-1 text-xs text-on-surface-variant">
              <Icon name="data_object" size={12} className="shrink-0" />
              <span className="font-mono text-on-surface">{col.name}</span>
              <span className="font-mono text-on-surface-variant/70">{col.dataType}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Inline Create Input (Two-step: Name → Columns) ─────────────────────────

function InlineCreateInput({ tablesFolderId, depth, schemaTree }: { tablesFolderId: string; depth: number; schemaTree: SchemaTreeNode[] }) {
  const {
    newSchemaName, setNewSchemaName, newSchemaColumns,
    createSchema, cancelCreateSchema, validationError,
    creationStep, proceedToColumns, addColumn, removeColumn,
  } = useSchemaBrowserStore();

  const inputRef = useRef<HTMLInputElement>(null);
  const [colName, setColName] = useState("");
  const [colType, setColType] = useState("VARCHAR");

  useEffect(() => { inputRef.current?.focus(); }, [creationStep]);

  const parentSchemaId = getParentSchemaId(schemaTree, tablesFolderId);

  const handleNameKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") { e.preventDefault(); proceedToColumns(); }
    if (e.key === "Escape") { cancelCreateSchema(); }
  };

  const handleAddColumn = () => {
    if (colName.trim()) {
      addColumn(colName, colType);
      setColName("");
      setColType("VARCHAR");
    }
  };

  const handleColKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") { e.preventDefault(); handleAddColumn(); }
    if (e.key === "Escape") { cancelCreateSchema(); }
  };

  const handleFinish = () => {
    if (parentSchemaId) {
      createSchema(parentSchemaId, newSchemaName);
    }
  };

  return (
    <div className="py-1 px-2 border-l-2 border-primary/30 ml-2" style={{ marginLeft: `${depth * 16 + 8}px` }}>
      {/* Step 1: Table name */}
      {creationStep === "name" && (
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-1">
            <Icon name="grid_on" size={14} className="text-on-surface-variant shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={newSchemaName}
              onChange={(e) => setNewSchemaName(e.target.value)}
              onKeyDown={handleNameKeyDown}
              placeholder="Table name..."
              className="flex-1 bg-surface-container-low border border-primary px-2 py-1 text-xs font-mono text-on-surface focus:outline-none"
            />
            <button type="button" onClick={proceedToColumns} className="p-1 text-primary hover:bg-surface-container-high transition-colors" aria-label="Next: Add columns">
              <Icon name="arrow_forward" size={14} />
            </button>
            <button type="button" onClick={cancelCreateSchema} className="p-1 text-on-surface-variant hover:bg-surface-container-high transition-colors" aria-label="Cancel">
              <Icon name="close" size={14} />
            </button>
          </div>
          {validationError && <span className="text-[10px] text-error pl-5">{validationError}</span>}
        </div>
      )}

      {/* Step 2: Add columns */}
      {creationStep === "columns" && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
              {newSchemaName.toUpperCase()} — Columns
            </span>
            <button type="button" onClick={handleFinish} className="flex items-center gap-1 px-2 py-0.5 bg-primary text-on-primary text-[10px] font-label uppercase tracking-widest hover:opacity-90 transition-opacity">
              <Icon name="check" size={12} />
              Create
            </button>
          </div>

          {/* Existing columns */}
          {newSchemaColumns.length > 0 && (
            <div className="space-y-0.5">
              {newSchemaColumns.map((col, i) => (
                <div key={i} className="flex items-center gap-1 text-xs">
                  <Icon name="data_object" size={12} className="text-on-surface-variant shrink-0" />
                  <span className="font-mono text-on-surface flex-1">{col.name}</span>
                  <span className="font-mono text-on-surface-variant text-[10px]">{col.dataType}</span>
                  <button type="button" onClick={() => removeColumn(i)} className="p-0.5 text-error/70 hover:text-error transition-colors" aria-label="Remove column">
                    <Icon name="close" size={12} />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Add column input */}
          <div className="flex items-center gap-1">
            <input
              ref={inputRef}
              type="text"
              value={colName}
              onChange={(e) => setColName(e.target.value)}
              onKeyDown={handleColKeyDown}
              placeholder="Column name..."
              className="flex-1 bg-surface-container-low border border-outline-variant px-2 py-1 text-xs font-mono text-on-surface focus:border-primary focus:outline-none"
            />
            <select
              value={colType}
              onChange={(e) => setColType(e.target.value)}
              className="bg-surface-container-low border border-outline-variant px-1 py-1 text-[10px] text-on-surface focus:border-primary focus:outline-none"
            >
              {DATA_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <button type="button" onClick={handleAddColumn} className="p-1 text-primary hover:bg-surface-container-high transition-colors" aria-label="Add column">
              <Icon name="add" size={14} />
            </button>
          </div>

          {/* Cancel */}
          <button type="button" onClick={cancelCreateSchema} className="text-[10px] text-on-surface-variant hover:text-on-surface transition-colors self-start">
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}

// ── Schema Browser Panel ────────────────────────────────────────────────────

export function SchemaBrowserPanel() {
  const { schemaTree, searchQuery, setSearchQuery } = useSchemaBrowserStore();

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
            <button type="button" onClick={() => setSearchQuery("")} className="p-0.5 hover:bg-surface-container-high transition-colors" aria-label="Clear search">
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
            <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest">No matching items</p>
          </div>
        ) : (
          visibleSchemas.map((schema) => (
            <TreeNodeItem key={schema.id} node={schema} depth={0} searchQuery={searchQuery} />
          ))
        )}
      </div>
    </div>
  );
}
