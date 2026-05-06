"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import {
  getRuntimeSchemaTree,
  type RuntimeDatabase,
  type RuntimeSchema,
  type RuntimeTable,
  type RuntimeColumn,
} from "@/lib/pipeline-workspace/mock/node-configs-mock";

// ── Constants ───────────────────────────────────────────────────────────────

const COLUMN_TYPES = ["STRING", "INTEGER", "TIMESTAMP", "DECIMAL", "BOOLEAN", "JSONB"];

// ── Helpers ─────────────────────────────────────────────────────────────────

function formatRowCount(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M rows`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K rows`;
  return `${count} rows`;
}

function matchesSearch(text: string, query: string): boolean {
  return text.toLowerCase().includes(query.toLowerCase());
}

// ── Inline Editor Component ─────────────────────────────────────────────────

function InlineEditor({
  initialValue,
  onSave,
  onCancel,
  placeholder,
}: {
  initialValue: string;
  onSave: (value: string) => void;
  onCancel: () => void;
  placeholder?: string;
}) {
  const [value, setValue] = useState(initialValue);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (value.trim()) onSave(value.trim());
    }
    if (e.key === "Escape") {
      e.preventDefault();
      onCancel();
    }
  };

  return (
    <input
      ref={inputRef}
      type="text"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={handleKeyDown}
      onBlur={() => {
        if (value.trim() && value.trim() !== initialValue) {
          onSave(value.trim());
        } else {
          onCancel();
        }
      }}
      placeholder={placeholder}
      className="flex-1 bg-surface-container-low border border-primary px-2 py-0.5 text-xs font-mono text-on-surface focus:outline-none"
    />
  );
}

// ── Add Column Inline Form ──────────────────────────────────────────────────

function AddColumnForm({
  onAdd,
  onCancel,
}: {
  onAdd: (name: string, type: string, nullable: boolean) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [type, setType] = useState("STRING");
  const [nullable, setNullable] = useState(true);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleAdd = () => {
    if (name.trim()) {
      onAdd(name.trim().toUpperCase(), type, nullable);
      setName("");
      setType("STRING");
      setNullable(true);
      inputRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleAdd();
    }
    if (e.key === "Escape") {
      e.preventDefault();
      onCancel();
    }
  };

  return (
    <div className="flex flex-col gap-1.5 py-1.5 px-2 border-l-2 border-primary/30 ml-2">
      <div className="flex items-center gap-1.5">
        <input
          ref={inputRef}
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Column name..."
          className="flex-1 bg-surface-container-low border border-outline-variant px-2 py-1 text-xs font-mono text-on-surface focus:border-primary focus:outline-none"
        />
        <select
          value={type}
          onChange={(e) => setType(e.target.value)}
          className="bg-surface-container-low border border-outline-variant px-1 py-1 text-[10px] text-on-surface focus:border-primary focus:outline-none"
        >
          {COLUMN_TYPES.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
      </div>
      <div className="flex items-center justify-between">
        <label className="flex items-center gap-1.5 text-[10px] text-on-surface-variant">
          <input
            type="checkbox"
            checked={nullable}
            onChange={(e) => setNullable(e.target.checked)}
            className="h-3 w-3 rounded border-gray-300"
          />
          Nullable
        </label>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleAdd}
            className="px-2 py-0.5 text-[10px] font-label uppercase tracking-widest bg-primary text-on-primary hover:opacity-90 transition-opacity"
          >
            Add
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="px-2 py-0.5 text-[10px] font-label uppercase tracking-widest text-on-surface-variant hover:text-on-surface transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Column Edit Inline Form ─────────────────────────────────────────────────

function EditColumnForm({
  column,
  onSave,
  onCancel,
}: {
  column: RuntimeColumn;
  onSave: (name: string, type: string, nullable: boolean) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(column.name);
  const [type, setType] = useState(column.type);
  const [nullable, setNullable] = useState(column.nullable ?? true);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const handleSave = () => {
    if (name.trim()) {
      onSave(name.trim().toUpperCase(), type, nullable);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSave();
    }
    if (e.key === "Escape") {
      e.preventDefault();
      onCancel();
    }
  };

  return (
    <div className="flex flex-col gap-1.5 py-1 px-1 bg-surface-container-low border border-primary/30 rounded">
      <div className="flex items-center gap-1.5">
        <input
          ref={inputRef}
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={handleKeyDown}
          className="flex-1 bg-white border border-outline-variant px-2 py-0.5 text-xs font-mono text-on-surface focus:border-primary focus:outline-none"
        />
        <select
          value={type}
          onChange={(e) => setType(e.target.value)}
          className="bg-white border border-outline-variant px-1 py-0.5 text-[10px] text-on-surface focus:border-primary focus:outline-none"
        >
          {COLUMN_TYPES.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
      </div>
      <div className="flex items-center justify-between">
        <label className="flex items-center gap-1.5 text-[10px] text-on-surface-variant">
          <input
            type="checkbox"
            checked={nullable}
            onChange={(e) => setNullable(e.target.checked)}
            className="h-3 w-3 rounded border-gray-300"
          />
          Nullable
        </label>
        <div className="flex items-center gap-1">
          <button type="button" onClick={handleSave} className="px-2 py-0.5 text-[10px] font-label bg-primary text-on-primary hover:opacity-90">
            Save
          </button>
          <button type="button" onClick={onCancel} className="px-2 py-0.5 text-[10px] font-label text-on-surface-variant hover:text-on-surface">
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Add Table Inline Form ───────────────────────────────────────────────────

function AddTableForm({
  onAdd,
  onCancel,
}: {
  onAdd: (name: string) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (name.trim()) onAdd(name.trim().toUpperCase());
    }
    if (e.key === "Escape") {
      e.preventDefault();
      onCancel();
    }
  };

  return (
    <div className="flex items-center gap-1.5 py-1.5 px-2">
      <Icon name="grid_on" size={14} className="text-on-surface-variant shrink-0" />
      <input
        ref={inputRef}
        type="text"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Table name..."
        className="flex-1 bg-surface-container-low border border-primary px-2 py-1 text-xs font-mono text-on-surface focus:outline-none"
      />
      <button
        type="button"
        onClick={() => { if (name.trim()) onAdd(name.trim().toUpperCase()); }}
        className="p-1 text-primary hover:bg-surface-container-high transition-colors"
        aria-label="Confirm"
      >
        <Icon name="check" size={14} />
      </button>
      <button
        type="button"
        onClick={onCancel}
        className="p-1 text-on-surface-variant hover:bg-surface-container-high transition-colors"
        aria-label="Cancel"
      >
        <Icon name="close" size={14} />
      </button>
    </div>
  );
}

// ── Schema Browser Panel ────────────────────────────────────────────────────

export function SchemaBrowserPanel() {
  const runtimeEnvironment = useWorkspaceStore((s) => s.runtimeEnvironment);
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedDbs, setExpandedDbs] = useState<Set<string>>(new Set());
  const [expandedSchemas, setExpandedSchemas] = useState<Set<string>>(new Set());
  const [expandedTables, setExpandedTables] = useState<Set<string>>(new Set());

  // Inline editing state
  const [editingTable, setEditingTable] = useState<string | null>(null); // "db.schema.table"
  const [editingColumn, setEditingColumn] = useState<string | null>(null); // "db.schema.table.colIdx"
  const [addingTableIn, setAddingTableIn] = useState<string | null>(null); // "db.schema"
  const [addingColumnIn, setAddingColumnIn] = useState<string | null>(null); // "db.schema.table"

  // Local mutable copy of the schema tree for inline edits
  const userCreatedTables = useWorkspaceStore((s) => s.userCreatedTables);

  const [localTree, setLocalTree] = useState<RuntimeDatabase[]>(() =>
    JSON.parse(JSON.stringify(getRuntimeSchemaTree(runtimeEnvironment).databases))
  );

  // Update local tree when runtime changes
  useEffect(() => {
    setLocalTree(JSON.parse(JSON.stringify(getRuntimeSchemaTree(runtimeEnvironment).databases)));
    setExpandedDbs(new Set());
    setExpandedSchemas(new Set());
    setExpandedTables(new Set());
    setEditingTable(null);
    setEditingColumn(null);
    setAddingTableIn(null);
    setAddingColumnIn(null);
  }, [runtimeEnvironment]);

  // Sync user-created tables into the local tree
  useEffect(() => {
    if (userCreatedTables.length === 0) return;
    setLocalTree((prev) => {
      const updated = JSON.parse(JSON.stringify(prev)) as RuntimeDatabase[];
      for (const created of userCreatedTables) {
        let db = updated.find((d) => d.name === created.database);
        if (!db) {
          db = { name: created.database, schemas: [] };
          updated.push(db);
        }
        let sch = db.schemas.find((s) => s.name === created.schema);
        if (!sch) {
          sch = { name: created.schema, tables: [] };
          db.schemas.push(sch);
        }
        // Only add if not already present
        const exists = sch.tables.some((t) => t.name === created.tableName);
        if (!exists) {
          sch.tables.push({
            name: created.tableName,
            columns: created.columns.map((c) => ({ name: c.name, type: c.type, nullable: c.nullable })),
            rowCountEstimate: 0,
          });
        }
      }
      return updated;
    });
  }, [userCreatedTables]);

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

  const toggleTable = useCallback((key: string) => {
    setExpandedTables((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  // ── Inline edit handlers ────────────────────────────────────────────────────

  const handleRenameTable = useCallback((dbName: string, schemaName: string, oldName: string, newName: string) => {
    setLocalTree((prev) =>
      prev.map((db) => {
        if (db.name !== dbName) return db;
        return {
          ...db,
          schemas: db.schemas.map((sch) => {
            if (sch.name !== schemaName) return sch;
            return {
              ...sch,
              tables: sch.tables.map((t) =>
                t.name === oldName ? { ...t, name: newName } : t
              ),
            };
          }),
        };
      })
    );
    setEditingTable(null);
  }, []);

  const handleAddTable = useCallback((dbName: string, schemaName: string, tableName: string) => {
    setLocalTree((prev) =>
      prev.map((db) => {
        if (db.name !== dbName) return db;
        return {
          ...db,
          schemas: db.schemas.map((sch) => {
            if (sch.name !== schemaName) return sch;
            return {
              ...sch,
              tables: [...sch.tables, { name: tableName, columns: [], rowCountEstimate: 0 }],
            };
          }),
        };
      })
    );
    setAddingTableIn(null);
  }, []);

  const handleAddColumn = useCallback((dbName: string, schemaName: string, tableName: string, colName: string, colType: string, nullable: boolean) => {
    setLocalTree((prev) =>
      prev.map((db) => {
        if (db.name !== dbName) return db;
        return {
          ...db,
          schemas: db.schemas.map((sch) => {
            if (sch.name !== schemaName) return sch;
            return {
              ...sch,
              tables: sch.tables.map((t) => {
                if (t.name !== tableName) return t;
                return {
                  ...t,
                  columns: [...t.columns, { name: colName, type: colType, nullable }],
                };
              }),
            };
          }),
        };
      })
    );
  }, []);

  const handleUpdateColumn = useCallback((dbName: string, schemaName: string, tableName: string, colIdx: number, colName: string, colType: string, nullable: boolean) => {
    setLocalTree((prev) =>
      prev.map((db) => {
        if (db.name !== dbName) return db;
        return {
          ...db,
          schemas: db.schemas.map((sch) => {
            if (sch.name !== schemaName) return sch;
            return {
              ...sch,
              tables: sch.tables.map((t) => {
                if (t.name !== tableName) return t;
                return {
                  ...t,
                  columns: t.columns.map((c, i) =>
                    i === colIdx ? { name: colName, type: colType, nullable } : c
                  ),
                };
              }),
            };
          }),
        };
      })
    );
    setEditingColumn(null);
  }, []);

  // ── Search filtering ────────────────────────────────────────────────────────

  const filteredTree = localTree.map((db) => {
    if (!searchQuery) return db;
    const filteredSchemas = db.schemas
      .map((sch) => {
        const filteredTables = sch.tables.filter(
          (t) =>
            matchesSearch(t.name, searchQuery) ||
            t.columns.some((c) => matchesSearch(c.name, searchQuery))
        );
        if (filteredTables.length > 0 || matchesSearch(sch.name, searchQuery)) {
          return { ...sch, tables: filteredTables.length > 0 ? filteredTables : sch.tables };
        }
        return null;
      })
      .filter(Boolean) as RuntimeSchema[];

    if (filteredSchemas.length > 0 || matchesSearch(db.name, searchQuery)) {
      return { ...db, schemas: filteredSchemas.length > 0 ? filteredSchemas : db.schemas };
    }
    return null;
  }).filter(Boolean) as RuntimeDatabase[];

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col h-full">
      {/* Header with runtime indicator */}
      <div className="px-3 py-2 border-b border-outline-variant/30">
        <div className="flex items-center gap-2 mb-2">
          <Icon name="dns" size={14} className="text-primary" />
          <span className="text-xs font-label uppercase tracking-widest text-on-surface-variant">
            {runtimeEnvironment === "snowflake" ? "Snowflake" : runtimeEnvironment === "databricks" ? "Databricks" : "DataAgentX"}
          </span>
        </div>
        <div className="flex items-center gap-2 bg-surface-container-low border border-outline-variant px-2 py-1.5">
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

      {/* Tree */}
      <div className="flex-1 overflow-y-auto py-2" role="tree" aria-label="Runtime schema browser tree">
        {filteredTree.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-12 text-on-surface-variant">
            <Icon name="search_off" size={32} className="opacity-40" />
            <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest">No matching items</p>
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
                            const isEditingThisTable = editingTable === tableKey;
                            const isAddingColumnHere = addingColumnIn === tableKey;

                            return (
                              <div key={tableKey}>
                                {/* Table row */}
                                <div
                                  className="group flex items-center gap-1 py-1.5 px-2 hover:bg-surface-container-high transition-colors cursor-pointer"
                                  style={{ paddingLeft: "48px" }}
                                  onClick={() => toggleTable(tableKey)}
                                  role="treeitem"
                                  aria-expanded={tableExpanded}
                                >
                                  <Icon name={tableExpanded ? "expand_more" : "chevron_right"} size={14} className="text-on-surface-variant shrink-0" />
                                  <Icon name="grid_on" size={14} className="text-on-surface-variant shrink-0" />
                                  {isEditingThisTable ? (
                                    <InlineEditor
                                      initialValue={table.name}
                                      onSave={(newName) => handleRenameTable(db.name, schema.name, table.name, newName)}
                                      onCancel={() => setEditingTable(null)}
                                      placeholder="Table name..."
                                    />
                                  ) : (
                                    <span
                                      className="flex-1 text-sm text-on-surface truncate font-mono"
                                      onDoubleClick={(e) => {
                                        e.stopPropagation();
                                        setEditingTable(tableKey);
                                      }}
                                    >
                                      {table.name}
                                    </span>
                                  )}
                                  <span className="text-[10px] text-on-surface-variant font-label">
                                    {table.columns.length} cols
                                  </span>
                                  <span className="text-[10px] text-on-surface-variant/70 font-label">
                                    {formatRowCount(table.rowCountEstimate)}
                                  </span>
                                </div>

                                {/* Columns (when table is expanded) */}
                                {tableExpanded && (
                                  <div style={{ paddingLeft: "72px" }}>
                                    {table.columns.map((col, colIdx) => {
                                      const colKey = `${tableKey}.${colIdx}`;
                                      const isEditingThisCol = editingColumn === colKey;

                                      if (isEditingThisCol) {
                                        return (
                                          <div key={colKey} className="py-0.5">
                                            <EditColumnForm
                                              column={col}
                                              onSave={(name, type, nullable) =>
                                                handleUpdateColumn(db.name, schema.name, table.name, colIdx, name, type, nullable)
                                              }
                                              onCancel={() => setEditingColumn(null)}
                                            />
                                          </div>
                                        );
                                      }

                                      return (
                                        <div
                                          key={colKey}
                                          className="flex items-center gap-2 py-1 text-xs text-on-surface-variant hover:bg-surface-container-high transition-colors cursor-default"
                                          onDoubleClick={() => setEditingColumn(colKey)}
                                        >
                                          <Icon name="data_object" size={12} className="shrink-0" />
                                          <span className="font-mono text-on-surface">{col.name}</span>
                                          <span className="font-mono text-on-surface-variant/70">{col.type}</span>
                                          {col.nullable === false && (
                                            <span className="text-[9px] text-error/70 font-label">NOT NULL</span>
                                          )}
                                        </div>
                                      );
                                    })}

                                    {/* Add Column form or button */}
                                    {isAddingColumnHere ? (
                                      <AddColumnForm
                                        onAdd={(name, type, nullable) =>
                                          handleAddColumn(db.name, schema.name, table.name, name, type, nullable)
                                        }
                                        onCancel={() => setAddingColumnIn(null)}
                                      />
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setAddingColumnIn(tableKey);
                                        }}
                                        className="flex items-center gap-1.5 py-1 text-on-surface-variant hover:text-primary transition-colors"
                                      >
                                        <Icon name="add_circle_outline" size={12} className="shrink-0" />
                                        <span className="text-[10px] font-label uppercase tracking-widest">Add Column</span>
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}

                          {/* + New Table link */}
                          {addingTableIn === schemaKey ? (
                            <div style={{ paddingLeft: "48px" }}>
                              <AddTableForm
                                onAdd={(name) => handleAddTable(db.name, schema.name, name)}
                                onCancel={() => setAddingTableIn(null)}
                              />
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setAddingTableIn(schemaKey);
                              }}
                              className="flex items-center gap-2 py-1.5 px-2 text-on-surface-variant hover:text-primary hover:bg-surface-container-high transition-colors w-full"
                              style={{ paddingLeft: "48px" }}
                            >
                              <Icon name="add_circle_outline" size={14} className="shrink-0" />
                              <span className="text-[10px] font-label uppercase tracking-widest">+ New Table</span>
                            </button>
                          )}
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
