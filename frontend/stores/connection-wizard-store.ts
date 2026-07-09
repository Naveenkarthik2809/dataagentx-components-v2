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
import {
  type SourceSchema,
} from "@/lib/mock/generators/connection-wizard";
import type { Connector } from "@/lib/mock/generators/connectors";
import { useDataSourcesStore } from "./data-sources-store";
import { useConnectorsStore } from "./connectors-store";
import { useConnectionIntrospectionStore } from "./connection-introspection-store";

// ── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Extract the current user ID (sub claim) from the access_token cookie.
 * Uses the same cookie-reading pattern as the API client.
 */
function getCurrentUserId(): string {
  if (typeof window === "undefined") return "";
  const match = document.cookie
    .split("; ")
    .find((c) => c.startsWith("access_token="));
  if (!match) return "";
  const token = decodeURIComponent(match.split("=")[1]);
  if (!token) return "";
  try {
    const payload = JSON.parse(atob(token.split(".")[1]));
    return (payload.sub as string) ?? "";
  } catch {
    return "";
  }
}

/**
 * Returns false for connectors that have no schema to discover (e.g. SMTP, email).
 * Checks both the backend-provided capabilities.schema_discovery flag AND the
 * connector category/slug as a fallback for cached data that predates the flag.
 */
export function _connectorSupportsSchemaDiscovery(connector: Connector | null): boolean {
  if (!connector) return true;
  const c = connector as unknown as Record<string, unknown>;
  const cap = c.capabilities as Record<string, unknown> | undefined;
  // If the backend explicitly set schema_discovery, trust it
  if (cap && typeof cap.schema_discovery === "boolean") return cap.schema_discovery;
  // Fallback: email/messaging connectors never have schemas
  const noSchemaCategories = new Set(["email", "messaging", "notification"]);
  const noSchemaSlugs = new Set(["smtp", "sendgrid", "mailgun", "ses"]);
  const category = (c.category as string ?? "").toLowerCase();
  const slug = (c.slug as string ?? c.icon as string ?? c.name as string ?? "").toLowerCase();
  if (noSchemaCategories.has(category)) return false;
  if (noSchemaSlugs.has(slug)) return false;
  return true;
}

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

  // Introspection
  testCurrentConnection: () => Promise<void>;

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
    // Find the data source in the data sources store
    const dataSourcesStore = useDataSourcesStore.getState();
    const dataSource = dataSourcesStore.data.find((d: { id: string }) => d.id === connectionId);
    if (!dataSource) return;

    // Find the connector from the connectors store using connector_slug
    const allConnectors = useConnectorsStore.getState().data;
    const dsAny = dataSource as unknown as Record<string, unknown>;
    const connectorSlugValue = dsAny.connector_slug as string | undefined;
    const connector = connectorSlugValue
      ? allConnectors.find((c: Connector) => (c as unknown as Record<string, unknown>).slug === connectorSlugValue) ?? null
      : null;

    // Restore wizard state from the data source record
    const authConfig = (dsAny.auth_config as Record<string, unknown>) ?? {};
    const objects = (dsAny.objects as Array<{ name?: string; id?: string }>) ?? [];

    set({
      isOpen: true,
      editMode: true,
      editingConnectionId: connectionId,
      currentStep: 2 as WizardStep,
      selectedConnector: connector,
      selectedAuthMethod: null,
      authConfig,
      sourceSchemas: [],
      selectedTables: objects.map((o) => o.name ?? o.id ?? ""),
      connectionName: dataSource.name ?? "",
    });
  },

  closeWizard: () => {
    get().resetWizard();
  },

  resetWizard: () => set({ ...initialState }),

  // ── Navigation ──────────────────────────────────────────────────────────

  nextStep: () => {
    const { currentStep, canProceed, selectedConnector } = get();
    if (!canProceed()) return;
    const supportsSchemaDiscovery = _connectorSupportsSchemaDiscovery(selectedConnector);
    // Skip step 3 (Discover Schema) for connectors that don't support it (e.g. SMTP)
    let next = Math.min(currentStep + 1, TOTAL_STEPS) as WizardStep;
    if (next === 3 && !supportsSchemaDiscovery) {
      next = 4 as WizardStep;
    }
    set({ currentStep: next });
  },

  prevStep: () => {
    const { currentStep, editMode, selectedConnector } = get();
    const minStep = editMode ? 2 : 1;
    if (currentStep <= minStep) return;
    const supportsSchemaDiscovery = _connectorSupportsSchemaDiscovery(selectedConnector);
    // Skip step 3 when going back for connectors without schema discovery
    let prev = (currentStep - 1) as WizardStep;
    if (prev === 3 && !supportsSchemaDiscovery) {
      prev = 2 as WizardStep;
    }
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
    const state = get();
    if (!state.selectedConnector) return;

    const connectorType =
      (state.selectedConnector as unknown as { slug?: string }).slug ??
      state.selectedConnector.name.toLowerCase();
    const config = state.authConfig as Record<string, unknown>;

    // Fetch schemas using the introspection store
    useConnectionIntrospectionStore.getState().fetchSchemas(connectorType, config);
    set({ sourceSchemas: [] });
  },

  testCurrentConnection: async () => {
    const state = get();
    if (!state.selectedConnector) return;

    const connectorType =
      (state.selectedConnector as unknown as { slug?: string }).slug ??
      state.selectedConnector.name.toLowerCase();
    const config = state.authConfig as Record<string, unknown>;

    await useConnectionIntrospectionStore.getState().testConnection(connectorType, config);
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
      const ownerId = getCurrentUserId();

      // Build a DataSourceCreate-compatible payload
      // Resolve connector slug (backend registered type, e.g. "postgres") from the catalog entry
      const connectorSlug = (
        (state.selectedConnector as unknown as Record<string, unknown>)?.slug as string
      ) ?? state.selectedConnector?.name?.toLowerCase() ?? null;

      const payload = {
        connector_slug: connectorSlug, // connector type slug (e.g. "postgresql")
        name: state.connectionName || `${state.selectedConnector?.name ?? "Unknown"} Connection`,
        owner_id: ownerId,
        type: connectorSlug,
        auth_config: state.authConfig,
        direction: null,
        status: "active",
        objects: state.selectedTables.map((tableId) => ({ name: tableId, type: "table" })),
      };

      const dataSourcesStore = useDataSourcesStore.getState();

      if (state.editMode && state.editingConnectionId) {
        // Omit owner_id on update — it's immutable and the FK may not resolve for the current token sub
        const { owner_id: _omit, ...updatePayload } = payload as typeof payload & { owner_id?: string };
        await dataSourcesStore.update(state.editingConnectionId, updatePayload as unknown as Parameters<typeof dataSourcesStore.update>[1]);
      } else {
        // Create new data source via POST /data-sources
        await dataSourcesStore.create(payload as unknown as Parameters<typeof dataSourcesStore.create>[0]);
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
        const connectorsData = useConnectorsStore.getState().data;
        const connector = connectorsData.find(
          (c) =>
            c.name.toLowerCase() === connectorName ||
            connectorName.includes(c.name.toLowerCase())
        );
        const capabilities = (connector as unknown as { capabilities?: { auth_methods?: Array<{ id: string; fields: Array<{ name: string; required: boolean; type: string }> }> } })?.capabilities;
        const method = capabilities?.auth_methods?.find((m) => m.id === state.selectedAuthMethod);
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
