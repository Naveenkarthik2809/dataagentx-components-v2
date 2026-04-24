import type { Metric } from "@/lib/semantic-architect/types";

export const metrics: Metric[] = [
  {
    id: "metric-001",
    name: "Total Revenue",
    entity: "FACT_SALES",
    aggregation: "SUM",
    dataType: "currency",
    expression:
      "SELECT\n  region,\n  SUM(sale_amount * quantity) AS total_revenue\nFROM FACT_SALES\nGROUP BY region;",
    previewData: [
      { region: "North America", quantity: 1240, total_revenue: 482350.0 },
      { region: "Europe", quantity: 870, total_revenue: 319200.5 },
      { region: "Asia Pacific", quantity: 1560, total_revenue: 578900.75 },
    ],
  },
  {
    id: "metric-002",
    name: "Order Count",
    entity: "FACT_ORDERS",
    aggregation: "COUNT",
    dataType: "integer",
    expression:
      "SELECT\n  status,\n  COUNT(order_id) AS order_count\nFROM FACT_ORDERS\nGROUP BY status;",
    previewData: [
      { status: "Completed", order_count: 3842 },
      { status: "Pending", order_count: 417 },
      { status: "Cancelled", order_count: 89 },
      { status: "Refunded", order_count: 156 },
    ],
  },
  {
    id: "metric-003",
    name: "Average Order Value",
    entity: "FACT_ORDERS",
    aggregation: "AVG",
    dataType: "decimal",
    expression:
      "SELECT\n  product_category,\n  AVG(order_total) AS avg_order_value\nFROM FACT_ORDERS\n  JOIN DIM_PRODUCTS USING (product_id)\nGROUP BY product_category;",
    previewData: [
      { product_category: "Electronics", avg_order_value: 284.5 },
      { product_category: "Apparel", avg_order_value: 67.3 },
      { product_category: "Home & Garden", avg_order_value: 142.8 },
    ],
  },
  {
    id: "metric-004",
    name: "Customer Retention Rate",
    entity: "DIM_CUSTOMERS",
    aggregation: "AVG",
    dataType: "percentage",
    expression:
      "SELECT\n  cohort_month,\n  AVG(CASE WHEN is_retained THEN 1 ELSE 0 END) * 100\n    AS retention_rate\nFROM DIM_CUSTOMERS\nGROUP BY cohort_month;",
    previewData: [
      { cohort_month: "2024-01", total_customers: 520, retention_rate: 78.4 },
      { cohort_month: "2024-02", total_customers: 610, retention_rate: 82.1 },
      { cohort_month: "2024-03", total_customers: 475, retention_rate: 74.9 },
    ],
  },
];
