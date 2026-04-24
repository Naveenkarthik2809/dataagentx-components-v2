import type { Relationship } from "@/lib/semantic-architect/types";

export const relationships: Relationship[] = [
  {
    id: "rel-001",
    sourceEntity: "FACT_SALES",
    targetEntity: "DIM_CUSTOMERS",
    cardinality: "N:1",
    primaryKey: "customer_id",
    foreignKey: "customer_id",
    joinType: "inner",
    alias: "sales_customer",
  },
  {
    id: "rel-002",
    sourceEntity: "FACT_SALES",
    targetEntity: "DIM_PRODUCTS",
    cardinality: "N:1",
    primaryKey: "product_id",
    foreignKey: "product_id",
    joinType: "left",
    alias: "sales_product",
  },
  {
    id: "rel-003",
    sourceEntity: "DIM_CUSTOMERS",
    targetEntity: "FACT_ORDERS",
    cardinality: "1:N",
    primaryKey: "customer_id",
    foreignKey: "customer_id",
    joinType: "left",
    alias: "customer_orders",
  },
  {
    id: "rel-004",
    sourceEntity: "FACT_ORDERS",
    targetEntity: "DIM_PRODUCTS",
    cardinality: "N:M",
    primaryKey: "order_id",
    foreignKey: "product_id",
    joinType: "inner",
    alias: "order_items",
  },
];
