"use client";

import React, { useState } from "react";
import { Icon } from "@/components/ui/icon";
import type { ColumnDef } from "@/lib/pipeline-workspace/types";

/** Common SQL column types for the type selector */
const COLUMN_TYPE_OPTIONS = [
  "INTEGER",
  "BIGINT",
  "SMALLINT",
  "DECIMAL",
  "FLOAT",
  "DOUBLE",
  "STRING",
  "VARCHAR",
  "CHAR",
  "TEXT",
  "BOOLEAN",
  "TIMESTAMP",
  "DATE",
  "TIME",
  "BINARY",
  "VARIANT",
  "OBJECT",
  "ARRAY",
  "UUID",
  "JSONB",
  "JSON",
];

export interface ColumnTreeEditorProps {
  columns: ColumnDef[];
  onAdd: (column: ColumnDef) => void;
  onUpdate: (index: number, column: ColumnDef) => void;
  onRemove: (index: number) => void;
  onToggleSelect: (index: number) => void;
  onSelectAll: () => void;
  onDeselectAll: () => void;
  readOnly?: boolean;
}

export function ColumnTreeEditor({
  columns,
  onAdd,
  onUpdate,
  onRemove,
  onToggleSelect,
  onSelectAll,
  onDeselectAll,
  readOnly = false,
}: ColumnTreeEditorProps) {
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editType, setEditType] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState("");

  const selectedCount = columns.filter((c) => c.selected).length;

  const handleStartEdit = (index: number) => {
    if (readOnly) return;
    setEditingIndex(index);
    setEditName(columns[index].name);
    setEditType(columns[index].type);
  };

  const handleSaveEdit = () => {
    if (editingIndex === null) return;
    const col = columns[editingIndex];
    onUpdate(editingIndex, {
      ...col,
      name: editName.trim() || col.name,
      type: editType.trim() || col.type,
    });
    setEditingIndex(null);
    setEditName("");
    setEditType("");
  };

  const handleCancelEdit = () => {
    setEditingIndex(null);
    setEditName("");
    setEditType("");
  };

  const handleAddColumn = () => {
    const trimmedName = newName.trim();
    const trimmedType = newType.trim();
    if (!trimmedName || !trimmedType) return;
    onAdd({
      name: trimmedName,
      type: trimmedType,
      nullable: true,
      isPii: false,
      selected: true,
    });
    setNewName("");
    setNewType("");
    setIsAdding(false);
  };

  const handleCancelAdd = () => {
    setNewName("");
    setNewType("");
    setIsAdding(false);
  };

  const handleKeyDownEdit = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleSaveEdit();
    if (e.key === "Escape") handleCancelEdit();
  };

  const handleKeyDownAdd = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleAddColumn();
    if (e.key === "Escape") handleCancelAdd();
  };

  return (
    <div className="space-y-2">
      {/* Summary bar */}
      <div className="flex items-center justify-between px-3 py-2 bg-gray-50 border border-gray-200 rounded">
        <span className="text-xs font-medium text-gray-700">
          {selectedCount}/{columns.length} column{columns.length !== 1 ? "s" : ""} selected
        </span>
        {!readOnly && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onSelectAll}
              className="text-xs text-blue-600 hover:text-blue-700 font-medium"
            >
              Select All
            </button>
            <button
              type="button"
              onClick={onDeselectAll}
              className="text-xs text-gray-500 hover:text-gray-700 font-medium"
            >
              Deselect All
            </button>
          </div>
        )}
      </div>

      {/* Column list */}
      <div className="border border-gray-200 rounded overflow-hidden">
        {columns.length === 0 && !isAdding && (
          <div className="px-3 py-4 text-center text-xs text-gray-400">
            No columns defined. Click &quot;Add Column&quot; to get started.
          </div>
        )}

        {columns.map((col, index) => (
          <div
            key={`${col.name}-${index}`}
            className="flex items-center gap-2 px-3 py-1.5 border-b border-gray-100 last:border-b-0 hover:bg-gray-50 transition-colors"
          >
            {/* Checkbox */}
            <input
              type="checkbox"
              checked={col.selected ?? false}
              onChange={() => onToggleSelect(index)}
              disabled={readOnly}
              className="h-3.5 w-3.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              aria-label={`Select column ${col.name}`}
            />

            {editingIndex === index ? (
              /* Editing mode */
              <>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  onKeyDown={handleKeyDownEdit}
                  className="flex-1 min-w-0 rounded border border-blue-300 bg-white px-2 py-0.5 text-xs text-gray-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  placeholder="Column name"
                  autoFocus
                />
                <select
                  value={editType}
                  onChange={(e) => setEditType(e.target.value)}
                  onKeyDown={handleKeyDownEdit}
                  className="w-28 rounded border border-blue-300 bg-white px-1 py-0.5 text-xs font-mono text-gray-700 focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="">Type...</option>
                  {COLUMN_TYPE_OPTIONS.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleSaveEdit}
                  className="flex-shrink-0 text-green-600 hover:text-green-700"
                  aria-label="Save edit"
                >
                  <Icon name="check" size={14} />
                </button>
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="flex-shrink-0 text-gray-400 hover:text-gray-600"
                  aria-label="Cancel edit"
                >
                  <Icon name="close" size={14} />
                </button>
              </>
            ) : (
              /* Display mode */
              <>
                <span
                  className="flex-1 min-w-0 text-xs text-gray-700 truncate cursor-pointer"
                  onClick={() => handleStartEdit(index)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleStartEdit(index);
                  }}
                >
                  {col.name}
                </span>
                <span className="text-xs text-gray-400 font-mono">
                  {col.type}
                </span>
                {!readOnly && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleStartEdit(index)}
                      className="flex-shrink-0 text-gray-400 hover:text-blue-600"
                      aria-label={`Edit column ${col.name}`}
                    >
                      <Icon name="edit" size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemove(index)}
                      className="flex-shrink-0 text-gray-400 hover:text-red-600"
                      aria-label={`Delete column ${col.name}`}
                    >
                      <Icon name="delete" size={14} />
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        ))}

        {/* Inline add row */}
        {isAdding && (
          <div className="flex items-center gap-2 px-3 py-1.5 border-t border-gray-200 bg-blue-50/30">
            <Icon name="add" size={14} className="text-blue-500 flex-shrink-0" />
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={handleKeyDownAdd}
              className="flex-1 min-w-0 rounded border border-gray-300 bg-white px-2 py-0.5 text-xs text-gray-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
              placeholder="Column name"
              autoFocus
            />
            <select
              value={newType}
              onChange={(e) => setNewType(e.target.value)}
              onKeyDown={handleKeyDownAdd}
              className="w-28 rounded border border-gray-300 bg-white px-1 py-0.5 text-xs font-mono text-gray-700 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="">Type...</option>
              {COLUMN_TYPE_OPTIONS.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleAddColumn}
              className="flex-shrink-0 text-green-600 hover:text-green-700"
              aria-label="Confirm add column"
            >
              <Icon name="check" size={14} />
            </button>
            <button
              type="button"
              onClick={handleCancelAdd}
              className="flex-shrink-0 text-gray-400 hover:text-gray-600"
              aria-label="Cancel add column"
            >
              <Icon name="close" size={14} />
            </button>
          </div>
        )}
      </div>

      {/* Add Column button */}
      {!readOnly && !isAdding && (
        <button
          type="button"
          onClick={() => setIsAdding(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-600 border border-blue-200 rounded hover:bg-blue-50 transition-colors w-full justify-center"
        >
          <Icon name="add" size={14} />
          <span>Add Column</span>
        </button>
      )}
    </div>
  );
}
