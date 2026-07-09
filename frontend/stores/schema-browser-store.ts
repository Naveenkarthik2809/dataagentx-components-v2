/**
 * Schema Browser Store — Manages the schema browser tree state including
 * expanded nodes, search, context menu, and schema/table creation with columns.
 */

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { SchemaTreeNode, SchemaColumn } from "@/lib/pipeline-workspace/types";

const STORAGE_KEY = "dataagentx-schema-browser-v1";

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface SchemaBrowserState {
  schemaTree: SchemaTreeNode[];
  expandedNodes: Set<string>;
  searchQuery: string;
  contextMenuTarget: string | null;
  // Table creation state
  creatingSchemaIn: string | null; // ID of the tables-folder where we're creating
  newSchemaName: string;
  newSchemaColumns: SchemaColumn[];
  validationError: string | null;
  // Creation step: "name" = entering table name, "columns" = adding columns
  creationStep: "name" | "columns";
}

export interface SchemaBrowserActions {
  toggleNode: (id: string) => void;
  setSearchQuery: (query: string) => void;
  setContextMenuTarget: (id: string | null) => void;
  startCreateSchema: (tablesFolderId: string) => void;
  cancelCreateSchema: () => void;
  setNewSchemaName: (name: string) => void;
  // Column management
  proceedToColumns: () => void;
  addColumn: (name: string, dataType: string) => void;
  removeColumn: (index: number) => void;
  updateColumn: (index: number, name: string, dataType: string) => void;
  // Final creation
  createSchema: (parentSchemaId: string, name: string) => void;
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function generateId(name: string): string {
  return `tbl-${name.toLowerCase().replace(/\s+/g, "-")}-${Date.now()}`;
}

/** Find a tables-folder within a schema node by schema ID */
function findTablesFolderInSchema(
  tree: SchemaTreeNode[],
  schemaId: string,
): SchemaTreeNode | null {
  for (const schema of tree) {
    if (schema.id === schemaId && schema.children) {
      return schema.children.find((c) => c.type === "tables-folder") ?? null;
    }
  }
  return null;
}

/** Check if a name already exists in a tables-folder */
function isDuplicateName(tablesFolder: SchemaTreeNode, name: string): boolean {
  if (!tablesFolder.children) return false;
  return tablesFolder.children.some(
    (child) => child.name.toLowerCase() === name.toLowerCase(),
  );
}

// ── Store ───────────────────────────────────────────────────────────────────

export const useSchemaBrowserStore = create<SchemaBrowserState & SchemaBrowserActions>()(
  persist(
    (set, get) => ({
  // State
  schemaTree: [],
  expandedNodes: new Set<string>(),
  searchQuery: "",
  contextMenuTarget: null,
  creatingSchemaIn: null,
  newSchemaName: "",
  newSchemaColumns: [],
  validationError: null,
  creationStep: "name",

  // Actions
  toggleNode: (id: string) =>
    set((state) => {
      const next = new Set(state.expandedNodes);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return { expandedNodes: next };
    }),

  setSearchQuery: (query: string) => set({ searchQuery: query }),

  setContextMenuTarget: (id: string | null) => set({ contextMenuTarget: id }),

  startCreateSchema: (tablesFolderId: string) =>
    set({
      creatingSchemaIn: tablesFolderId,
      newSchemaName: "",
      newSchemaColumns: [],
      validationError: null,
      contextMenuTarget: null,
      creationStep: "name",
    }),

  cancelCreateSchema: () =>
    set({
      creatingSchemaIn: null,
      newSchemaName: "",
      newSchemaColumns: [],
      validationError: null,
      creationStep: "name",
    }),

  setNewSchemaName: (name: string) => set({ newSchemaName: name, validationError: null }),

  proceedToColumns: () => {
    const { newSchemaName } = get();
    if (!newSchemaName.trim()) {
      set({ validationError: "Name cannot be empty" });
      return;
    }
    set({ creationStep: "columns", validationError: null });
  },

  addColumn: (name: string, dataType: string) => {
    if (!name.trim()) return;
    set((state) => ({
      newSchemaColumns: [...state.newSchemaColumns, { name: name.trim().toUpperCase(), dataType }],
    }));
  },

  removeColumn: (index: number) => {
    set((state) => ({
      newSchemaColumns: state.newSchemaColumns.filter((_, i) => i !== index),
    }));
  },

  updateColumn: (index: number, name: string, dataType: string) => {
    set((state) => ({
      newSchemaColumns: state.newSchemaColumns.map((col, i) =>
        i === index ? { name: name.toUpperCase(), dataType } : col,
      ),
    }));
  },

  createSchema: (parentSchemaId: string, name: string) => {
    const trimmedName = name.trim();

    // Validate empty name
    if (!trimmedName) {
      set({ validationError: "Name cannot be empty" });
      return;
    }

    const state = get();
    const tablesFolder = findTablesFolderInSchema(state.schemaTree, parentSchemaId);

    if (!tablesFolder) {
      set({ validationError: "Schema not found" });
      return;
    }

    // Validate duplicate name
    if (isDuplicateName(tablesFolder, trimmedName)) {
      set({ validationError: "Table already exists" });
      return;
    }

    // Create new table node with columns
    const newNode: SchemaTreeNode = {
      id: generateId(trimmedName),
      name: trimmedName.toUpperCase(),
      type: "table",
      columns: state.newSchemaColumns.length > 0 ? [...state.newSchemaColumns] : undefined,
    };

    // Update tree immutably
    const updatedTree = state.schemaTree.map((schema) => {
      if (schema.id !== parentSchemaId) return schema;
      return {
        ...schema,
        children: schema.children?.map((child) => {
          if (child.type !== "tables-folder") return child;
          return {
            ...child,
            children: [...(child.children ?? []), newNode],
          };
        }),
      };
    });

    set({
      schemaTree: updatedTree,
      creatingSchemaIn: null,
      newSchemaName: "",
      newSchemaColumns: [],
      validationError: null,
      creationStep: "name",
    });
  },
    }),
    {
      name: STORAGE_KEY,
      partialize: (state) => ({
        expandedNodes: Array.from(state.expandedNodes),
        searchQuery: state.searchQuery,
      }),
      merge: (persisted, current) => ({
        ...current,
        ...(persisted as Partial<SchemaBrowserState>),
        expandedNodes: new Set(
          (persisted as { expandedNodes?: string[] })?.expandedNodes ?? []
        ),
      }),
    }
  )
);
