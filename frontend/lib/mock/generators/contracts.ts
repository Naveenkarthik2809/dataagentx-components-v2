import { mockId, daysAgo } from "./helpers";

export interface Contract {
  id: string;
  name: string;
  dataObject: string;
  owner: string;
  status: "compliant" | "warning" | "violated";
  slaTarget: number;
  slaActual: number;
  validationRules: number;
  lastValidatedAt: string;
  createdAt: string;
}

const objects = ["users", "orders", "products", "transactions", "events", "sessions", "invoices", "payments", "subscriptions", "campaigns"];
const statuses: Contract["status"][] = ["compliant", "compliant", "compliant", "warning", "violated"];

export const contracts: Contract[] = Array.from({ length: 22 }, (_, i) => ({
  id: mockId("ctr"),
  name: `${objects[i % objects.length]}_quality_contract`,
  dataObject: objects[i % objects.length],
  owner: ["alice@dataagentx.io", "bob@dataagentx.io", "carol@dataagentx.io"][i % 3],
  status: statuses[i % statuses.length],
  slaTarget: 99.5,
  slaActual: 95 + (i % 5),
  validationRules: 3 + (i % 8),
  lastValidatedAt: daysAgo(i % 3),
  createdAt: daysAgo(60 + i * 2),
}));
