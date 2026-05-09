/**
 * Connection Wizard Store — Manages the multi-step "New Connection" wizard
 * state including step progression, per-step data, validation, and submission.
 *
 * Steps:
 *   1 – Select Connector
 *   2 – Configure Auth
 *   3 – Discover Schema
 *   4 – Review & Submit
 */

import { create } from "zustand";
import { mockId } from "@/lib/mock/generators/helpers";
import {
  sourceSchemas as mockSourceSchemas,
  connectorAuthConfigs,
  type SourceSchema,
  type ConnectionRecord,
} from "@/lib/mock/generators/connection-wizard";
import type { Connector } from "@/lib/mock/generators/connectors";
import { useDataSourcesStore } from "./data-sources-store";
import { useConnectorsStore } from "./connectors-store";

// ── Types ───────────────────────────────────────────────────────────────────

export type WizardStep = 1 | 2 | 3 | 4;

export const TOTAL_STEPS = 4;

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

  // Connection name (set on review step)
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

  // Connection name
  setConnectionName: (name: string) => void;

  // Step 4 (Review & Submit)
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
      currentStep: 1 as WizardStep, // Open on step 1 for edit so user can review all steps
      selectedConnector: connector,
      selectedAuthMethod: snapshot?.authMethod ?? null,
      authConfig: snapshot?.authConfig ?? {},
      sourceSchemas: mockSourceSchemas,
      selectedTables: snapshot?.selectedTableIds ?? [],
      connectionName: connection.name ?? "",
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
    const next = Math.min(currentStep + 1, TOTAL_STEPS) as WizardStep;
    set({ currentStep: next });
  },

  prevStep: () => {
    const { currentStep } = get();
    if (currentStep <= 1) return;
    const prev = (currentStep - 1) as WizardStep;
    set({ currentStep: prev });
  },

  goToStep: (step: WizardStep) => {
    const clamped = Math.max(1, Math.min(TOTAL_STEPS, step)) as WizardStep;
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

  // ── Connection Name ─────────────────────────────────────────────────────

  setConnectionName: (name: string) => {
    set({ connectionName: name });
  },

  // ── Step 4: Submit ──────────────────────────────────────────────────────

  submit: async () => {
    const state = get();
    set({ submitting: true, submitError: null });

    try {
      // Build the connection record from wizard state
      const record: ConnectionRecord = {
        id: state.editMode && state.editingConnectionId ? state.editingConnectionId : mockId("conn"),
        name: state.connectionName || `${state.selectedConnector?.name ?? "Unknown"} Connection`,
        connectorType: state.selectedConnector?.name ?? "Unknown",
        connectorIcon: state.selectedConnector?.icon ?? "database",
        environment: "Default",
        mappingSummary: {
          sourceTableCount: state.selectedTables.length,
          targetTableCount: 0,
          columnMappingCount: 0,
        },
        loadType: "Full Load",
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
          environmentId: "",
          environmentName: "Default",
          targetSchema: null,
          targetTableIds: [],
          mappingCount: 0,
          loadTypeName: "Full Load",
        },
      };

      const dataSourcesStore = useDataSourcesStore.getState();

      if (state.editMode && state.editingConnectionId) {
        // Update existing connection
        await dataSourcesStore.update(state.editingConnectionId, record as unknown as Parameters<typeof dataSourcesStore.update>[1]);
      } else {
        // Add new connection to data sources store
        await dataSourcesStore.create(record as unknown as Parameters<typeof dataSourcesStore.create>[0]);
      }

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

      case 2: {
        // Must have auth method selected AND all required fields filled
        if (!state.selectedAuthMethod || !state.selectedConnector) return false;
        const connectorName = state.selectedConnector.name.toLowerCase();
        const config = connectorAuthConfigs.find(
          (c) =>
            c.connectorName.toLowerCase() === connectorName ||
            c.connectorId === connectorName ||
            connectorName.includes(c.connectorId) ||
            connectorName.includes(c.connectorName.toLowerCase())
        );
        const method = config?.authMethods.find((m) => m.id === state.selectedAuthMethod);
        if (!method) return false;
        // Check all required fields have non-empty values in authConfig
        const requiredFields = method.fields.filter((f) => f.required && f.type !== "toggle");
        return requiredFields.every((f) => {
          const val = state.authConfig[f.name];
          return val !== undefined && val !== null && String(val).trim() !== "";
        });
      }

      case 3:
        return state.selectedTables.length > 0;

      case 4:
        // Review step — require connection name to submit
        return state.connectionName.trim().length > 0;

      default:
        return false;
    }
  },
}));
