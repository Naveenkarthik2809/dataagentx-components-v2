import type {
  RawSchemaTable,
  MappedEntity,
} from "@/lib/semantic-architect/types";

export const rawSchemaTables: RawSchemaTable[] = [
  {
    name: "FACT_SALES",
    columns: [
      { name: "sale_id", type: "INT" },
      { name: "customer_id", type: "INT" },
      { name: "product_id", type: "INT" },
      { name: "amount", type: "DECIMAL(12,2)" },
      { name: "discount", type: "DECIMAL(5,2)" },
      { name: "quantity", type: "INT" },
      { name: "sale_date", type: "TIMESTAMP" },
      { name: "region_code", type: "VARCHAR(10)" },
    ],
  },
  {
    name: "DIM_CUSTOMERS",
    columns: [
      { name: "customer_id", type: "INT" },
      { name: "first_name", type: "VARCHAR(255)" },
      { name: "last_name", type: "VARCHAR(255)" },
      { name: "email", type: "VARCHAR(255)" },
      { name: "region", type: "VARCHAR(100)" },
      { name: "signup_date", type: "TIMESTAMP" },
      { name: "loyalty_tier", type: "VARCHAR(50)" },
    ],
  },
];

export const mappedEntities: MappedEntity[] = [
  {
    id: "me-001",
    businessName: "Total Revenue",
    dataType: "currency",
    sqlExpression: "SUM(FACT_SALES.amount - FACT_SALES.discount)",
    governanceTags: ["Confidential", "Internal"],
    retentionPolicy: "7 years",
    accessLevel: "Finance Team",
  },
  {
    id: "me-002",
    businessName: "Customer Full Name",
    dataType: "string",
    sqlExpression:
      "CONCAT(DIM_CUSTOMERS.first_name, ' ', DIM_CUSTOMERS.last_name)",
    governanceTags: ["PII"],
    retentionPolicy: "5 years",
    accessLevel: "Restricted",
  },
  {
    id: "me-003",
    businessName: "Customer Email",
    dataType: "string",
    sqlExpression: "DIM_CUSTOMERS.email",
    governanceTags: ["PII", "Confidential"],
    retentionPolicy: "5 years",
    accessLevel: "Restricted",
  },
  {
    id: "me-004",
    businessName: "Units Sold",
    dataType: "integer",
    sqlExpression: "SUM(FACT_SALES.quantity)",
    governanceTags: ["Internal"],
    retentionPolicy: "7 years",
    accessLevel: "All Teams",
  },
];
