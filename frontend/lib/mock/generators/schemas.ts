import { mockId, daysAgo } from "./helpers";

export interface SchemaField {
  name: string;
  type: string;
  nullable: boolean;
  description: string;
}

export interface SchemaVersion {
  version: string;
  createdAt: string;
  changeDescription: string;
  fieldCount: number;
}

export interface SchemaNode {
  id: string;
  name: string;
  namespace: string;
  fields: SchemaField[];
  versions: SchemaVersion[];
  currentVersion: string;
  createdAt: string;
}

const fieldTypes = ["string", "integer", "bigint", "boolean", "timestamp", "uuid", "jsonb", "float", "text", "date"];

function makeFields(count: number): SchemaField[] {
  const base: SchemaField[] = [
    { name: "id", type: "uuid", nullable: false, description: "Primary key" },
    { name: "created_at", type: "timestamp", nullable: false, description: "Creation timestamp" },
    { name: "updated_at", type: "timestamp", nullable: true, description: "Last update timestamp" },
  ];
  for (let i = 3; i < count; i++) {
    base.push({
      name: `field_${i}`,
      type: fieldTypes[i % fieldTypes.length],
      nullable: i % 3 === 0,
      description: `Field ${i} description`,
    });
  }
  return base;
}

const schemaNames = [
  "users", "orders", "products", "transactions", "events", "sessions",
  "invoices", "payments", "subscriptions", "campaigns", "leads", "contacts",
  "tickets", "articles", "categories", "tags", "comments", "reviews",
  "shipments", "inventory", "warehouses", "suppliers",
];

export const schemas: SchemaNode[] = schemaNames.map((name, i) => {
  const fieldCount = 5 + (i % 15);
  const versionCount = 1 + (i % 4);
  return {
    id: mockId("sch"),
    name,
    namespace: ["public", "analytics", "staging", "raw"][i % 4],
    fields: makeFields(fieldCount),
    versions: Array.from({ length: versionCount }, (_, v) => ({
      version: `${v + 1}.0.0`,
      createdAt: daysAgo(90 - v * 15),
      changeDescription: v === 0 ? "Initial schema" : `Added ${v} new fields`,
      fieldCount: fieldCount - versionCount + v + 1,
    })),
    currentVersion: `${versionCount}.0.0`,
    createdAt: daysAgo(90),
  };
});
