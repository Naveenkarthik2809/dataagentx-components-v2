/**
 * Centralized mock data for semantic model tables.
 * Used by the domain modeler entities page when a semantic model is selected
 * in the sidebar to show its tables/entities.
 */

export interface SemanticModelTable {
  id: string;
  schema: string;
  name: string;
  rows: string;
  columns: number;
  tags: string[];
}

/** Mock tables keyed by semantic model name pattern */
const MODEL_TABLES: Record<string, SemanticModelTable[]> = {
  default: [
    { id: "smt-1", schema: "analytics", name: "dim_patients", rows: "2.4M", columns: 18, tags: ["patient_id (PK)", "status"] },
    { id: "smt-2", schema: "analytics", name: "dim_providers", rows: "45K", columns: 12, tags: ["provider_id (PK)", "specialty_id (FK)"] },
    { id: "smt-3", schema: "analytics", name: "fact_encounters", rows: "8.1M", columns: 24, tags: ["encounter_id (PK)", "patient_id (FK)"] },
    { id: "smt-4", schema: "analytics", name: "fact_claims", rows: "12.5M", columns: 32, tags: ["claim_id (PK)", "encounter_id (FK)"] },
    { id: "smt-5", schema: "analytics", name: "dim_locations", rows: "1.2K", columns: 8, tags: ["location_id (PK)"] },
    { id: "smt-6", schema: "analytics", name: "dim_dates", rows: "3.6K", columns: 10, tags: ["date_key (PK)"] },
  ],
  patient: [
    { id: "smt-p1", schema: "clinical", name: "patients", rows: "2.4M", columns: 22, tags: ["patient_id (PK)", "region"] },
    { id: "smt-p2", schema: "clinical", name: "encounters", rows: "8.1M", columns: 18, tags: ["encounter_id (PK)", "patient_id (FK)"] },
    { id: "smt-p3", schema: "clinical", name: "diagnoses", rows: "15.3M", columns: 14, tags: ["diagnosis_id (PK)", "encounter_id (FK)"] },
    { id: "smt-p4", schema: "clinical", name: "medications", rows: "6.7M", columns: 16, tags: ["medication_id (PK)", "patient_id (FK)"] },
    { id: "smt-p5", schema: "clinical", name: "providers", rows: "45K", columns: 12, tags: ["provider_id (PK)", "department"] },
    { id: "smt-p6", schema: "clinical", name: "appointments", rows: "3.2M", columns: 10, tags: ["appointment_id (PK)", "patient_id (FK)"] },
    { id: "smt-p7", schema: "ref", name: "icd_codes", rows: "72K", columns: 6, tags: ["code (PK)"] },
  ],
  inventory: [
    { id: "smt-i1", schema: "warehouse", name: "products", rows: "120K", columns: 14, tags: ["product_id (PK)", "category"] },
    { id: "smt-i2", schema: "warehouse", name: "inventory", rows: "890K", columns: 10, tags: ["inventory_id (PK)", "product_id (FK)"] },
    { id: "smt-i3", schema: "warehouse", name: "warehouses", rows: "250", columns: 8, tags: ["warehouse_id (PK)", "region"] },
    { id: "smt-i4", schema: "warehouse", name: "shipments", rows: "2.1M", columns: 16, tags: ["shipment_id (PK)", "order_id (FK)"] },
    { id: "smt-i5", schema: "warehouse", name: "suppliers", rows: "5.4K", columns: 12, tags: ["supplier_id (PK)"] },
  ],
  revenue: [
    { id: "smt-r1", schema: "finance", name: "invoices", rows: "4.5M", columns: 18, tags: ["invoice_id (PK)", "client_id (FK)"] },
    { id: "smt-r2", schema: "finance", name: "payments", rows: "6.2M", columns: 12, tags: ["payment_id (PK)", "invoice_id (FK)"] },
    { id: "smt-r3", schema: "finance", name: "subscriptions", rows: "320K", columns: 14, tags: ["subscription_id (PK)", "user_id (FK)"] },
    { id: "smt-r4", schema: "finance", name: "transactions", rows: "18.7M", columns: 20, tags: ["transaction_id (PK)", "account_id (FK)"] },
    { id: "smt-r5", schema: "finance", name: "accounts", rows: "1.1M", columns: 10, tags: ["account_id (PK)"] },
  ],
};

/**
 * Get mock tables for a semantic model based on its name.
 * Matches keywords in the model name to return relevant tables.
 */
export function getSemanticModelTables(modelName: string): SemanticModelTable[] {
  const lower = modelName.toLowerCase();
  if (lower.includes("patient") || lower.includes("clinical") || lower.includes("health")) {
    return MODEL_TABLES.patient;
  }
  if (lower.includes("inventory") || lower.includes("warehouse") || lower.includes("product") || lower.includes("ledger")) {
    return MODEL_TABLES.inventory;
  }
  if (lower.includes("revenue") || lower.includes("finance") || lower.includes("billing") || lower.includes("payment")) {
    return MODEL_TABLES.revenue;
  }
  return MODEL_TABLES.default;
}
