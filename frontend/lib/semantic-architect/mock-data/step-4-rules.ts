import type { ValidationRule } from "@/lib/semantic-architect/types";

export const rules: ValidationRule[] = [
  {
    id: "rule-001",
    name: "Non-Null Customer Email",
    status: "active",
    targetEntity: "DIM_CUSTOMERS",
    condition: "IF email IS NULL",
    action: "RAISE VIOLATION",
    sqlExpression:
      "SELECT customer_id\nFROM DIM_CUSTOMERS\nWHERE email IS NULL;",
  },
  {
    id: "rule-002",
    name: "Positive Sale Amount",
    status: "active",
    targetEntity: "FACT_SALES",
    condition: "IF sale_amount <= 0",
    action: "RAISE VIOLATION",
    sqlExpression:
      "SELECT sale_id\nFROM FACT_SALES\nWHERE sale_amount <= 0;",
  },
  {
    id: "rule-003",
    name: "Valid Order Date Range",
    status: "failing",
    targetEntity: "FACT_ORDERS",
    condition: "IF order_date > CURRENT_DATE OR order_date < '2000-01-01'",
    action: "RAISE VIOLATION",
    sqlExpression:
      "SELECT order_id\nFROM FACT_ORDERS\nWHERE order_date > CURRENT_DATE\n   OR order_date < '2000-01-01';",
  },
  {
    id: "rule-004",
    name: "Referential Integrity: Product FK",
    status: "active",
    targetEntity: "FACT_SALES",
    condition: "IF product_id NOT IN DIM_PRODUCTS",
    action: "RAISE VIOLATION",
    sqlExpression:
      "SELECT sale_id\nFROM FACT_SALES s\nLEFT JOIN DIM_PRODUCTS p\n  ON s.product_id = p.product_id\nWHERE p.product_id IS NULL;",
  },
];
