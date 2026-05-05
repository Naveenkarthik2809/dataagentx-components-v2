"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { useConnectionWizardStore } from "@/stores/connection-wizard-store";
import {
  environmentConfigs,
  type EnvironmentConfig,
  type TargetTable,
} from "@/lib/mock/generators/connection-wizard";
import { mockId } from "@/lib/mock/generators/helpers";

// ── EnvironmentSelectStep ───────────────────────────────────────────────────

export function EnvironmentSelectStep() {
  const selectedEnvironment = useConnectionWizardStore(
    (s) => s.selectedEnvironment
  );
  const targetSchema = useConnectionWizardStore((s) => s.targetSchema);
  const targetTables = useConnectionWizardStore((s) => s.targetTables);
  const setEnvironment = useConnectionWizardStore((s) => s.setEnvironment);
  const setTargetSchema = useConnectionWizardStore((s) => s.setTargetSchema);
  const addTargetTable = useConnectionWizardStore((s) => s.addTargetTable);

  // Local UI state
  const [newSchemaName, setNewSchemaName] = useState("");
  const [showNewSchemaInput, setShowNewSchemaInput] = useState(false);
  const [newTableName, setNewTableName] = useState("");
  const [showNewTableInput, setShowNewTableInput] = useState(false);
  const [newColumnName, setNewColumnName] = useState("");
  const [showNewColumnInput, setShowNewColumnInput] = useState<string | null>(
    null
  );
  const [expandedStorageAreas, setExpandedStorageAreas] = useState<string[]>(
    []
  );
  const [expandedSchemas, setExpandedSchemas] = useState<string[]>([]);
  const [expandedTables, setExpandedTables] = useState<string[]>([]);

  const handleSelectEnvironment = (env: EnvironmentConfig) => {
    setEnvironment(env);
    // Auto-expand all storage areas when environment is selected
    setExpandedStorageAreas(env.storageAreas.map((sa) => sa.id));
  };

  const handleSelectSchema = (schemaName: string) => {
    setTargetSchema(schemaName);
  };

  const handleCreateSchema = () => {
    if (!newSchemaName.trim()) return;
    setTargetSchema(newSchemaName.trim());
    setNewSchemaName("");
    setShowNewSchemaInput(false);
  };

  const handleCreateTable = () => {
    if (!newTableName.trim() || !targetSchema) return;
    const table: TargetTable = {
      id: mockId("ttbl"),
      name: newTableName.trim(),
      schema: targetSchema,
      columns: [],
    };
    addTargetTable(table);
    setNewTableName("");
    setShowNewTableInput(false);
  };

  const handleCreateColumn = (tableId: string) => {
    if (!newColumnName.trim()) return;
    // Add column to the target table in the store by creating a new table entry
    // with the column appended (since the store uses addTargetTable)
    const existingTable = targetTables.find((t) => t.id === tableId);
    if (existingTable) {
      const updatedTable: TargetTable = {
        ...existingTable,
        columns: [
          ...existingTable.columns,
          {
            id: mockId("tcol"),
            name: newColumnName.trim(),
            dataType: "STRING",
            nullable: true,
          },
        ],
      };
      // We add the updated table as a new entry (the UI will show the latest)
      addTargetTable(updatedTable);
    }
    setNewColumnName("");
    setShowNewColumnInput(null);
  };

  const toggleStorageArea = (storageId: string) => {
    setExpandedStorageAreas((prev) =>
      prev.includes(storageId)
        ? prev.filter((id) => id !== storageId)
        : [...prev, storageId]
    );
  };

  const toggleSchema = (schemaId: string) => {
    setExpandedSchemas((prev) =>
      prev.includes(schemaId)
        ? prev.filter((id) => id !== schemaId)
        : [...prev, schemaId]
    );
  };

  const toggleTable = (tableId: string) => {
    setExpandedTables((prev) =>
      prev.includes(tableId)
        ? prev.filter((id) => id !== tableId)
        : [...prev, tableId]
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
              aria-label={`Select ${env.name} environment`}
            >
              {/* Environment Icon */}
              <div
                className={`w-10 h-10 flex items-center justify-center shrink-0 ${
                  isSelected
                    ? "bg-primary text-on-primary"
                    : "bg-surface-container-high text-on-surface-variant"
                }`}
              >
                <Icon name={typeIconMap[env.type]} size={20} />
              </div>

              {/* Environment Info */}
              <div className="flex-1 min-w-0">
                <p
                  className={`font-label text-[length:var(--text-label-lg)] font-medium truncate ${
                    isSelected ? "text-primary" : "text-on-surface"
                  }`}
                >
                  {env.name}
                </p>
                <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
                  {typeLabelMap[env.type]}
                </p>
              </div>

              {/* Selection indicator */}
              {isSelected && (
                <div className="shrink-0">
                  <Icon
                    name="check_circle"
                    filled
                    size={20}
                    className="text-primary"
                  />
                </div>
              )}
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

          {selectedEnvironment.storageAreas.map((storageArea) => (
            <div key={storageArea.id} className="mb-3">
              {/* Storage Area Header */}
              <button
                type="button"
                onClick={() => toggleStorageArea(storageArea.id)}
                className="flex items-center gap-2 w-full text-left py-1 hover:bg-surface-container-high px-2 transition-colors"
              >
                <Icon
                  name={
                    expandedStorageAreas.includes(storageArea.id)
                      ? "expand_more"
                      : "chevron_right"
                  }
                  size={18}
                  className="text-on-surface-variant"
                />
                <Icon
                  name="storage"
                  size={16}
                  className="text-on-surface-variant"
                />
                <span className="font-label text-[length:var(--text-label-md)] text-on-surface">
                  {storageArea.name}
                </span>
              </button>

              {/* Schemas */}
              {expandedStorageAreas.includes(storageArea.id) && (
                <div className="ml-6 mt-1">
                  {storageArea.schemas.map((schema) => (
                    <div key={schema.id} className="mb-2">
                      {/* Schema Header */}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleSchema(schema.id)}
                          className="flex items-center gap-1 hover:bg-surface-container-high px-1 transition-colors"
                        >
                          <Icon
                            name={
                              expandedSchemas.includes(schema.id)
                                ? "expand_more"
                                : "chevron_right"
                            }
                            size={16}
                            className="text-on-surface-variant"
                          />
                          <Icon
                            name="schema"
                            size={14}
                            className="text-on-surface-variant"
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSelectSchema(schema.name)}
                          className={`font-body text-[length:var(--text-body-sm)] px-2 py-0.5 transition-colors ${
                            targetSchema === schema.name
                              ? "text-primary font-medium bg-primary/10"
                              : "text-on-surface hover:text-primary"
                          }`}
                        >
                          {schema.name}
                        </button>
                      </div>

                      {/* Tables */}
                      {expandedSchemas.includes(schema.id) && (
                        <div className="ml-6 mt-1">
                          {schema.tables.map((table) => (
                            <div key={table.id} className="mb-1">
                              {/* Table Header */}
                              <button
                                type="button"
                                onClick={() => toggleTable(table.id)}
                                className="flex items-center gap-2 w-full text-left py-0.5 hover:bg-surface-container-high px-1 transition-colors"
                              >
                                <Icon
                                  name={
                                    expandedTables.includes(table.id)
                                      ? "expand_more"
                                      : "chevron_right"
                                  }
                                  size={14}
                                  className="text-on-surface-variant"
                                />
                                <Icon
                                  name="table_chart"
                                  size={14}
                                  className="text-on-surface-variant"
                                />
                                <span className="font-body text-[length:var(--text-body-sm)] text-on-surface">
                                  {table.name}
                                </span>
                              </button>

                              {/* Columns */}
                              {expandedTables.includes(table.id) && (
                                <div className="ml-8 mt-1">
                                  {table.columns.map((col) => (
                                    <div
                                      key={col.id}
                                      className="flex items-center gap-2 py-0.5 px-1"
                                    >
                                      <Icon
                                        name="view_column"
                                        size={12}
                                        className="text-on-surface-variant"
                                      />
                                      <span className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
                                        {col.name}
                                      </span>
                                      <span className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant/60 ml-auto">
                                        {col.dataType}
                                      </span>
                                    </div>
                                  ))}

                                  {/* Create New Column */}
                                  {showNewColumnInput === table.id ? (
                                    <div className="flex items-center gap-2 mt-1">
                                      <input
                                        type="text"
                                        value={newColumnName}
                                        onChange={(e) =>
                                          setNewColumnName(e.target.value)
                                        }
                                        placeholder="Column name"
                                        className="flex-1 px-2 py-1 border-2 border-outline-variant/30 bg-surface font-body text-[length:var(--text-body-sm)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none"
                                        onKeyDown={(e) => {
                                          if (e.key === "Enter")
                                            handleCreateColumn(table.id);
                                          if (e.key === "Escape")
                                            setShowNewColumnInput(null);
                                        }}
                                        autoFocus
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleCreateColumn(table.id)
                                        }
                                        className="px-2 py-1 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)]"
                                      >
                                        Add
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setShowNewColumnInput(null)
                                        }
                                        className="px-2 py-1 border-2 border-outline-variant/30 text-on-surface font-label text-[length:var(--text-label-sm)]"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setShowNewColumnInput(table.id)
                                      }
                                      className="flex items-center gap-1 mt-1 px-1 py-0.5 text-primary hover:bg-primary/5 transition-colors font-label text-[length:var(--text-label-sm)]"
                                    >
                                      <Icon name="add" size={14} />
                                      <span>New Column</span>
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          ))}

                          {/* Create New Table (within selected schema) */}
                          {targetSchema === schema.name && (
                            <>
                              {showNewTableInput ? (
                                <div className="flex items-center gap-2 mt-2 ml-1">
                                  <input
                                    type="text"
                                    value={newTableName}
                                    onChange={(e) =>
                                      setNewTableName(e.target.value)
                                    }
                                    placeholder="Table name"
                                    className="flex-1 px-2 py-1 border-2 border-outline-variant/30 bg-surface font-body text-[length:var(--text-body-sm)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none"
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter")
                                        handleCreateTable();
                                      if (e.key === "Escape")
                                        setShowNewTableInput(false);
                                    }}
                                    autoFocus
                                  />
                                  <button
                                    type="button"
                                    onClick={handleCreateTable}
                                    className="px-2 py-1 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)]"
                                  >
                                    Add
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setShowNewTableInput(false)
                                    }
                                    className="px-2 py-1 border-2 border-outline-variant/30 text-on-surface font-label text-[length:var(--text-label-sm)]"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setShowNewTableInput(true)}
                                  className="flex items-center gap-1 mt-2 ml-1 px-2 py-1 text-primary hover:bg-primary/5 transition-colors font-label text-[length:var(--text-label-sm)]"
                                >
                                  <Icon name="add" size={16} />
                                  <span>New Table</span>
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  ))}

                  {/* Create New Schema */}
                  {showNewSchemaInput ? (
                    <div className="flex items-center gap-2 mt-2">
                      <input
                        type="text"
                        value={newSchemaName}
                        onChange={(e) => setNewSchemaName(e.target.value)}
                        placeholder="Schema name"
                        className="flex-1 px-2 py-1 border-2 border-outline-variant/30 bg-surface font-body text-[length:var(--text-body-sm)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none"
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleCreateSchema();
                          if (e.key === "Escape")
                            setShowNewSchemaInput(false);
                        }}
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={handleCreateSchema}
                        className="px-2 py-1 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)]"
                      >
                        Add
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowNewSchemaInput(false)}
                        className="px-2 py-1 border-2 border-outline-variant/30 text-on-surface font-label text-[length:var(--text-label-sm)]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowNewSchemaInput(true)}
                      className="flex items-center gap-1 mt-2 px-2 py-1 text-primary hover:bg-primary/5 transition-colors font-label text-[length:var(--text-label-sm)]"
                    >
                      <Icon name="add" size={16} />
                      <span>New Schema</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}

          {/* Newly created target tables display */}
          {targetTables.length > 0 && (
            <div className="mt-4 pt-3 border-t-2 border-outline-variant/30">
              <h5 className="font-label text-[length:var(--text-label-md)] font-medium text-on-surface mb-2">
                New Target Tables
              </h5>
              {targetTables.map((table) => (
                <div
                  key={table.id}
                  className="flex items-center gap-2 py-1 px-2"
                >
                  <Icon
                    name="table_chart"
                    size={14}
                    className="text-primary"
                  />
                  <span className="font-body text-[length:var(--text-body-sm)] text-on-surface">
                    {table.schema}.{table.name}
                  </span>
                  <span className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant/60 ml-auto">
                    {table.columns.length} columns
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
