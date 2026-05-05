"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { useConnectionWizardStore } from "@/stores/connection-wizard-store";
import {
  environmentConfigs,
  type EnvironmentConfig,
  type TargetTable,
  type TargetColumn,
} from "@/lib/mock/generators/connection-wizard";
import { mockId } from "@/lib/mock/generators/helpers";

// ── Types for local created items ───────────────────────────────────────────

interface CreatedSchema {
  id: string;
  name: string;
  storageAreaId: string;
}

interface CreatedTable {
  id: string;
  name: string;
  schemaId: string; // can be existing schema ID or created schema ID
  schemaName: string;
  columns: TargetColumn[];
}

// ── EnvironmentSelectStep ───────────────────────────────────────────────────

export function EnvironmentSelectStep() {
  const selectedEnvironment = useConnectionWizardStore((s) => s.selectedEnvironment);
  const targetSchema = useConnectionWizardStore((s) => s.targetSchema);
  const targetTables = useConnectionWizardStore((s) => s.targetTables);
  const setEnvironment = useConnectionWizardStore((s) => s.setEnvironment);
  const setTargetSchema = useConnectionWizardStore((s) => s.setTargetSchema);
  const addTargetTable = useConnectionWizardStore((s) => s.addTargetTable);

  // Local UI state
  const [createdSchemas, setCreatedSchemas] = useState<CreatedSchema[]>([]);
  const [createdTables, setCreatedTables] = useState<CreatedTable[]>([]);

  const [newSchemaName, setNewSchemaName] = useState("");
  const [showNewSchemaInput, setShowNewSchemaInput] = useState<string | null>(null); // storageAreaId
  const [newTableName, setNewTableName] = useState("");
  const [showNewTableInput, setShowNewTableInput] = useState<string | null>(null); // schemaId
  const [showNewColumnInput, setShowNewColumnInput] = useState<string | null>(null); // tableId
  const [newColumnName, setNewColumnName] = useState("");
  const [newColumnType, setNewColumnType] = useState("STRING");
  const [newColumnNullable, setNewColumnNullable] = useState(true);

  const [expandedStorageAreas, setExpandedStorageAreas] = useState<string[]>([]);
  const [expandedSchemas, setExpandedSchemas] = useState<string[]>([]);
  const [expandedTables, setExpandedTables] = useState<string[]>([]);

  const handleSelectEnvironment = (env: EnvironmentConfig) => {
    setEnvironment(env);
    setExpandedStorageAreas(env.storageAreas.map((sa) => sa.id));
  };

  const handleToggleTargetTableSelection = (table: { id: string; name: string; schema: string; columns: TargetColumn[] }) => {
    const isAlreadySelected = targetTables.some((t) => t.id === table.id);
    if (isAlreadySelected) {
      // Remove from store
      const { removeTargetTable } = useConnectionWizardStore.getState();
      removeTargetTable(table.id);
    } else {
      // Add to store
      addTargetTable({ id: table.id, name: table.name, schema: table.schema, columns: table.columns });
    }
  };

  const handleSelectSchema = (schemaName: string) => {
    setTargetSchema(schemaName);
  };

  const handleCreateSchema = (storageAreaId: string) => {
    if (!newSchemaName.trim()) return;
    const schema: CreatedSchema = {
      id: mockId("tschema"),
      name: newSchemaName.trim(),
      storageAreaId,
    };
    setCreatedSchemas((prev) => [...prev, schema]);
    setTargetSchema(newSchemaName.trim());
    setExpandedSchemas((prev) => [...prev, schema.id]);
    setNewSchemaName("");
    setShowNewSchemaInput(null);
  };

  const handleCreateTable = (schemaId: string, schemaName: string) => {
    if (!newTableName.trim()) return;
    const table: CreatedTable = {
      id: mockId("ttbl"),
      name: newTableName.trim(),
      schemaId,
      schemaName,
      columns: [],
    };
    setCreatedTables((prev) => [...prev, table]);
    // Also add to the wizard store
    const targetTable: TargetTable = {
      id: table.id,
      name: table.name,
      schema: schemaName,
      columns: [],
    };
    addTargetTable(targetTable);
    setExpandedTables((prev) => [...prev, table.id]);
    setNewTableName("");
    setShowNewTableInput(null);
  };

  const handleCreateColumn = (tableId: string) => {
    if (!newColumnName.trim()) return;
    const col: TargetColumn = {
      id: mockId("tcol"),
      name: newColumnName.trim(),
      dataType: newColumnType,
      nullable: newColumnNullable,
    };
    // Update local created tables
    setCreatedTables((prev) =>
      prev.map((t) =>
        t.id === tableId ? { ...t, columns: [...t.columns, col] } : t
      )
    );
    // Update the wizard store target table
    const existingStoreTable = targetTables.find((t) => t.id === tableId);
    if (existingStoreTable) {
      const updated: TargetTable = {
        ...existingStoreTable,
        columns: [...existingStoreTable.columns, col],
      };
      addTargetTable(updated);
    }
    setNewColumnName("");
    setNewColumnType("STRING");
    setNewColumnNullable(true);
    setShowNewColumnInput(null);
  };

  const toggleStorageArea = (id: string) => {
    setExpandedStorageAreas((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };
  const toggleSchema = (id: string) => {
    setExpandedSchemas((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };
  const toggleTable = (id: string) => {
    setExpandedTables((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const typeIconMap: Record<EnvironmentConfig["type"], string> = {
    databricks: "hub",
    snowflake: "ac_unit",
    dataagentx: "smart_toy",
  };
  const typeLabelMap: Record<EnvironmentConfig["type"], string> = {
    databricks: "Databricks",
    snowflake: "Snowflake",
    dataagentx: "DataAgentX",
  };

  const dataTypes = ["STRING", "INTEGER", "BIGINT", "DECIMAL", "BOOLEAN", "TIMESTAMP", "DATE", "JSON", "FLOAT"];

  return (
    <div className="p-6">
      <div className="mb-4">
        <h3 className="font-headline text-[length:var(--text-headline-sm)] font-bold text-on-surface">
          Select Target Environment
        </h3>
        <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mt-1">
          Choose where your data will be stored and configure the target schema.
        </p>
      </div>

      {/* Environment Cards */}
      <div className="grid grid-cols-1 gap-3 mb-6">
        {environmentConfigs.map((env) => {
          const isSelected = selectedEnvironment?.id === env.id;
          return (
            <button
              key={env.id}
              type="button"
              onClick={() => handleSelectEnvironment(env)}
              className={`flex items-center gap-4 w-full p-4 text-left border-2 transition-colors ${
                isSelected
                  ? "border-primary bg-primary/5"
                  : "border-outline-variant/30 bg-surface-container hover:border-outline-variant hover:bg-surface-container-high"
              }`}
              aria-pressed={isSelected}
            >
              <div className={`w-10 h-10 flex items-center justify-center shrink-0 ${isSelected ? "bg-primary text-on-primary" : "bg-surface-container-high text-on-surface-variant"}`}>
                <Icon name={typeIconMap[env.type]} size={20} />
              </div>
              <div className="flex-1 min-w-0">
                <p className={`font-label text-[length:var(--text-label-lg)] font-medium truncate ${isSelected ? "text-primary" : "text-on-surface"}`}>{env.name}</p>
                <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">{typeLabelMap[env.type]}</p>
              </div>
              {isSelected && <Icon name="check_circle" filled size={20} className="text-primary shrink-0" />}
            </button>
          );
        })}
      </div>

      {/* Storage Areas & Schema Tree */}
      {selectedEnvironment && (
        <div className="border-2 border-outline-variant/30 bg-surface-container p-4">
          <h4 className="font-label text-[length:var(--text-label-lg)] font-medium text-on-surface mb-3">
            Storage Areas
          </h4>

          {selectedEnvironment.storageAreas.map((storageArea) => {
            const userSchemas = createdSchemas.filter((s) => s.storageAreaId === storageArea.id);

            return (
              <div key={storageArea.id} className="mb-3">
                {/* Storage Area Header */}
                <button
                  type="button"
                  onClick={() => toggleStorageArea(storageArea.id)}
                  className="flex items-center gap-2 w-full text-left py-1 hover:bg-surface-container-high px-2 transition-colors"
                >
                  <Icon name={expandedStorageAreas.includes(storageArea.id) ? "expand_more" : "chevron_right"} size={18} className="text-on-surface-variant" />
                  <Icon name="storage" size={16} className="text-on-surface-variant" />
                  <span className="font-label text-[length:var(--text-label-md)] text-on-surface">{storageArea.name}</span>
                </button>

                {expandedStorageAreas.includes(storageArea.id) && (
                  <div className="ml-6 mt-1">
                    {/* Existing schemas */}
                    {storageArea.schemas.map((schema) => {
                      const userTables = createdTables.filter((t) => t.schemaId === schema.id);
                      return (
                        <SchemaNode
                          key={schema.id}
                          schemaId={schema.id}
                          schemaName={schema.name}
                          existingTables={schema.tables}
                          userTables={userTables}
                          targetSchema={targetSchema}
                          selectedTargetTableIds={targetTables.map((t) => t.id)}
                          expandedSchemas={expandedSchemas}
                          expandedTables={expandedTables}
                          showNewTableInput={showNewTableInput}
                          showNewColumnInput={showNewColumnInput}
                          newTableName={newTableName}
                          newColumnName={newColumnName}
                          newColumnType={newColumnType}
                          newColumnNullable={newColumnNullable}
                          dataTypes={dataTypes}
                          onSelectSchema={handleSelectSchema}
                          onToggleSchema={toggleSchema}
                          onToggleTable={toggleTable}
                          onToggleTableSelection={handleToggleTargetTableSelection}
                          onSetShowNewTableInput={setShowNewTableInput}
                          onSetNewTableName={setNewTableName}
                          onCreateTable={handleCreateTable}
                          onSetShowNewColumnInput={setShowNewColumnInput}
                          onSetNewColumnName={setNewColumnName}
                          onSetNewColumnType={setNewColumnType}
                          onSetNewColumnNullable={setNewColumnNullable}
                          onCreateColumn={handleCreateColumn}
                        />
                      );
                    })}

                    {/* User-created schemas */}
                    {userSchemas.map((schema) => {
                      const userTables = createdTables.filter((t) => t.schemaId === schema.id);
                      return (
                        <SchemaNode
                          key={schema.id}
                          schemaId={schema.id}
                          schemaName={schema.name}
                          existingTables={[]}
                          userTables={userTables}
                          targetSchema={targetSchema}
                          selectedTargetTableIds={targetTables.map((t) => t.id)}
                          expandedSchemas={expandedSchemas}
                          expandedTables={expandedTables}
                          showNewTableInput={showNewTableInput}
                          showNewColumnInput={showNewColumnInput}
                          newTableName={newTableName}
                          newColumnName={newColumnName}
                          newColumnType={newColumnType}
                          newColumnNullable={newColumnNullable}
                          dataTypes={dataTypes}
                          onSelectSchema={handleSelectSchema}
                          onToggleSchema={toggleSchema}
                          onToggleTable={toggleTable}
                          onToggleTableSelection={handleToggleTargetTableSelection}
                          onSetShowNewTableInput={setShowNewTableInput}
                          onSetNewTableName={setNewTableName}
                          onCreateTable={handleCreateTable}
                          onSetShowNewColumnInput={setShowNewColumnInput}
                          onSetNewColumnName={setNewColumnName}
                          onSetNewColumnType={setNewColumnType}
                          onSetNewColumnNullable={setNewColumnNullable}
                          onCreateColumn={handleCreateColumn}
                          isNew
                        />
                      );
                    })}

                    {/* New Schema button/input */}
                    {showNewSchemaInput === storageArea.id ? (
                      <div className="flex items-center gap-2 mt-2">
                        <input
                          type="text"
                          value={newSchemaName}
                          onChange={(e) => setNewSchemaName(e.target.value)}
                          placeholder="Schema name"
                          className="flex-1 px-2 py-1 border-2 border-outline-variant/30 bg-surface font-body text-[length:var(--text-body-sm)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none"
                          onKeyDown={(e) => {
                            if (e.key === "Enter") handleCreateSchema(storageArea.id);
                            if (e.key === "Escape") setShowNewSchemaInput(null);
                          }}
                          autoFocus
                        />
                        <button type="button" onClick={() => handleCreateSchema(storageArea.id)} className="px-2 py-1 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)]">Add</button>
                        <button type="button" onClick={() => setShowNewSchemaInput(null)} className="px-2 py-1 border-2 border-outline-variant/30 text-on-surface font-label text-[length:var(--text-label-sm)]">Cancel</button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowNewSchemaInput(storageArea.id)}
                        className="flex items-center gap-1 mt-2 px-2 py-1 text-primary hover:bg-primary/5 transition-colors font-label text-[length:var(--text-label-sm)]"
                      >
                        <Icon name="add" size={16} />
                        <span>New Schema</span>
                      </button>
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
}


// ── SchemaNode ──────────────────────────────────────────────────────────────

interface SchemaNodeProps {
  schemaId: string;
  schemaName: string;
  existingTables: { id: string; name: string; schema: string; columns: TargetColumn[] }[];
  userTables: { id: string; name: string; schemaId: string; schemaName: string; columns: TargetColumn[] }[];
  targetSchema: string | null;
  selectedTargetTableIds: string[];
  expandedSchemas: string[];
  expandedTables: string[];
  showNewTableInput: string | null;
  showNewColumnInput: string | null;
  newTableName: string;
  newColumnName: string;
  newColumnType: string;
  newColumnNullable: boolean;
  dataTypes: string[];
  onSelectSchema: (name: string) => void;
  onToggleSchema: (id: string) => void;
  onToggleTable: (id: string) => void;
  onToggleTableSelection: (table: { id: string; name: string; schema: string; columns: TargetColumn[] }) => void;
  onSetShowNewTableInput: (id: string | null) => void;
  onSetNewTableName: (name: string) => void;
  onCreateTable: (schemaId: string, schemaName: string) => void;
  onSetShowNewColumnInput: (id: string | null) => void;
  onSetNewColumnName: (name: string) => void;
  onSetNewColumnType: (type: string) => void;
  onSetNewColumnNullable: (nullable: boolean) => void;
  onCreateColumn: (tableId: string) => void;
  isNew?: boolean;
}

function SchemaNode({
  schemaId, schemaName, existingTables, userTables, targetSchema, selectedTargetTableIds,
  expandedSchemas, expandedTables, showNewTableInput, showNewColumnInput,
  newTableName, newColumnName, newColumnType, newColumnNullable, dataTypes,
  onSelectSchema, onToggleSchema, onToggleTable, onToggleTableSelection,
  onSetShowNewTableInput, onSetNewTableName, onCreateTable,
  onSetShowNewColumnInput, onSetNewColumnName, onSetNewColumnType, onSetNewColumnNullable, onCreateColumn,
  isNew,
}: SchemaNodeProps) {
  const isExpanded = expandedSchemas.includes(schemaId);
  const isSelected = targetSchema === schemaName;
  const allTables = [...existingTables, ...userTables.map((t) => ({ id: t.id, name: t.name, schema: t.schemaName, columns: t.columns }))];

  return (
    <div className="mb-2">
      {/* Schema Header */}
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => onToggleSchema(schemaId)} className="flex items-center gap-1 hover:bg-surface-container-high px-1 transition-colors">
          <Icon name={isExpanded ? "expand_more" : "chevron_right"} size={16} className="text-on-surface-variant" />
          <Icon name="schema" size={14} className="text-on-surface-variant" />
        </button>
        <button
          type="button"
          onClick={() => onSelectSchema(schemaName)}
          className={`font-body text-[length:var(--text-body-sm)] px-2 py-0.5 transition-colors ${
            isSelected ? "text-primary font-medium bg-primary/10" : "text-on-surface hover:text-primary"
          }`}
        >
          {schemaName}
        </button>
        {isNew && (
          <span className="px-1.5 py-0.5 text-[9px] font-label font-medium bg-tertiary/10 text-tertiary border border-tertiary/30">NEW</span>
        )}
      </div>

      {/* Tables */}
      {isExpanded && (
        <div className="ml-6 mt-1">
          {allTables.map((table) => (
            <TableNode
              key={table.id}
              tableId={table.id}
              tableName={table.name}
              columns={table.columns}
              schemaName={schemaName}
              expandedTables={expandedTables}
              showNewColumnInput={showNewColumnInput}
              newColumnName={newColumnName}
              newColumnType={newColumnType}
              newColumnNullable={newColumnNullable}
              dataTypes={dataTypes}
              isSelected={selectedTargetTableIds.includes(table.id)}
              onToggleTable={onToggleTable}
              onToggleTableSelection={onToggleTableSelection}
              onSetShowNewColumnInput={onSetShowNewColumnInput}
              onSetNewColumnName={onSetNewColumnName}
              onSetNewColumnType={onSetNewColumnType}
              onSetNewColumnNullable={onSetNewColumnNullable}
              onCreateColumn={onCreateColumn}
              isUserCreated={userTables.some((t) => t.id === table.id)}
            />
          ))}

          {/* New Table input — always show at end of schema */}
          {showNewTableInput === schemaId ? (
            <div className="flex items-center gap-2 mt-2 ml-1">
              <input
                type="text"
                value={newTableName}
                onChange={(e) => onSetNewTableName(e.target.value)}
                placeholder="Table name"
                className="flex-1 px-2 py-1 border-2 border-outline-variant/30 bg-surface font-body text-[length:var(--text-body-sm)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none"
                onKeyDown={(e) => {
                  if (e.key === "Enter") onCreateTable(schemaId, schemaName);
                  if (e.key === "Escape") onSetShowNewTableInput(null);
                }}
                autoFocus
              />
              <button type="button" onClick={() => onCreateTable(schemaId, schemaName)} className="px-2 py-1 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)]">Add</button>
              <button type="button" onClick={() => onSetShowNewTableInput(null)} className="px-2 py-1 border-2 border-outline-variant/30 text-on-surface font-label text-[length:var(--text-label-sm)]">Cancel</button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onSetShowNewTableInput(schemaId)}
              className="flex items-center gap-1 mt-2 ml-1 px-2 py-1 text-primary hover:bg-primary/5 transition-colors font-label text-[length:var(--text-label-sm)]"
            >
              <Icon name="add" size={16} />
              <span>New Table</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ── TableNode ───────────────────────────────────────────────────────────────

interface TableNodeProps {
  tableId: string;
  tableName: string;
  columns: TargetColumn[];
  expandedTables: string[];
  showNewColumnInput: string | null;
  newColumnName: string;
  newColumnType: string;
  newColumnNullable: boolean;
  dataTypes: string[];
  isSelected: boolean;
  onToggleTable: (id: string) => void;
  onToggleTableSelection: (table: { id: string; name: string; schema: string; columns: TargetColumn[] }) => void;
  schemaName: string;
  onSetShowNewColumnInput: (id: string | null) => void;
  onSetNewColumnName: (name: string) => void;
  onSetNewColumnType: (type: string) => void;
  onSetNewColumnNullable: (nullable: boolean) => void;
  onCreateColumn: (tableId: string) => void;
  isUserCreated?: boolean;
}

function TableNode({
  tableId, tableName, columns, expandedTables,
  showNewColumnInput, newColumnName, newColumnType, newColumnNullable, dataTypes,
  isSelected, onToggleTable, onToggleTableSelection, schemaName,
  onSetShowNewColumnInput, onSetNewColumnName, onSetNewColumnType, onSetNewColumnNullable, onCreateColumn,
  isUserCreated,
}: TableNodeProps) {
  const isExpanded = expandedTables.includes(tableId);

  return (
    <div className="mb-1">
      {/* Table Header */}
      <div className="flex items-center gap-2 w-full py-0.5 hover:bg-surface-container-high px-1 transition-colors">
        <button type="button" onClick={() => onToggleTable(tableId)} className="shrink-0">
          <Icon name={isExpanded ? "expand_more" : "chevron_right"} size={14} className="text-on-surface-variant" />
        </button>
        <input
          type="checkbox"
          checked={isSelected}
          onChange={() => onToggleTableSelection({ id: tableId, name: tableName, schema: schemaName, columns })}
          className="w-4 h-4 shrink-0 accent-primary cursor-pointer"
          aria-label={`Select table ${tableName}`}
        />
        <Icon name="table_chart" size={14} className="text-on-surface-variant" />
        <span className="font-body text-[length:var(--text-body-sm)] text-on-surface">{tableName}</span>
        {isUserCreated && (
          <span className="px-1.5 py-0.5 text-[9px] font-label font-medium bg-tertiary/10 text-tertiary border border-tertiary/30 ml-1">NEW</span>
        )}
        <span className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant/60 ml-auto">{columns.length} cols</span>
      </div>

      {/* Columns */}
      {isExpanded && (
        <div className="ml-8 mt-1">
          {columns.map((col) => (
            <div key={col.id} className="flex items-center gap-2 py-0.5 px-1">
              <Icon name="view_column" size={12} className="text-on-surface-variant" />
              <span className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">{col.name}</span>
              <span className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant/60 ml-auto">{col.dataType}</span>
              {col.nullable && (
                <span className="px-1 py-0.5 text-[9px] font-label bg-surface-container-high text-on-surface-variant border border-outline-variant/30">NULL</span>
              )}
            </div>
          ))}

          {/* New Column form */}
          {showNewColumnInput === tableId ? (
            <div className="mt-2 p-2 border-2 border-primary/20 bg-primary/5 space-y-2">
              <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Add Column</p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newColumnName}
                  onChange={(e) => onSetNewColumnName(e.target.value)}
                  placeholder="Column name"
                  className="flex-1 px-2 py-1 border-2 border-outline-variant/30 bg-surface font-body text-[length:var(--text-body-sm)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") onCreateColumn(tableId);
                    if (e.key === "Escape") onSetShowNewColumnInput(null);
                  }}
                  autoFocus
                />
                <select
                  value={newColumnType}
                  onChange={(e) => onSetNewColumnType(e.target.value)}
                  className="px-2 py-1 border-2 border-outline-variant/30 bg-surface font-body text-[length:var(--text-body-sm)] text-on-surface focus:border-primary focus:outline-none"
                >
                  {dataTypes.map((dt) => (
                    <option key={dt} value={dt}>{dt}</option>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newColumnNullable}
                    onChange={(e) => onSetNewColumnNullable(e.target.checked)}
                    className="w-4 h-4 accent-primary"
                  />
                  <span className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">Nullable</span>
                </label>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => onCreateColumn(tableId)} className="px-2 py-1 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)]">Add</button>
                  <button type="button" onClick={() => onSetShowNewColumnInput(null)} className="px-2 py-1 border-2 border-outline-variant/30 text-on-surface font-label text-[length:var(--text-label-sm)]">Cancel</button>
                </div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onSetShowNewColumnInput(tableId)}
              className="flex items-center gap-1 mt-1 px-1 py-0.5 text-primary hover:bg-primary/5 transition-colors font-label text-[length:var(--text-label-sm)]"
            >
              <Icon name="add" size={14} />
              <span>New Column</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
