"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { useSystemRuntimesStore } from "@/stores/system-runtimes-store";
import { usePipelineProjectsStore } from "@/stores/pipeline-projects-store";
import {
  useSchemaDiscoveryStore,
  type SchemaDatabaseNode,
  type SchemaSchemaNode,
  type SchemaColumn,
  type SchemaDiscoveryContext,
} from "@/stores/schema-discovery-store";

// ── Helpers ─────────────────────────────────────────────────────────────────

function matchesSearch(text: string, query: string): boolean {
  return text.toLowerCase().includes(query.toLowerCase());
}

// ── Schema Browser Panel ────────────────────────────────────────────────────

export function SchemaBrowserPanel() {
  const runtimeEnvironment = useWorkspaceStore((s) => s.runtimeEnvironment);

  // Resolve the pipeline's system runtime ID for dynamic discovery
  const currentPipelineId = usePipelineBuilderStore((s) => s.currentPipelineId);
  const pipelines = usePipelineBuilderStore((s) => s.pipelines);
  const runtimes = useSystemRuntimesStore((s) => s.runtimes);
  const projects = usePipelineProjectsStore((s) => s.data);

  // Build the discovery context from the pipeline's locked runtime
  // Every pipeline project must have a runtime — resolve it reliably.
  const discoveryContext: SchemaDiscoveryContext = useMemo(() => {
    const currentPipeline = pipelines.find((p) => p.id === currentPipelineId);

    // 1. Pipeline's own systemRuntimeId (most common after first load)
    if (currentPipeline?.systemRuntimeId) {
      return { runtimeId: currentPipeline.systemRuntimeId };
    }

    // 2. Project's default_runtime_id (always set for pipeline projects)
    if (currentPipeline?.pipelineProjectId) {
      const project = projects.find(
        (p) => p.id === currentPipeline.pipelineProjectId
      );
      if (project?.default_runtime_id) {
        return { runtimeId: project.default_runtime_id };
      }

      // 3. Sibling pipeline's systemRuntimeId (last resort)
      const sibling = pipelines.find(
        (p) => p.pipelineProjectId === currentPipeline.pipelineProjectId && p.systemRuntimeId
      );
      if (sibling?.systemRuntimeId) {
        return { runtimeId: sibling.systemRuntimeId };
      }
    }

    // 4. First active system runtime as absolute fallback
    const activeRuntime = runtimes.find((r) => r.status === "active");
    if (activeRuntime) {
      return { runtimeId: activeRuntime.id };
    }

    return {};
  }, [pipelines, currentPipelineId, projects, runtimes]);

  // Resolve runtime label for display
  const runtimeLabel = useMemo(() => {
    const currentPipeline = pipelines.find((p) => p.id === currentPipelineId);
    const systemRuntimeId = currentPipeline?.systemRuntimeId;
    if (systemRuntimeId) {
      const runtime = runtimes.find((r) => r.id === systemRuntimeId);
      if (runtime) return runtime.name;
    }
    if (runtimeEnvironment === "snowflake") return "Snowflake";
    if (runtimeEnvironment === "databricks") return "Databricks";
    return "DataAgentX";
  }, [pipelines, currentPipelineId, runtimes, runtimeEnvironment]);

  // Generic schema discovery store
  const schemaTree = useSchemaDiscoveryStore((s) => s.schemaTree);
  const columns = useSchemaDiscoveryStore((s) => s.columns);
  const loading = useSchemaDiscoveryStore((s) => s.loading);
  const columnsLoading = useSchemaDiscoveryStore((s) => s.columnsLoading);
  const error = useSchemaDiscoveryStore((s) => s.error);
  const resolvedRuntimeType = useSchemaDiscoveryStore((s) => s.resolvedRuntimeType);
  const fetchSchemaTree = useSchemaDiscoveryStore((s) => s.fetchSchemaTree);
  const fetchTableColumns = useSchemaDiscoveryStore((s) => s.fetchTableColumns);
  const setDiscoveryContext = useSchemaDiscoveryStore((s) => s.setDiscoveryContext);

  const [searchQuery, setSearchQuery] = useState("");
  const [expandedDbs, setExpandedDbs] = useState<Set<string>>(new Set());
  const [expandedSchemas, setExpandedSchemas] = useState<Set<string>>(new Set());
  const [expandedTables, setExpandedTables] = useState<Set<string>>(new Set());

  // Fetch schema tree on mount and when discovery context changes
  useEffect(() => {
    setDiscoveryContext(discoveryContext);
    fetchSchemaTree(discoveryContext);
  }, [fetchSchemaTree, setDiscoveryContext, discoveryContext]);

  // Reset expanded state when runtime changes
  useEffect(() => {
    setExpandedDbs(new Set());
    setExpandedSchemas(new Set());
    setExpandedTables(new Set());
  }, [runtimeEnvironment, discoveryContext]);

  // ── Toggle helpers ──────────────────────────────────────────────────────────

  const toggleDb = useCallback((dbName: string) => {
    setExpandedDbs((prev) => {
      const next = new Set(prev);
      if (next.has(dbName)) next.delete(dbName);
      else next.add(dbName);
      return next;
    });
  }, []);

  const toggleSchema = useCallback((key: string) => {
    setExpandedSchemas((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const toggleTable = useCallback((dbName: string, schemaName: string, tableName: string) => {
    const key = `${dbName}.${schemaName}.${tableName}`;
    let shouldFetch = false;
    setExpandedTables((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
        shouldFetch = true;
      }
      return next;
    });
    // Fetch columns outside the state updater to avoid setState-during-render
    if (shouldFetch) {
      fetchTableColumns(dbName, schemaName, tableName, discoveryContext);
    }
  }, [fetchTableColumns, discoveryContext]);

  const refetchSchemaTree = useSchemaDiscoveryStore((s) => s.refetchSchemaTree);

  // Background re-fetch on panel open to ensure fresh data (stale-while-revalidate)
  useEffect(() => {
    refetchSchemaTree();
  }, [refetchSchemaTree]);

  // ── Refresh handler ─────────────────────────────────────────────────────────

  const handleRefresh = useCallback(() => {
    refetchSchemaTree(discoveryContext);
  }, [refetchSchemaTree, discoveryContext]);

  // ── Search filtering ────────────────────────────────────────────────────────

  const filteredTree = schemaTree
    .map((db) => {
      if (!searchQuery) return db;
      const filteredSchemas = db.schemas
        .map((sch) => {
          const filteredTables = sch.tables.filter((t) =>
            matchesSearch(t.name, searchQuery)
          );
          if (filteredTables.length > 0 || matchesSearch(sch.name, searchQuery)) {
            return { ...sch, tables: filteredTables.length > 0 ? filteredTables : sch.tables };
          }
          return null;
        })
        .filter(Boolean) as SchemaSchemaNode[];

      if (filteredSchemas.length > 0 || matchesSearch(db.name, searchQuery)) {
        return { ...db, schemas: filteredSchemas.length > 0 ? filteredSchemas : db.schemas };
      }
      return null;
    })
    .filter(Boolean) as SchemaDatabaseNode[];

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col h-full">
      {/* Header with runtime indicator and refresh */}
      <div className="px-3 py-2 border-b border-outline-variant/30">
        <div className="flex items-center gap-2 mb-2">
          <Icon name="dns" size={14} className="text-primary" />
          <span className="font-medium text-sm text-on-surface-variant">
            {runtimeLabel}
            {resolvedRuntimeType && resolvedRuntimeType !== runtimeLabel.toLowerCase() && (
              <span className="ml-1 opacity-60">({resolvedRuntimeType})</span>
            )}
          </span>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading}
            className="ml-auto p-1 text-on-surface-variant hover:text-primary hover:bg-surface-container-high transition-colors disabled:opacity-50"
            aria-label="Refresh schema"
          >
            <Icon name="refresh" size={16} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
        <div className="flex items-center gap-2 bg-surface-container-low border border-outline-variant/50 px-2 py-1.5">
          <Icon name="search" size={16} className="text-on-surface-variant shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search databases, tables, columns..."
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

      {/* Error state */}
      {error && (
        <div className="px-3 py-2 bg-error/10 text-error text-xs">
          <div className="flex items-center gap-2">
            <Icon name="error" size={14} />
            <span>{error}</span>
          </div>
        </div>
      )}

      {/* Loading state */}
      {loading && schemaTree.length === 0 && (
        <div className="flex flex-col items-center justify-center gap-2 py-12 text-on-surface-variant">
          <Icon name="hourglass_empty" size={32} className="opacity-40 animate-pulse" />
          <p className="font-medium text-sm">Loading schemas...</p>
        </div>
      )}

      {/* Tree */}
      <div className="flex-1 overflow-y-auto py-2" role="tree" aria-label="Runtime schema browser tree">
        {!loading && filteredTree.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-12 text-on-surface-variant">
            <Icon name="search_off" size={32} className="opacity-40" />
            <p className="font-medium text-sm">No matching items</p>
          </div>
        ) : (
          filteredTree.map((db) => {
            const dbExpanded = expandedDbs.has(db.name) || !!searchQuery;

            return (
              <div key={db.name}>
                {/* Database row */}
                <div
                  className="group flex items-center gap-1 py-1.5 px-2 hover:bg-surface-container-high transition-colors cursor-pointer"
                  onClick={() => toggleDb(db.name)}
                  role="treeitem"
                  aria-expanded={dbExpanded}
                >
                  <Icon name={dbExpanded ? "expand_more" : "chevron_right"} size={16} className="text-on-surface-variant shrink-0" />
                  <Icon name="database" size={16} className="text-primary shrink-0" />
                  <span className="flex-1 text-sm text-on-surface truncate font-mono font-medium">{db.name}</span>
                </div>

                {/* Schemas */}
                {dbExpanded && db.schemas.map((schema) => {
                  const schemaKey = `${db.name}.${schema.name}`;
                  const schemaExpanded = expandedSchemas.has(schemaKey) || !!searchQuery;

                  return (
                    <div key={schemaKey}>
                      {/* Schema row */}
                      <div
                        className="group flex items-center gap-1 py-1.5 px-2 hover:bg-surface-container-high transition-colors cursor-pointer"
                        style={{ paddingLeft: "24px" }}
                        onClick={() => toggleSchema(schemaKey)}
                        role="treeitem"
                        aria-expanded={schemaExpanded}
                      >
                        <Icon name={schemaExpanded ? "expand_more" : "chevron_right"} size={16} className="text-on-surface-variant shrink-0" />
                        <Icon name="dataset" size={16} className="text-secondary shrink-0" />
                        <span className="flex-1 text-sm text-on-surface truncate font-mono">{schema.name}</span>
                        <span className="text-[10px] text-on-surface-variant">{schema.tables.length} tables</span>
                      </div>

                      {/* Tables */}
                      {schemaExpanded && (
                        <div>
                          {schema.tables.map((table) => {
                            const tableKey = `${db.name}.${schema.name}.${table.name}`;
                            const tableExpanded = expandedTables.has(tableKey);
                            const tableColumns: SchemaColumn[] = columns[tableKey] || [];

                            return (
                              <div key={tableKey}>
                                {/* Table row */}
                                <div
                                  className="group flex items-center gap-1 py-1.5 px-2 hover:bg-surface-container-high transition-colors cursor-pointer"
                                  style={{ paddingLeft: "48px" }}
                                  onClick={() => toggleTable(db.name, schema.name, table.name)}
                                  role="treeitem"
                                  aria-expanded={tableExpanded}
                                >
                                  <Icon name={tableExpanded ? "expand_more" : "chevron_right"} size={14} className="text-on-surface-variant shrink-0" />
                                  <Icon name="grid_on" size={14} className="text-on-surface-variant shrink-0" />
                                  <span className="flex-1 text-sm text-on-surface truncate font-mono">
                                    {table.name}
                                  </span>
                                  {tableColumns.length > 0 && (
                                    <span className="text-[10px] text-on-surface-variant font-label">
                                      {tableColumns.length} cols
                                    </span>
                                  )}
                                </div>

                                {/* Columns (when table is expanded) */}
                                {tableExpanded && (
                                  <div style={{ paddingLeft: "72px" }}>
                                    {tableColumns.length === 0 && (loading || columnsLoading) ? (
                                      <div className="flex items-center gap-2 py-2 text-xs text-on-surface-variant">
                                        <Icon name="hourglass_empty" size={12} className="animate-pulse" />
                                        <span>Loading columns...</span>
                                      </div>
                                    ) : tableColumns.length === 0 ? (
                                      <div className="flex items-center gap-2 py-2 text-xs text-on-surface-variant">
                                        <Icon name="info" size={12} />
                                        <span>No columns found</span>
                                      </div>
                                    ) : (
                                      tableColumns.map((col, colIdx) => (
                                        <div
                                          key={`${tableKey}.${colIdx}`}
                                          className="flex items-center gap-2 py-1 text-xs text-on-surface-variant hover:bg-surface-container-high transition-colors cursor-default"
                                        >
                                          <Icon name="data_object" size={12} className="shrink-0" />
                                          <span className="font-mono text-on-surface">{col.name}</span>
                                          <span className="font-mono text-on-surface-variant/70">{col.data_type}</span>
                                          {col.nullable === false && (
                                            <span className="text-[9px] text-error/70 font-label">NOT NULL</span>
                                          )}
                                        </div>
                                      ))
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
