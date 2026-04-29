/**
 * Semantic Architect — Centralized mock/fallback data for wizard pages.
 * All hardcoded fallback entities, schemas, preview data, and data generators
 * used across wizard page components live here.
 */

// ── Fallback Entities (used when no tables are configured) ──────────────────

export const FALLBACK_ENTITIES = ["orders", "customers", "products", "line_items"];

export const FALLBACK_FIELDS = ["order_id", "revenue_amount", "order_date", "customer_id", "status"];

// ── Fallback Schema (used in mapping pages) ─────────────────────────────────

export const FALLBACK_SCHEMA = [
  { table: "fact_sales", columns: ["order_id", "order_date", "revenue_amount", "discount_amount", "customer_id"] },
  { table: "dim_customers", columns: ["customer_id", "customer_name", "email", "region", "segment"] },
  { table: "dim_products", columns: ["product_id", "product_name", "category", "unit_price"] },
];

// ── Fallback Entities for Relations Page ────────────────────────────────────

export const FALLBACK_RELATION_ENTITIES = [
  {
    name: "Patient",
    icon: "person",
    columns: [
      { name: "patient_id", type: "PK" },
      { name: "first_name", type: "VARCHAR" },
      { name: "date_of_birth", type: "DATE" },
    ],
  },
  {
    name: "Encounter",
    icon: "medical_services",
    columns: [
      { name: "encounter_id", type: "PK" },
      { name: "patient_id", type: "FK" },
      { name: "encounter_date", type: "DATETIME" },
    ],
  },
  {
    name: "Provider",
    icon: "badge",
    columns: [
      { name: "provider_id", type: "PK" },
      { name: "provider_name", type: "VARCHAR" },
      { name: "specialty_id", type: "FK" },
    ],
  },
  {
    name: "Location",
    icon: "location_on",
    columns: [
      { name: "location_id", type: "PK" },
      { name: "location_name", type: "VARCHAR" },
      { name: "region", type: "VARCHAR" },
    ],
  },
];

// ── Mock Entities for Security Pages ────────────────────────────────────────

export const MOCK_ENTITIES = ["orders", "customers", "products", "line_items"];

// ── Metrics Preview Data ────────────────────────────────────────────────────

export const MOCK_PREVIEW = [
  { entityId: "ORD-001", baseAmount: "1,250.00", result: "1,312.50" },
  { entityId: "ORD-002", baseAmount: "890.00", result: "934.50" },
  { entityId: "ORD-003", baseAmount: "2,100.00", result: "2,205.00" },
  { entityId: "ORD-004", baseAmount: "450.00", result: "472.50" },
];

// ── Tables Page: Column Generator ───────────────────────────────────────────

export const TABLE_COLUMNS: Record<string, string[]> = {
  patients: ["patient_id", "first_name", "last_name", "email", "date_of_birth", "gender", "phone", "address", "city", "region", "ssn"],
  encounters: ["encounter_id", "patient_id", "provider_id", "encounter_date", "diagnosis_code", "type", "status", "duration_mins"],
  claims: ["claim_id", "encounter_id", "patient_id", "amount", "status", "submitted_date", "payer_id", "cpt_code"],
  providers: ["provider_id", "first_name", "last_name", "specialty", "npi", "department", "hire_date", "active"],
  medications: ["medication_id", "patient_id", "name", "dosage", "frequency", "prescribed_date", "prescribed_by", "status"],
  diagnoses: ["diagnosis_id", "patient_id", "icd_code", "description", "severity", "diagnosed_date", "provider_id"],
  appointments: ["appointment_id", "patient_id", "provider_id", "scheduled_date", "status", "type", "notes"],
  users: ["user_id", "username", "email", "role", "created_at", "last_login", "active"],
  orders: ["order_id", "customer_id", "order_date", "status", "total_amount", "shipping_address"],
  transactions: ["transaction_id", "account_id", "amount", "type", "timestamp", "reference_number", "status"],
  products: ["product_id", "name", "sku", "category", "price", "stock_quantity", "supplier_id"],
  inventory: ["inventory_id", "product_id", "quantity", "warehouse_id", "last_updated", "reorder_level"],
  shipments: ["shipment_id", "order_id", "carrier", "tracking_number", "shipped_date", "status"],
  invoices: ["invoice_id", "client_id", "amount", "due_date", "status", "issued_date"],
  payments: ["payment_id", "invoice_id", "amount", "method", "paid_date", "status"],
  subscriptions: ["subscription_id", "user_id", "plan", "start_date", "end_date", "status", "auto_renew"],
  events: ["event_id", "user_id", "type", "timestamp", "session_id", "source"],
  sessions: ["session_id", "user_id", "started_at", "ended_at", "ip_address", "page_count"],
  logs: ["log_id", "level", "message", "timestamp", "service", "trace_id"],
};

export function getColumns(tableName: string): string[] {
  return (
    TABLE_COLUMNS[tableName.toLowerCase()] ?? [
      `${tableName}_id`, "name", "status", "created_at", "updated_at",
    ]
  );
}

// ── Tables Page: Mock Table Generator ───────────────────────────────────────

export interface MockTable {
  id: string;
  schema: string;
  name: string;
  rows: string;
  columns: number;
  tags: string[];
  columnNames: string[];
}

export function generateMockTables(connectorType: string, count: number): MockTable[] {
  const schemas: Record<string, string[]> = {
    PostgreSQL: ["public", "clinical", "billing", "ref", "audit"],
    MySQL: ["main", "archive", "logs", "ref"],
    Snowflake: ["raw", "staging", "analytics", "marts"],
    BigQuery: ["dataset_prod", "dataset_staging", "dataset_raw"],
    default: ["public", "main", "data"],
  };
  const tableNames = [
    "patients", "encounters", "claims", "providers", "medications",
    "diagnoses", "appointments", "users", "orders", "transactions",
    "products", "inventory", "shipments", "invoices", "payments",
    "subscriptions", "events", "sessions", "logs",
  ];
  const s = schemas[connectorType] ?? schemas.default;
  return Array.from({ length: count }, (_, i) => {
    const name = tableNames[i % tableNames.length];
    const cols = getColumns(name);
    return {
      id: `tbl-${connectorType}-${i}`,
      schema: s[i % s.length],
      name,
      rows: ["1.4M", "8.2M", "12.5M", "45K", "320K", "2.1M", "890K", "5.6M"][i % 8],
      columns: cols.length,
      tags: i % 3 === 2
        ? []
        : [
            `${name.replace(/s$/, "")}_id (PK)`,
            ...(i % 2 === 0 ? ["status"] : [`${tableNames[(i + 3) % tableNames.length].replace(/s$/, "")}_id (FK)`]),
          ],
      columnNames: cols,
    };
  });
}

// ── Validation Page: Preview Row Generator ──────────────────────────────────

export function generatePreviewRows(
  tables: Array<{ name: string; columns: string[] }>,
  count: number,
): Array<Record<string, string>> {
  if (tables.length === 0) return [];
  const base = tables[0];
  const cols = base.columns.length > 0 ? base.columns : ["id", "name", "status"];
  const statuses = ["Active", "At Risk", "Pending"];
  return Array.from({ length: count }, (_, i) => {
    const row: Record<string, string> = {};
    cols.forEach((col) => {
      if (col.endsWith("_id") || col === "id") row[col] = `${base.name.slice(0, 3).toUpperCase()}-${(10000 + i * 137 + 1).toString().padStart(5, "0")}`;
      else if (col.includes("date") || col.includes("_at")) row[col] = `2024-${String(((i * 3 + 1) % 12) + 1).padStart(2, "0")}-${String(((i * 7 + 4) % 28) + 1).padStart(2, "0")}`;
      else if (col.includes("amount") || col.includes("price") || col.includes("revenue") || col.includes("ltv")) row[col] = `${(1000 + i * 1237.5).toFixed(2)}`;
      else if (col.includes("status") || col === "active") row[col] = statuses[i % statuses.length];
      else if (col.includes("score") || col.includes("probability") || col.includes("risk")) row[col] = (0.05 + (i * 0.17) % 0.95).toFixed(2);
      else if (col.includes("count") || col.includes("quantity") || col.includes("num")) row[col] = String(Math.floor(1 + (i * 13) % 99));
      else row[col] = `${col}_sample_${i + 1}`;
    });
    return row;
  });
}
