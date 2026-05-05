/**
 * Connection Wizard Store — Manages the multi-step "New Connection" wizard
 * state including step progression, per-step data, validation, and submission.
 */

import { create } from "zustand";
import { mockId } from "@/lib/mock/generators/helpers";
import {
  sourceSchemas as mockSourceSchemas,
  environmentConfigs,
  type SourceSchema,
  type EnvironmentConfig,
  type TargetTable,
  type ColumnMapping,
  type LoadTypeOption,
  type ConnectionRecord,
} from "@/lib/mock/generators/connection-wizard";
import type { Connector } from "@/lib/mock/generators/connectors";
import { useDataSourcesStore } from "./data-sources-store";
import { useConnectorsStore } from "./connectors-store";

// ── Types ───────────────────────────────────────────────────────────────────

export type WizardStep = 1 | 2 | 3 | 4 | 5 | 6 | 7;

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface ConnectionWizardState {
  // Wizard lifecycle
  isOpen: boolean;
  currentStep: WizardStep;
  submitting: boolean;
  submitError: string | null;
  editMode: boolean;
  editingConnectionId: string | null;

  // Step 1: Connector selection
  selectedConnector: Connector | null;

  // Step 2: Auth configuration
  selectedAuthMethod: string | null;
  authConfig: Record<string, unknown>;

  // Step 3: Schema discovery
  sourceSchemas: SourceSchema[];
  selectedTables: string[];

  // Step 4: Environment
  selectedEnvironment: EnvironmentConfig | null;
  targetSchema: string | null;
  targetTables: TargetTable[];

  // Step 5: Mappings
  mappings: ColumnMapping[];

  // Step 6: Load type
  selectedLoadType: LoadTypeOption | null;

  // Connection name
  connectionName: string;
}

export interface ConnectionWizardActions {
  // Lifecycle
  openWizard: () => void;
  openWizardForEdit: (connectionId: string) => void;
  closeWizard: () => void;
  resetWizard: () => void;

  // Navigation
  nextStep: () => void;
  prevStep: () => void;
  goToStep: (step: WizardStep) => void;

  // Step 1
  setConnector: (connector: Connector) => void;

  // Step 2
  setAuthMethod: (method: string) => void;
  setAuthConfig: (config: Record<string, unknown>) => void;

  // Step 3
  loadSourceSchemas: () => void;
  toggleTableSelection: (tableId: string) => void;

  // Step 4
  setEnvironment: (env: EnvironmentConfig) => void;
  setTargetSchema: (schema: string) => void;
  addTargetTable: (table: TargetTable) => void;

  // Step 5
  addMapping: (mapping: ColumnMapping) => void;
  removeMapping: (mappingId: string) => void;

  // Step 6
  setLoadType: (loadType: LoadTypeOption) => void;

  // Connection name
  setConnectionName: (name: string) => void;

  // Step 7
  submit: () => Promise<void>;

  // Validation
  canProceed: () => boolean;
}

// ── Initial State ───────────────────────────────────────────────────────────

const initialState: ConnectionWizardState = {
  isOpen: false,
  currentStep: 1 as WizardStep,
  submitting: false,
  submitError: null,
  editMode: false,
  editingConnectionId: null,

  selectedConnector: null,

  selectedAuthMethod: null,
  authConfig: {},

  sourceSchemas: [],
  selectedTables: [],

  selectedEnvironment: null,
  targetSchema: null,
  targetTables: [],

  mappings: [],

  selectedLoadType: null,

  connectionName: "",
};

// ── Store ───────────────────────────────────────────────────────────────────

export const useConnectionWizardStore = create<
  ConnectionWizardState & ConnectionWizardActions
>((set, get) => ({
  ...initialState,

  // ── Lifecycle ───────────────────────────────────────────────────────────

  openWizard: () => set({ isOpen: true }),

  openWizardForEdit: (connectionId: string) => {
    // Find the connection in the data sources store
    const dataSourcesStore = useDataSourcesStore.getState();
    const connection = dataSourcesStore.data.find((d: { id: string }) => d.id === connectionId) as unknown as ConnectionRecord | undefined;
    if (!connection) return;

    // Find the connector from the connectors store
    const allConnectors = useConnectorsStore.getState().data;
    const connector = allConnectors.find((c: Connector) =>
      c.name.toLowerCase() === connection.connectorType.toLowerCase()
    ) ?? null;

    // Restore wizard state from snapshot or basic fields
    const snapshot = connection.wizardSnapshot;

    set({
      isOpen: true,
      editMode: true,
      editingConnectionId: connectionId,
      currentStep: 7 as WizardStep, // Open on review step for edit
      selectedConnector: connector,
      selectedAuthMethod: snapshot?.authMethod ?? null,
      authConfig: snapshot?.authConfig ?? {},
      sourceSchemas: mockSourceSchemas,
      selectedTables: snapshot?.selectedTableIds ?? [],
      selectedEnvironment: snapshot ? (environmentConfigs.find((e) => e.id === snapshot.environmentId) ?? null) : null,
      targetSchema: snapshot?.targetSchema ?? null,
      targetTables: [],
      mappings: [],
      selectedLoadType: snapshot ? { id: "restored", name: snapshot.loadTypeName, description: "", icon: "sync" } : null,
    });
  },

  closeWizard: () => {
    get().resetWizard();
  },

  resetWizard: () => set({ ...initialState }),

  // ── Navigation ──────────────────────────────────────────────────────────

  nextStep: () => {
    const { currentStep, canProceed } = get();
    if (!canProceed()) return;
    const next = Math.min(currentStep + 1, 7) as WizardStep;
    set({ currentStep: next });
  },

  prevStep: () => {
    const { currentStep } = get();
    if (currentStep <= 1) return;
    const prev = (currentStep - 1) as WizardStep;
    set({ currentStep: prev });
  },

  goToStep: (step: WizardStep) => {
    const clamped = Math.max(1, Math.min(7, step)) as WizardStep;
    set({ currentStep: clamped });
  },

  // ── Step 1: Connector Selection ─────────────────────────────────────────

  setConnector: (connector: Connector) => {
    set({ selectedConnector: connector });
  },

  // ── Step 2: Auth Configuration ──────────────────────────────────────────

  setAuthMethod: (method: string) => {
    set({ selectedAuthMethod: method });
  },

  setAuthConfig: (config: Record<string, unknown>) => {
    set({ authConfig: config });
  },

  // ── Step 3: Schema Discovery ────────────────────────────────────────────

  loadSourceSchemas: () => {
    set({ sourceSchemas: mockSourceSchemas });
  },

  toggleTableSelection: (tableId: string) => {
    const { selectedTables } = get();
    if (selectedTables.includes(tableId)) {
      set({ selectedTables: selectedTables.filter((id) => id !== tableId) });
    } else {
      set({ selectedTables: [...selectedTables, tableId] });
    }
  },

  // ── Step 4: Environment ─────────────────────────────────────────────────

  setEnvironment: (env: EnvironmentConfig) => {
    set({ selectedEnvironment: env });
  },

  setTargetSchema: (schema: string) => {
    set({ targetSchema: schema });
  },

  addTargetTable: (table: TargetTable) => {
    const { targetTables } = get();
    // Upsert: replace if same ID exists, otherwise append
    const exists = targetTables.some((t) => t.id === table.id);
    if (exists) {
      set({ targetTables: targetTables.map((t) => (t.id === table.id ? table : t)) });
    } else {
      set({ targetTables: [...targetTables, table] });
    }
  },

  removeTargetTable: (tableId: string) => {
    const { targetTables } = get();
    set({ targetTables: targetTables.filter((t) => t.id !== tableId) });
  },

  // ── Step 5: Mappings ────────────────────────────────────────────────────

  addMapping: (mapping: ColumnMapping) => {
    const { mappings } = get();
    set({ mappings: [...mappings, mapping] });
  },

  removeMapping: (mappingId: string) => {
    const { mappings } = get();
    set({ mappings: mappings.filter((m) => m.id !== mappingId) });
  },

  // ── Step 6: Load Type ───────────────────────────────────────────────────

  setLoadType: (loadType: LoadTypeOption) => {
    set({ selectedLoadType: loadType });
  },

  setConnectionName: (name: string) => {
    set({ connectionName: name });
  },

  // ── Step 7: Submit ──────────────────────────────────────────────────────

  submit: async () => {
    const state = get();
    set({ submitting: true, submitError: null });

    try {
      // Build the connection record from wizard state
      const record: ConnectionRecord = {
        id: mockId("conn"),
        name: state.connectionName || `${state.selectedConnector?.name ?? "Unknown"} Connection`,
        connectorType: state.selectedConnector?.name ?? "Unknown",
        connectorIcon: state.selectedConnector?.icon ?? "database",
        environment: state.selectedEnvironment?.name ?? "Default",
        mappingSummary: {
          sourceTableCount: state.selectedTables.length,
          targetTableCount: state.targetTables.length,
          columnMappingCount: state.mappings.length,
        },
        loadType: state.selectedLoadType?.name ?? "Full Load",
        status: "healthy",
        createdAt: new Date().toISOString(),
        owner: "Current User",
        wizardSnapshot: {
          connectorId: state.selectedConnector?.id ?? "",
          connectorName: state.selectedConnector?.name ?? "",
          connectorIcon: state.selectedConnector?.icon ?? "database",
          authMethod: state.selectedAuthMethod ?? "",
          authConfig: state.authConfig,
          selectedTableIds: state.selectedTables,
          environmentId: state.selectedEnvironment?.id ?? "",
          environmentName: state.selectedEnvironment?.name ?? "",
          targetSchema: state.targetSchema,
          targetTableIds: state.targetTables.map((t) => t.id),
          mappingCount: state.mappings.length,
          loadTypeName: state.selectedLoadType?.name ?? "",
        },
      };

      // Add to data sources store
      const dataSourcesStore = useDataSourcesStore.getState();
      await dataSourcesStore.create(record as unknown as Parameters<typeof dataSourcesStore.create>[0]);

      // Close and reset wizard on success
      set({ ...initialState });
    } catch (error) {
      set({
        submitting: false,
        submitError:
          error instanceof Error ? error.message : "Submission failed",
      });
    }
  },

  // ── Validation ──────────────────────────────────────────────────────────

  canProceed: () => {
    const state = get();

    switch (state.currentStep) {
      case 1:
        return state.selectedConnector !== null;

      case 2:
        return state.selectedAuthMethod !== null;

      case 3:
        return state.selectedTables.length > 0;

      case 4:
        return state.selectedEnvironment !== null;

      case 5: {
        if (state.mappings.length === 0) return false;
        // Check that all primary key columns in selected tables have mappings
        const pkColumnIds: string[] = [];
        for (const schema of state.sourceSchemas) {
          for (const table of schema.tables) {
            if (state.selectedTables.includes(table.id)) {
              for (const col of table.columns) {
                if (col.isPrimaryKey) {
                  pkColumnIds.push(col.id);
                }
              }
            }
          }
        }
        return pkColumnIds.every((colId) =>
          state.mappings.some((m) => m.sourceColumnId === colId)
        );
      }

      case 6:
        return state.selectedLoadType !== null;

      case 7:
        return true;

      default:
        return false;
    }
  },
}));
