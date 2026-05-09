/**
 * Pipeline Workspace — Mock semantic model detail data for the pipeline builder context.
 *
 * Reuses the existing `mockSemanticModels` from `pipeline-builder-mock.ts` as the list source
 * and provides a detail lookup function for use in the Inspector Panel.
 */

import { mockSemanticModels } from "./pipeline-builder-mock";
import type { SemanticModelDef } from "../types";

// ── Detail Types ────────────────────────────────────────────────────────────

export interface SemanticModelEntity {
  id: string;
  name: string;
  description: string;
  sourceTables: Array<{
    name: string;
    databaseType: string;
    columnCount: number;
  }>;
}

export interface SemanticModelDetail {
  id: string;
  name: string;
  version: string;
  status: "ACTIVE" | "DRAFT";
  entityCount: number;
  entities: SemanticModelEntity[];
}

// ── Mock Entity Data ────────────────────────────────────────────────────────

const semanticModelEntities: Record<string, SemanticModelEntity[]> = {
  "sm-1": [
    { id: "ent-1-1", name: "Patient", description: "Core patient demographic and identification data", sourceTables: [{ name: "raw_patients", databaseType: "Postgres", columnCount: 24 }, { name: "patient_demographics", databaseType: "Snowflake", columnCount: 18 }] },
    { id: "ent-1-2", name: "Encounter", description: "Patient visit and encounter records", sourceTables: [{ name: "raw_encounters", databaseType: "Postgres", columnCount: 15 }] },
    { id: "ent-1-3", name: "Diagnosis", description: "Clinical diagnosis codes and descriptions", sourceTables: [{ name: "diagnosis_codes", databaseType: "Postgres", columnCount: 8 }, { name: "icd10_reference", databaseType: "Snowflake", columnCount: 6 }] },
    { id: "ent-1-4", name: "Medication", description: "Prescribed and administered medications", sourceTables: [{ name: "medications", databaseType: "Postgres", columnCount: 12 }] },
    { id: "ent-1-5", name: "Provider", description: "Healthcare provider information", sourceTables: [{ name: "providers", databaseType: "Postgres", columnCount: 10 }, { name: "provider_specialties", databaseType: "Postgres", columnCount: 5 }] },
  ],
  "sm-2": [
    { id: "ent-2-1", name: "Invoice", description: "Invoice header with billing metadata", sourceTables: [{ name: "invoices", databaseType: "MSSQL", columnCount: 20 }] },
    { id: "ent-2-2", name: "LineItem", description: "Individual line items within an invoice", sourceTables: [{ name: "invoice_lines", databaseType: "MSSQL", columnCount: 14 }] },
    { id: "ent-2-3", name: "Vendor", description: "Vendor and supplier master data", sourceTables: [{ name: "vendors", databaseType: "MSSQL", columnCount: 16 }, { name: "vendor_contacts", databaseType: "MSSQL", columnCount: 8 }] },
    { id: "ent-2-4", name: "Payment", description: "Payment transactions and settlement records", sourceTables: [{ name: "payments", databaseType: "MSSQL", columnCount: 11 }] },
  ],
  "sm-3": [
    { id: "ent-3-1", name: "Product", description: "Product catalog and SKU information", sourceTables: [{ name: "products", databaseType: "Databricks", columnCount: 22 }] },
    { id: "ent-3-2", name: "Warehouse", description: "Warehouse locations and capacity data", sourceTables: [{ name: "warehouses", databaseType: "Databricks", columnCount: 9 }] },
    { id: "ent-3-3", name: "StockLevel", description: "Current and historical stock quantities", sourceTables: [{ name: "stock_levels", databaseType: "Databricks", columnCount: 7 }, { name: "stock_history", databaseType: "Databricks", columnCount: 10 }] },
    { id: "ent-3-4", name: "Transfer", description: "Inter-warehouse transfer records", sourceTables: [{ name: "transfers", databaseType: "Databricks", columnCount: 13 }] },
    { id: "ent-3-5", name: "Supplier", description: "Supplier information and lead times", sourceTables: [{ name: "suppliers", databaseType: "Databricks", columnCount: 15 }] },
    { id: "ent-3-6", name: "PurchaseOrder", description: "Purchase order headers and status tracking", sourceTables: [{ name: "purchase_orders", databaseType: "Databricks", columnCount: 18 }] },
  ],
  "sm-4": [
    { id: "ent-4-1", name: "Customer", description: "Customer master data with segmentation attributes", sourceTables: [{ name: "customers", databaseType: "Redshift", columnCount: 28 }] },
    { id: "ent-4-2", name: "Address", description: "Customer address and geographic data", sourceTables: [{ name: "addresses", databaseType: "Redshift", columnCount: 12 }] },
    { id: "ent-4-3", name: "Segment", description: "Customer segmentation and classification", sourceTables: [{ name: "segments", databaseType: "Redshift", columnCount: 6 }, { name: "segment_rules", databaseType: "Redshift", columnCount: 8 }] },
  ],
  "sm-5": [
    { id: "ent-5-1", name: "Sale", description: "Sales transaction fact records", sourceTables: [{ name: "sales_fact", databaseType: "BigQuery", columnCount: 19 }] },
    { id: "ent-5-2", name: "SalesChannel", description: "Sales channel dimension data", sourceTables: [{ name: "channels", databaseType: "BigQuery", columnCount: 7 }] },
    { id: "ent-5-3", name: "Region", description: "Geographic region hierarchy", sourceTables: [{ name: "regions", databaseType: "BigQuery", columnCount: 9 }] },
    { id: "ent-5-4", name: "TimePeriod", description: "Time dimension with fiscal calendar support", sourceTables: [{ name: "time_dim", databaseType: "BigQuery", columnCount: 14 }] },
    { id: "ent-5-5", name: "Promotion", description: "Promotional campaigns and discount structures", sourceTables: [{ name: "promotions", databaseType: "BigQuery", columnCount: 11 }, { name: "promo_rules", databaseType: "BigQuery", columnCount: 6 }] },
  ],
};

// ── Lookup Functions ────────────────────────────────────────────────────────

/**
 * Returns all semantic models (list view).
 */
export function getSemanticModels(): SemanticModelDef[] {
  return mockSemanticModels;
}

/**
 * Returns a single semantic model by ID, or undefined if not found.
 */
export function getSemanticModelById(id: string): SemanticModelDef | undefined {
  return mockSemanticModels.find((model) => model.id === id);
}

/**
 * Returns the full detail for a semantic model including entities, source tables,
 * and version info. Returns undefined if the model is not found.
 */
export function getSemanticModelDetail(id: string): SemanticModelDetail | undefined {
  const model = mockSemanticModels.find((m) => m.id === id);
  if (!model) {
    return undefined;
  }

  return {
    id: model.id,
    name: model.name,
    version: model.version,
    status: model.status,
    entityCount: model.entityCount,
    entities: semanticModelEntities[model.id] ?? [],
  };
}

/**
 * Searches semantic models by name (case-insensitive partial match).
 */
export function searchSemanticModels(query: string): SemanticModelDef[] {
  if (!query.trim()) {
    return mockSemanticModels;
  }
  const lowerQuery = query.toLowerCase();
  return mockSemanticModels.filter((model) =>
    model.name.toLowerCase().includes(lowerQuery)
  );
}
