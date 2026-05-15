/**
 * Semantic Model Store — Single Zustand store for CRUD on semantic models.
 * Manages listing, selection, creation, editing, deletion, tables, mapping,
 * relations, rules, metrics, and security — all per-model.
 */

import { create } from "zustand";
import { apiClient } from "@/lib/api/client";
import type { DataModel } from "@/lib/semantic-architect/types";
import { useConnectorsStore } from "@/stores/connectors-store";
import {
  serializeTables,
  serializeMappings,
  serializeRelations,
  serializeRules,
  serializeMetrics,
  serializeSecurity,
} from "@/lib/semantic-architect/serializers";

// Re-export all types from the dedicated types file
export type {
  SemanticTable,
  WizardTableMeta,
  WizardColumnMeta,
  GovernanceTag,
  MappedEntity,
  Cardinality,
  JoinType,
  Relation,
  RuleStatus,
  ValidationRule,
  AggregationType,
  MetricDataType,
  Metric,
  RlsRule,
  ColumnMasking,
  SemanticModelState,
  SemanticModelActions,
  SemanticModelStore,
} from "@/stores/semantic-model-store.types";

import type {
  SemanticTable,
  WizardTableMeta,
  GovernanceTag,
  MappedEntity,
  Cardinality,
  JoinType,
  Relation,
  RuleStatus,
  ValidationRule,
  AggregationType,
  MetricDataType,
  Metric,
  RlsRule,
  ColumnMasking,
  SemanticModelState,
  SemanticModelStore,
} from "@/stores/semantic-model-store.types";

const wizardDefaults = {
  wizardConnectionId: null as string | null,
  wizardTableIds: new Set<string>(),
  wizardModelName: "New Semantic Model",
  wizardActive: false,
  wizardMode: "new" as const,
  wizardModelId: null as string | null,
  wizardStep: 1,
  wizardStepSaving: false,
  wizardStepSaveError: null as string | null,
  wizardDeployError: null as string | null,
  wizardSchemas: [] as string[],
  wizardSchemaTables: {} as Record<string, WizardTableMeta[]>,
  wizardSelectedSchema: null as string | null,
  wizardFetchingSchemas: false,
  wizardRevalidatingSchemas: false, // background refresh — non-blocking
  wizardFetchError: null as string | null,
};

// Schema cache persists outside wizardDefaults so resetWizard() doesn't wipe it.
// Key: connectionId → { schemas, schemaTables }
const wizardSchemaCache: Record<string, {
  schemas: string[];
  schemaTables: Record<string, WizardTableMeta[]>;
}> = {};

const initialState: SemanticModelState = {
  data: [],
  selectedItem: null,
  loading: false,
  error: null,
  meta: null,
  modelTables: {},
  modelMappings: {},
  modelRelations: {},
  modelRules: {},
  modelMetrics: {},
  modelRls: {},
  modelMasking: {},
  ...wizardDefaults,
};

// ── Generic per-model array helpers ─────────────────────────────────────────

function addToRecord<T extends { id: string }>(
  record: Record<string, T[]>, modelId: string, item: T,
): Record<string, T[]> {
  return { ...record, [modelId]: [...(record[modelId] ?? []), item] };
}

function updateInRecord<T extends { id: string }>(
  record: Record<string, T[]>, modelId: string, itemId: string, updates: Partial<T>,
): Record<string, T[]> {
  return {
    ...record,
    [modelId]: (record[modelId] ?? []).map((i) => (i.id === itemId ? { ...i, ...updates } : i)),
  };
}

function removeFromRecord<T extends { id: string }>(
  record: Record<string, T[]>, modelId: string, itemId: string,
): Record<string, T[]> {
  return { ...record, [modelId]: (record[modelId] ?? []).filter((i) => i.id !== itemId) };
}

// ── Store ───────────────────────────────────────────────────────────────────

export const useSemanticModelStore = create<SemanticModelStore>((set, get) => ({
  ...initialState,

  fetch: async (params?) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.get<DataModel[]>("/semantic-models", params);
      set({ data: Array.isArray(res.data) ? res.data : [], meta: res.meta ?? null, loading: false });
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  create: async (item) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.post<DataModel>("/semantic-models", item);
      if (res.success) {
        set((s) => ({ data: [...s.data, res.data], loading: false }));
      } else {
        set({ error: res.message, loading: false });
      }
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  update: async (id, item) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.put<DataModel>(`/semantic-models/${id}`, item);
      if (res.success) {
        set((s) => {
          const updatedData = s.data.map((d) => d.id === id ? { ...d, ...res.data } : d);
          const updatedSelected = s.selectedItem?.id === id
            ? { ...s.selectedItem, ...res.data } : s.selectedItem;
          return { data: updatedData, selectedItem: updatedSelected, loading: false } as Partial<SemanticModelStore>;
        });
      } else {
        set({ error: res.message, loading: false });
      }
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  remove: async (id) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.delete(`/semantic-models/${id}`);
      if (res.success) {
        set((s) => ({
          data: s.data.filter((d) => d.id !== id),
          selectedItem: s.selectedItem?.id === id ? null : s.selectedItem,
          loading: false,
        }));
      } else {
        set({ error: res.message, loading: false });
      }
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  setSelected: (item) => set({ selectedItem: item }),
  reset: () => set({ ...initialState }),

  // ── Sub-resource save actions ───────────────────────────────────────────

  saveTables: async (modelId) => {
    set({ loading: true, error: null });
    try {
      const tables = get().modelTables[modelId] ?? [];
      const res = await apiClient.put(`/semantic-models/${modelId}/tables`, tables);
      if (!res.success) set({ error: res.message });
    } catch (e) {
      set({ error: (e as Error).message });
    } finally {
      set({ loading: false });
    }
  },

  saveMappings: async (modelId) => {
    set({ loading: true, error: null });
    try {
      const mappings = get().modelMappings[modelId] ?? [];
      const res = await apiClient.put(`/semantic-models/${modelId}/mappings`, mappings);
      if (!res.success) set({ error: res.message });
    } catch (e) {
      set({ error: (e as Error).message });
    } finally {
      set({ loading: false });
    }
  },

  saveRelations: async (modelId) => {
    set({ loading: true, error: null });
    try {
      const relations = get().modelRelations[modelId] ?? [];
      const res = await apiClient.put(`/semantic-models/${modelId}/relations`, relations);
      if (!res.success) set({ error: res.message });
    } catch (e) {
      set({ error: (e as Error).message });
    } finally {
      set({ loading: false });
    }
  },

  saveMetrics: async (modelId) => {
    set({ loading: true, error: null });
    try {
      const metrics = get().modelMetrics[modelId] ?? [];
      const res = await apiClient.put(`/semantic-models/${modelId}/metrics`, metrics);
      if (!res.success) set({ error: res.message });
    } catch (e) {
      set({ error: (e as Error).message });
    } finally {
      set({ loading: false });
    }
  },

  saveRules: async (modelId) => {
    set({ loading: true, error: null });
    try {
      const rules = get().modelRules[modelId] ?? [];
      const res = await apiClient.put(`/semantic-models/${modelId}/rules`, rules);
      if (!res.success) set({ error: res.message });
    } catch (e) {
      set({ error: (e as Error).message });
    } finally {
      set({ loading: false });
    }
  },

  saveSecurity: async (modelId) => {
    set({ loading: true, error: null });
    try {
      const rls = get().modelRls[modelId] ?? [];
      const masking = get().modelMasking[modelId] ?? [];
      const res = await apiClient.put(`/semantic-models/${modelId}/security`, { rls, masking });
      if (!res.success) set({ error: res.message });
    } catch (e) {
      set({ error: (e as Error).message });
    } finally {
      set({ loading: false });
    }
  },

  // Tables
  addTablesToModel: (modelId, tables) => set((s) => {
    const existing = s.modelTables[modelId] ?? [];
    const ids = new Set(existing.map((t) => t.id));
    return { modelTables: { ...s.modelTables, [modelId]: [...existing, ...tables.filter((t) => !ids.has(t.id))] } };
  }),
  setModelTables: (modelId, tables) => set((s) => ({
    modelTables: { ...s.modelTables, [modelId]: tables },
  })),
  removeTableFromModel: (mid, tid) => set((s) => ({
    modelTables: { ...s.modelTables, [mid]: (s.modelTables[mid] ?? []).filter((t) => t.id !== tid) },
  })),

  // Mappings
  addMapping: (mid, m) => set((s) => ({ modelMappings: addToRecord(s.modelMappings, mid, m) })),
  updateMapping: (mid, id, u) => set((s) => ({ modelMappings: updateInRecord(s.modelMappings, mid, id, u) })),
  removeMapping: (mid, id) => set((s) => ({ modelMappings: removeFromRecord(s.modelMappings, mid, id) })),

  // Relations
  addRelation: (mid, r) => set((s) => ({ modelRelations: addToRecord(s.modelRelations, mid, r) })),
  updateRelation: (mid, id, u) => set((s) => ({ modelRelations: updateInRecord(s.modelRelations, mid, id, u) })),
  removeRelation: (mid, id) => set((s) => ({ modelRelations: removeFromRecord(s.modelRelations, mid, id) })),

  // Rules
  addRule: (mid, r) => set((s) => ({ modelRules: addToRecord(s.modelRules, mid, r) })),
  updateRule: (mid, id, u) => set((s) => ({ modelRules: updateInRecord(s.modelRules, mid, id, u) })),
  removeRule: (mid, id) => set((s) => ({ modelRules: removeFromRecord(s.modelRules, mid, id) })),

  // Metrics
  addMetric: (mid, m) => set((s) => ({ modelMetrics: addToRecord(s.modelMetrics, mid, m) })),
  updateMetric: (mid, id, u) => set((s) => ({ modelMetrics: updateInRecord(s.modelMetrics, mid, id, u) })),
  removeMetric: (mid, id) => set((s) => ({ modelMetrics: removeFromRecord(s.modelMetrics, mid, id) })),

  // RLS
  addRls: (mid, r) => set((s) => ({ modelRls: addToRecord(s.modelRls, mid, r) })),
  updateRls: (mid, id, u) => set((s) => ({ modelRls: updateInRecord(s.modelRls, mid, id, u) })),
  removeRls: (mid, id) => set((s) => ({ modelRls: removeFromRecord(s.modelRls, mid, id) })),

  // Masking
  addMasking: (mid, m) => set((s) => ({ modelMasking: addToRecord(s.modelMasking, mid, m) })),
  updateMasking: (mid, id, u) => set((s) => ({ modelMasking: updateInRecord(s.modelMasking, mid, id, u) })),
  removeMasking: (mid, id) => set((s) => ({ modelMasking: removeFromRecord(s.modelMasking, mid, id) })),

  // Wizard
  ensureWizardModel: async () => {
    const s = get();
    const tempId = s.wizardModelId;
    if (!tempId) return;
    // If ID is already a real UUID (not our temp prefix), model is persisted
    if (!tempId.startsWith("sm-")) return;

    set({ loading: true, error: null });
    try {
      const res = await apiClient.post<DataModel>("/semantic-models", {
        name: s.wizardModelName,
        description: `Semantic model with ${s.wizardTableIds.size} tables`,
        entity_count: s.wizardTableIds.size,
        status: "draft",
      });
      if (!res.success || !res.data) {
        set({ error: res.message, loading: false });
        return;
      }
      const realId = String(res.data.id);
      // Migrate all accumulated local data from the temp ID to the real UUID
      const migrate = <T>(rec: Record<string, T[]>): Record<string, T[]> => {
        if (!rec[tempId]) return rec;
        const copy = { ...rec };
        copy[realId] = copy[tempId];
        delete copy[tempId];
        return copy;
      };
      set((prev) => ({
        data: [...prev.data, res.data],
        loading: false,
        wizardModelId: realId,
        modelTables: migrate(prev.modelTables),
        modelMappings: migrate(prev.modelMappings),
        modelRelations: migrate(prev.modelRelations),
        modelRules: migrate(prev.modelRules),
        modelMetrics: migrate(prev.modelMetrics),
        modelRls: migrate(prev.modelRls),
        modelMasking: migrate(prev.modelMasking),
      }));
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  saveCurrentStep: async (step: number) => {
    set({ wizardStepSaving: true, wizardStepSaveError: null });
    try {
      await get().ensureWizardModel();
      const s = get();
      const modelId = s.wizardModelId;
      if (!modelId || modelId.startsWith("sm-")) {
        set({ wizardStepSaving: false, wizardStepSaveError: "Model could not be created" });
        return;
      }

      switch (step) {
        case 1: {
          const tables = serializeTables(s.modelTables[modelId] ?? [], s.wizardConnectionId);
          await apiClient.put(`/semantic-models/${modelId}/tables`, tables);
          // Keep entity_count in sync with the number of saved tables
          await apiClient.put(`/semantic-models/${modelId}`, {
            entity_count: tables.length,
          });
          break;
        }
        case 2: {
          const mappings = serializeMappings(s.modelMappings[modelId] ?? []);
          await apiClient.put(`/semantic-models/${modelId}/mappings`, mappings);
          // Save masking as part of security so it isn't lost
          const existingSecurity = await apiClient.get<{ security?: { rls_rules?: unknown[] } }>(`/semantic-models/${modelId}`);
          const rlsRules = (existingSecurity.data as Record<string, unknown>)?.security
            ? ((existingSecurity.data as Record<string, { rls_rules?: unknown[] }>).security?.rls_rules ?? [])
            : serializeSecurity(s.modelRls[modelId] ?? [], s.modelMasking[modelId] ?? []).rls_rules;
          const columnMasking = serializeSecurity(s.modelRls[modelId] ?? [], s.modelMasking[modelId] ?? []).column_masking;
          await apiClient.put(`/semantic-models/${modelId}/security`, { rls_rules: rlsRules, column_masking: columnMasking });
          break;
        }
        case 3: {
          const relations = serializeRelations(s.modelRelations[modelId] ?? []);
          await apiClient.put(`/semantic-models/${modelId}/relations`, relations);
          break;
        }
        case 4: {
          const rules = serializeRules(s.modelRules[modelId] ?? []);
          await apiClient.put(`/semantic-models/${modelId}/rules`, rules);
          break;
        }
        case 5: {
          const metrics = serializeMetrics(s.modelMetrics[modelId] ?? []);
          await apiClient.put(`/semantic-models/${modelId}/metrics`, metrics);
          break;
        }
        case 6: {
          const security = serializeSecurity(s.modelRls[modelId] ?? [], s.modelMasking[modelId] ?? []);
          await apiClient.put(`/semantic-models/${modelId}/security`, security);
          break;
        }
      }
      // Bump last_activity_at on every step save
      await apiClient.put(`/semantic-models/${modelId}`, { last_activity_at: new Date().toISOString() });
      set({ wizardStepSaving: false });
    } catch (e) {
      set({ wizardStepSaving: false, wizardStepSaveError: (e as Error).message });
    }
  },

  startWizard: () => set({ ...wizardDefaults, wizardActive: true, wizardMode: "new", wizardModelId: `sm-${Date.now()}`, wizardTableIds: new Set(), wizardStep: 1 }),
  loadWizardForEdit: (model) => {
    const tables = get().modelTables[model.id] ?? [];
    set({ ...wizardDefaults, wizardActive: true, wizardMode: "edit", wizardModelId: model.id, wizardModelName: model.name, wizardTableIds: new Set(tables.map((t) => t.id)), wizardConnectionId: null, wizardStep: 1 });
  },

  loadModelForEdit: async (modelId: string) => {
    set({ loading: true, error: null });
    try {
      // Always fetch fresh from backend to get all sub-resources
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const res = await apiClient.get<any>(`/semantic-models/${modelId}`);
      if (!res.success || !res.data) {
        set({ loading: false, error: res.message });
        return;
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const raw = res.data as Record<string, any>;

      // ── Step 1: Tables ─────────────────────────────────────────────────────
      const tables: SemanticTable[] = (raw.tables ?? []).map(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (t: Record<string, any>) => ({
          id: `${t.schema_name ?? ""}.${t.name}`,
          name: t.name as string,
          schema: (t.schema_name ?? "") as string,
          connectionName: (t.connection_name ?? "") as string,
          columnCount: (t.columns ?? []).length,
          rows: "—",
          columns: (t.columns ?? []).map((c: Record<string, string>) => c.name),
          columnData: (t.columns ?? []).map((c: Record<string, string | boolean>) => ({
            name: c.name as string,
            data_type: (c.data_type ?? "text") as string,
            is_primary_key: (c.is_primary_key ?? false) as boolean,
          })),
        }),
      );

      // ── Step 2: Mappings ────────────────────────────────────────────────────
      const mappings: MappedEntity[] = (raw.mappings ?? []).map(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (m: Record<string, any>, i: number) => ({
          id: `edit-mapping-${i}`,
          businessName: (m.target ?? "") as string,
          dataType: (m.data_type ?? "Decimal") as string,
          sqlExpression: (m.transform ?? "") as string,
          sourceColumn: (m.source ?? "") as string,
          governanceTags: (m.governance_tags ?? []) as GovernanceTag[],
          retentionPolicy: (m.retention_policy ?? "Indefinite") as string,
          accessLevel: (m.access_level ?? "Internal") as string,
        }),
      );

      // ── Step 3: Relations ───────────────────────────────────────────────────
      const relations: Relation[] = (raw.relations ?? []).map(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (r: Record<string, any>, i: number) => ({
          id: `edit-relation-${i}`,
          sourceEntity: (r.source_entity ?? "") as string,
          targetEntity: (r.target_entity ?? "") as string,
          primaryKey: (r.primary_key ?? "") as string,
          foreignKey: (r.foreign_key ?? "") as string,
          cardinality: ((r.cardinality ?? "1:N") as Cardinality),
          joinType: ((r.join_type ?? "inner") as JoinType),
        }),
      );

      // ── Step 4: Rules ───────────────────────────────────────────────────────
      const rules: ValidationRule[] = (raw.validation_rules ?? []).map(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (r: Record<string, any>, i: number) => ({
          id: `edit-rule-${i}`,
          name: (r.name ?? "") as string,
          description: (r.description ?? "") as string,
          status: ((r.severity ?? "active") as RuleStatus),
          targetEntity: (r.target_entity ?? "") as string,
          condition: (r.condition ?? "") as string,
          action: (r.action ?? "") as string,
          sqlExpression: (r.expression ?? "") as string,
        }),
      );

      // ── Step 5: Metrics ─────────────────────────────────────────────────────
      const metrics: Metric[] = (raw.metrics ?? []).map(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (m: Record<string, any>, i: number) => ({
          id: `edit-metric-${i}`,
          name: (m.name ?? "") as string,
          entity: (m.entity ?? "") as string,
          aggregation: ((m.aggregation ?? "SUM") as AggregationType),
          dataType: ((m.data_type ?? "decimal") as MetricDataType),
          expression: (m.expression ?? "") as string,
        }),
      );

      // ── Step 6: Security ────────────────────────────────────────────────────
      const security = raw.security ?? {};
      const rlsRules: RlsRule[] = ((security.rls_rules ?? []) as Record<string, unknown>[]).map(
        (r, i: number) => ({
          id: `edit-rls-${i}`,
          name: (r.name ?? "") as string,
          entity: (r.entity ?? "") as string,
          condition: (r.condition ?? "") as string,
          roles: Array.isArray(r.roles) ? (r.roles as string[]).join(", ") : ((r.roles ?? "") as string),
        }),
      );
      const masking: ColumnMasking[] = ((security.column_masking ?? []) as Record<string, unknown>[]).map(
        (m, i: number) => ({
          id: `edit-masking-${i}`,
          column: (m.column ?? "") as string,
          entity: (m.entity ?? "") as string,
          dataType: (m.data_type ?? "") as string,
          pattern: (m.pattern ?? "") as string,
          exemptRoles: Array.isArray(m.exempt_roles) ? (m.exempt_roles as string[]).join(", ") : "",
          enabled: (m.enabled ?? true) as boolean,
        }),
      );

      // Extract connection_id from the first saved table so Step 1 auto-selects it.
      // The tables page has a useEffect([wizardConnectionId]) → fetchWizardSchemas,
      // so setting this here will trigger schema fetch + table pre-check on mount.
      const savedConnectionId: string | null =
        (raw.tables as Array<Record<string, unknown>>)?.[0]?.connection_id as string | null ?? null;

      set((s) => ({
        ...wizardDefaults,
        // Restore non-wizard state
        data: s.data,
        selectedItem: s.selectedItem,
        loading: false,
        // Wizard setup
        wizardActive: true,
        wizardMode: "edit",
        wizardModelId: modelId,
        wizardModelName: (raw.name ?? "") as string,
        // Pre-select the connection used when the model was created
        wizardConnectionId: savedConnectionId,
        // Pre-check the saved table IDs so they render with checkmarks
        wizardTableIds: new Set(tables.map((t) => t.id)),
        wizardStep: 1,
        // Populate all per-model data slices
        modelTables: { ...s.modelTables, [modelId]: tables },
        modelMappings: { ...s.modelMappings, [modelId]: mappings },
        modelRelations: { ...s.modelRelations, [modelId]: relations },
        modelRules: { ...s.modelRules, [modelId]: rules },
        modelMetrics: { ...s.modelMetrics, [modelId]: metrics },
        modelRls: { ...s.modelRls, [modelId]: rlsRules },
        modelMasking: { ...s.modelMasking, [modelId]: masking },
      }));
    } catch (e) {
      set({ loading: false, error: (e as Error).message });
    }
  },

  resetWizard: () => set({ ...wizardDefaults, wizardTableIds: new Set(), wizardStep: 1 }),
  setWizardModelName: (name) => set({ wizardModelName: name }),
  setWizardConnection: (id) => set({
    wizardConnectionId: id,
    wizardTableIds: new Set(),
    wizardSchemas: [],
    wizardSchemaTables: {},
    wizardSelectedSchema: null,
    wizardFetchError: null,
  }),
  toggleWizardTable: (id) => { const next = new Set(get().wizardTableIds); if (next.has(id)) next.delete(id); else next.add(id); set({ wizardTableIds: next }); },
  setWizardStep: (step) => set({ wizardStep: step }),
  fetchWizardSchemas: async (connectionId) => {
    const cached = wizardSchemaCache[connectionId];

    if (cached) {
      // Cache hit — serve immediately, no loading flash
      set({
        wizardSchemas: cached.schemas,
        wizardSchemaTables: cached.schemaTables,
        wizardSelectedSchema: cached.schemas[0] ?? null,
        wizardFetchingSchemas: false,
        wizardRevalidatingSchemas: true,
        wizardFetchError: null,
      });
    } else {
      // Cache miss — show full loading spinner
      set({
        wizardFetchingSchemas: true,
        wizardRevalidatingSchemas: false,
        wizardFetchError: null,
        wizardSchemas: [],
        wizardSchemaTables: {},
        wizardSelectedSchema: null,
      });
    }

    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const dsRes = await apiClient.get<any>(`/data-sources/${connectionId}`);
      if (!dsRes.success) {
        set({ wizardFetchError: dsRes.message, wizardFetchingSchemas: false, wizardRevalidatingSchemas: false });
        return;
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const ds = dsRes.data as any;
      let connectorType = ((ds.type || ds.connector_type || "") as string).toLowerCase();
      if (!connectorType && ds.connection_id) {
        const connectors = useConnectorsStore.getState().data;
        const matched = connectors.find((c) => (c as unknown as Record<string, unknown>).id === ds.connection_id);
        if (matched) {
          connectorType = (((matched as unknown as Record<string, unknown>).slug as string) ?? "").toLowerCase();
        }
      }
      const authConfig = (ds.auth_config as Record<string, unknown>) ?? {};

      const metaRes = await apiClient.post<{ schemas: { schema_name: string; tables: { table_name: string; table_type: string; columns: { column_name: string; data_type: string; is_primary_key: boolean }[] }[] }[] }>(
        "/data-sources/full-metadata",
        { connector_type: connectorType, config: authConfig },
      );
      if (!metaRes.success) {
        set({ wizardFetchError: metaRes.message, wizardFetchingSchemas: false, wizardRevalidatingSchemas: false });
        return;
      }
      const rawSchemas = metaRes.data?.schemas ?? [];

      const rawObjects = (ds.objects as Array<{ name?: string }>) ?? [];
      const allowedIds: Set<string> | null =
        rawObjects.length > 0
          ? new Set(rawObjects.map((o) => o.name ?? "").filter(Boolean))
          : null;

      const schemaTables: Record<string, WizardTableMeta[]> = {};
      for (const s of rawSchemas) {
        const tables = (s.tables ?? [])
          .filter((t) => !allowedIds || allowedIds.has(`${s.schema_name}.${t.table_name}`))
          .map((t) => ({
            id: `${s.schema_name}.${t.table_name}`,
            table_name: t.table_name,
            table_type: t.table_type,
            schema: s.schema_name,
            columns: (t.columns ?? []).map((c) => ({
              column_name: c.column_name,
              data_type: c.data_type,
              is_primary_key: c.is_primary_key,
            })),
          }));
        if (tables.length > 0) {
          schemaTables[s.schema_name] = tables;
        }
      }
      const schemaNames = Object.keys(schemaTables);

      // Update cache
      wizardSchemaCache[connectionId] = { schemas: schemaNames, schemaTables };

      set({
        wizardSchemas: schemaNames,
        wizardSchemaTables: schemaTables,
        wizardSelectedSchema: schemaNames[0] ?? null,
        wizardFetchingSchemas: false,
        wizardRevalidatingSchemas: false,
      });
    } catch (e) {
      set({ wizardFetchError: (e as Error).message, wizardFetchingSchemas: false, wizardRevalidatingSchemas: false });
    }
  },

  setWizardSelectedSchema: (schema) => set({ wizardSelectedSchema: schema }),

  saveWizard: async () => {
    await get().ensureWizardModel();
    const modelId = get().wizardModelId;
    if (modelId) await get().update(modelId, { name: get().wizardModelName });
  },
  deployWizard: async (versionLabel: string, mode?: "new" | "edit") => {
    const STEP_NAMES = ["Entities", "Attribute Definition", "Relations", "Rules", "Metrics", "Security"];
    set({ wizardStepSaving: true, wizardDeployError: null, wizardStepSaveError: null });

    // Save all steps in sequence before deploying
    for (let step = 1; step <= 6; step++) {
      await get().saveCurrentStep(step);
      const error = get().wizardStepSaveError;
      if (error) {
        // Stop immediately and report which step failed
        set({
          wizardStepSaving: false,
          wizardDeployError: `Step ${step} (${STEP_NAMES[step - 1]}) failed: ${error}`,
        });
        return { success: false, failedStep: step };
      }
    }

    const modelId = get().wizardModelId;
    if (!modelId) {
      set({ wizardStepSaving: false, wizardDeployError: "No model ID available" });
      return { success: false };
    }

    try {
      // In edit mode, just bump version without changing status to "active"
      const isEditMode = mode === "edit";
      const updatePayload: Record<string, unknown> = {
        version: versionLabel.trim(),
      };
      if (!isEditMode) {
        updatePayload.status = "active";
      }

      const res = await apiClient.put(`/semantic-models/${modelId}`, updatePayload);
      if (!res.success) {
        set({ wizardStepSaving: false, wizardDeployError: res.message || "Failed to update model status" });
        return { success: false };
      }

      // Success — reset wizard state
      set({ ...wizardDefaults, wizardTableIds: new Set(), wizardStep: 1 });
      return { success: true };
    } catch (e) {
      set({ wizardStepSaving: false, wizardDeployError: (e as Error).message });
      return { success: false };
    }
  },
}));
