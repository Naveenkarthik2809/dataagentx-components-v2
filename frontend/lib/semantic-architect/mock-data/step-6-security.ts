import type {
  RlsRule,
  RoleAssignment,
  ColumnMasking,
} from "@/lib/semantic-architect/types";

export const rlsRules: RlsRule[] = [
  {
    id: "rls-001",
    name: "Region-Based Sales Filter",
    entity: "FACT_SALES",
    condition: "region = CURRENT_USER_REGION()",
    role: "Analyst",
  },
  {
    id: "rls-002",
    name: "Department Patient Access",
    entity: "DIM_CUSTOMERS",
    condition: "department_id IN (SELECT dept_id FROM user_departments WHERE user_id = CURRENT_USER())",
    role: "Viewer",
  },
  {
    id: "rls-003",
    name: "Confidential Orders Restriction",
    entity: "FACT_ORDERS",
    condition: "classification != 'CONFIDENTIAL' OR role = 'Admin'",
    role: "Admin",
  },
];

export const roleAssignments: RoleAssignment[] = [
  {
    role: "Admin",
    entities: [
      { name: "FACT_SALES", enabled: true },
      { name: "FACT_ORDERS", enabled: true },
      { name: "DIM_CUSTOMERS", enabled: true },
      { name: "DIM_PRODUCTS", enabled: true },
    ],
  },
  {
    role: "Analyst",
    entities: [
      { name: "FACT_SALES", enabled: true },
      { name: "FACT_ORDERS", enabled: true },
      { name: "DIM_CUSTOMERS", enabled: false },
      { name: "DIM_PRODUCTS", enabled: true },
    ],
  },
  {
    role: "Viewer",
    entities: [
      { name: "FACT_SALES", enabled: true },
      { name: "FACT_ORDERS", enabled: false },
      { name: "DIM_CUSTOMERS", enabled: false },
      { name: "DIM_PRODUCTS", enabled: true },
    ],
  },
];

export const columnMaskings: ColumnMasking[] = [
  {
    column: "email",
    entity: "DIM_CUSTOMERS",
    currentPattern: "partial",
  },
  {
    column: "phone_number",
    entity: "DIM_CUSTOMERS",
    currentPattern: "redact",
  },
  {
    column: "ssn",
    entity: "DIM_CUSTOMERS",
    currentPattern: "hash",
  },
  {
    column: "credit_card",
    entity: "FACT_ORDERS",
    currentPattern: "full",
  },
  {
    column: "sale_amount",
    entity: "FACT_SALES",
    currentPattern: "none",
  },
];
