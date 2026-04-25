import type {
  DataSourceConnection,
  SchemaTable,
} from "@/lib/semantic-architect/types";

export const connections: DataSourceConnection[] = [
  { id: "conn-001", name: "Healthcare_DB", isActive: true },
  { id: "conn-002", name: "Patient_Analytics", isActive: false },
  { id: "conn-003", name: "Legacy_Records", isActive: false },
];

export const tables: SchemaTable[] = [
  // Healthcare_DB tables
  {
    id: "tbl-001",
    name: "patient_demographics",
    connectionId: "conn-001",
    columnCount: 6,
    rowCount: "1.2M",
    selected: true,
    columns: [
      { name: "patient_id", type: "INT" },
      { name: "first_name", type: "VARCHAR(255)" },
      { name: "last_name", type: "VARCHAR(255)" },
      { name: "email", type: "VARCHAR(255)" },
      { name: "date_of_birth", type: "DATE" },
      { name: "region", type: "VARCHAR(100)" },
    ],
  },
  {
    id: "tbl-002",
    name: "clinical_encounters",
    connectionId: "conn-001",
    columnCount: 5,
    rowCount: "4.8M",
    selected: true,
    columns: [
      { name: "encounter_id", type: "INT" },
      { name: "patient_id", type: "INT" },
      { name: "provider_id", type: "INT" },
      { name: "encounter_date", type: "TIMESTAMP" },
      { name: "diagnosis_code", type: "VARCHAR(20)" },
    ],
  },
  {
    id: "tbl-003",
    name: "lab_results",
    connectionId: "conn-001",
    columnCount: 5,
    rowCount: "12.3M",
    selected: false,
    columns: [
      { name: "result_id", type: "INT" },
      { name: "patient_id", type: "INT" },
      { name: "test_name", type: "VARCHAR(255)" },
      { name: "result_value", type: "DECIMAL(10,2)" },
      { name: "result_date", type: "TIMESTAMP" },
    ],
  },
  {
    id: "tbl-004",
    name: "medication_orders",
    connectionId: "conn-001",
    columnCount: 5,
    rowCount: "3.1M",
    selected: false,
    columns: [
      { name: "order_id", type: "INT" },
      { name: "patient_id", type: "INT" },
      { name: "medication_name", type: "VARCHAR(255)" },
      { name: "dosage", type: "VARCHAR(100)" },
      { name: "prescribed_date", type: "TIMESTAMP" },
    ],
  },
  // Patient_Analytics tables
  {
    id: "tbl-005",
    name: "patient_risk_scores",
    connectionId: "conn-002",
    columnCount: 4,
    rowCount: "800K",
    selected: false,
    columns: [
      { name: "patient_id", type: "INT" },
      { name: "risk_score", type: "DECIMAL(5,2)" },
      { name: "risk_category", type: "VARCHAR(50)" },
      { name: "computed_date", type: "TIMESTAMP" },
    ],
  },
  {
    id: "tbl-006",
    name: "readmission_predictions",
    connectionId: "conn-002",
    columnCount: 4,
    rowCount: "450K",
    selected: false,
    columns: [
      { name: "prediction_id", type: "INT" },
      { name: "patient_id", type: "INT" },
      { name: "probability", type: "DECIMAL(5,4)" },
      { name: "model_version", type: "VARCHAR(20)" },
    ],
  },
  {
    id: "tbl-007",
    name: "treatment_outcomes",
    connectionId: "conn-002",
    columnCount: 5,
    rowCount: "1.5M",
    selected: false,
    columns: [
      { name: "outcome_id", type: "INT" },
      { name: "patient_id", type: "INT" },
      { name: "treatment_type", type: "VARCHAR(100)" },
      { name: "outcome_status", type: "VARCHAR(50)" },
      { name: "follow_up_date", type: "DATE" },
    ],
  },
  // Legacy_Records tables
  {
    id: "tbl-008",
    name: "legacy_patients",
    connectionId: "conn-003",
    columnCount: 4,
    rowCount: "2.1M",
    selected: false,
    columns: [
      { name: "legacy_id", type: "INT" },
      { name: "full_name", type: "VARCHAR(500)" },
      { name: "ssn", type: "VARCHAR(11)" },
      { name: "created_at", type: "TIMESTAMP" },
    ],
  },
  {
    id: "tbl-009",
    name: "legacy_billing",
    connectionId: "conn-003",
    columnCount: 5,
    rowCount: "5.6M",
    selected: false,
    columns: [
      { name: "bill_id", type: "INT" },
      { name: "legacy_id", type: "INT" },
      { name: "amount", type: "DECIMAL(12,2)" },
      { name: "bill_date", type: "DATE" },
      { name: "status", type: "VARCHAR(20)" },
    ],
  },
];
