import { mockId, daysAgo } from "./helpers";

export interface DataObject {
  id: string;
  name: string;
  type: "table" | "view" | "materialized_view" | "stream";
  source: string;
  fieldCount: number;
  rowCount: number;
  lastUpdatedAt: string;
  createdAt: string;
  owner: string;
}

const names = [
  "users", "orders", "products", "transactions", "events", "sessions",
  "invoices", "payments", "subscriptions", "campaigns", "leads", "contacts",
  "tickets", "articles", "categories", "tags", "comments", "reviews",
  "shipments", "inventory", "warehouses", "suppliers",
];
const types: DataObject["type"][] = ["table", "table", "view", "materialized_view", "stream"];
const srcs = ["PostgreSQL_Main", "Snowflake_Analytics", "BigQuery_Prod", "MySQL_Staging"];

export const dataObjects: DataObject[] = names.map((name, i) => ({
  id: mockId("dobj"),
  name,
  type: types[i % types.length],
  source: srcs[i % srcs.length],
  fieldCount: 5 + (i % 30),
  rowCount: 1000 + i * 8765,
  lastUpdatedAt: daysAgo(i % 10),
  createdAt: daysAgo(90 + i),
  owner: ["alice@dataagentx.io", "bob@dataagentx.io"][i % 2],
}));
