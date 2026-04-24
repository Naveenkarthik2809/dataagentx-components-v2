import type {
  DataSourceConnection,
  SchemaTable,
} from "@/lib/semantic-architect/types";

export const connections: DataSourceConnection[] = [
  { id: "conn-001", name: "Healthcare_DB", isActive: true },
  { id: "conn-002", name: "Patient_Analytics", isActive: false },
  { id: "conn-003", name: "Legacy_Records", isActive: false },
  { id: "conn-add", name: "+ Add Connection", isActive: false },
];

export const tables: SchemaTable[] = [
  {
    id: "tbl-001",
    name: "patient_demographics",
    columnCount: 24,
    rowCount: "1.2M",
    selected: true,
  },
  {
    id: "tbl-002",
    name: "clinical_encounters",
    columnCount: 18,
    rowCount: "4.8M",
    selected: true,
  },
  {
    id: "tbl-003",
    name: "lab_results",
    columnCount: 32,
    rowCount: "12.3M",
    selected: false,
  },
  {
    id: "tbl-004",
    name: "medication_orders",
    columnCount: 15,
    rowCount: "3.1M",
    selected: false,
  },
  {
    id: "tbl-005",
    name: "billing_transactions",
    columnCount: 22,
    rowCount: "8.7M",
    selected: false,
  },
  {
    id: "tbl-006",
    name: "provider_directory",
    columnCount: 11,
    rowCount: "45K",
    selected: false,
  },
  {
    id: "tbl-007",
    name: "insurance_claims",
    columnCount: 28,
    rowCount: "6.4M",
    selected: true,
  },
  {
    id: "tbl-008",
    name: "facility_locations",
    columnCount: 9,
    rowCount: "1.2K",
    selected: false,
  },
];
