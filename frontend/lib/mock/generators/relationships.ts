import { mockId, daysAgo } from "./helpers";

export interface Relationship {
  id: string;
  name: string;
  sourceEntity: string;
  targetEntity: string;
  cardinality: "one-to-one" | "one-to-many" | "many-to-many";
  sourceField: string;
  targetField: string;
  integrityRule: "cascade" | "restrict" | "set_null" | "no_action";
  createdAt: string;
}

const entities = ["users", "orders", "products", "transactions", "events", "sessions", "invoices", "payments", "subscriptions", "campaigns", "leads"];
const cardinalities: Relationship["cardinality"][] = ["one-to-one", "one-to-many", "one-to-many", "many-to-many"];
const rules: Relationship["integrityRule"][] = ["cascade", "restrict", "set_null", "no_action"];

export const relationships: Relationship[] = Array.from({ length: 22 }, (_, i) => ({
  id: mockId("rel"),
  name: `${entities[i % entities.length]}_to_${entities[(i + 1) % entities.length]}`,
  sourceEntity: entities[i % entities.length],
  targetEntity: entities[(i + 1) % entities.length],
  cardinality: cardinalities[i % cardinalities.length],
  sourceField: "id",
  targetField: `${entities[i % entities.length]}_id`,
  integrityRule: rules[i % rules.length],
  createdAt: daysAgo(45 + i * 2),
}));
