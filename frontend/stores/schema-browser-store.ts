/**
 * Schema Browser Store — Manages the schema browser tree state including
 * expanded nodes, search, context menu, and schema creation.
 */

import { create } from "zustand";
import type { SchemaTreeNode } from "@/lib/pipeline-workspace/types";
import { mockSchemaTree } from "@/lib/pipeline-workspace/mock/mock-schema-browser";

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface SchemaBrowserState {
  schemaTree: SchemaTreeNode[];
  expandedNodes: Set<string>;
  searchQuery: string;
  contextMenuTarget: string | null;
  creatingSchemaIn: string | null; // ID of the tables-folder where we're creating
  newSchemaName: string;
  validationError: string | null;
}

export interface SchemaBrowserActions {
  toggleNode: (id: string) => void;
  setSearchQuery: (query: string) => void;
  setContextMenuTarget: (id: string | null) => void;
  startCreateSchema: (tablesFolderId: string) => void;
  cancelCreateSchema: () => void;
  setNewSchemaName: (name: string) => void;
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

export const useSchemaBrowserStore = create<SchemaBrowserState & SchemaBrowserActions>((set, get) => ({
  // State
  schemaTree: [...mockSchemaTree],
  expandedNodes: new Set<string>(),
  searchQuery: "",
  contextMenuTarget: null,
  creatingSchemaIn: null,
  newSchemaName: "",
  validationError: null,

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
      validationError: null,
      contextMenuTarget: null,
    }),

  cancelCreateSchema: () =>
    set({
      creatingSchemaIn: null,
      newSchemaName: "",
      validationError: null,
    }),

  setNewSchemaName: (name: string) => set({ newSchemaName: name, validationError: null }),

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

    // Create new table node
    const newNode: SchemaTreeNode = {
      id: generateId(trimmedName),
      name: trimmedName.toUpperCase(),
      type: "table",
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
      validationError: null,
    });
  },
}));
