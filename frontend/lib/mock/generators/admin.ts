import { mockId, daysAgo } from "./helpers";

export interface User {
  id: string;
  name: string;
  email: string;
  role: "admin" | "editor" | "viewer";
  status: "active" | "inactive" | "suspended";
  lastLoginAt: string;
  createdAt: string;
}

export interface Workspace {
  id: string;
  name: string;
  description: string;
  memberCount: number;
  plan: "free" | "pro" | "enterprise";
  status: "active" | "suspended";
  createdAt: string;
  owner: string;
}

export interface AuditLog {
  id: string;
  action: string;
  resource: string;
  userId: string;
  userName: string;
  ipAddress: string;
  timestamp: string;
  details: string;
}

export interface BillingRecord {
  id: string;
  period: string;
  amount: number;
  currency: string;
  status: "paid" | "pending" | "overdue";
  invoiceUrl: string;
  createdAt: string;
}

const firstNames = ["Alice", "Bob", "Carol", "Dave", "Eve", "Frank", "Grace", "Hank", "Ivy", "Jack", "Kate", "Leo", "Mia", "Nick", "Olivia", "Pete", "Quinn", "Rosa", "Sam", "Tina", "Uma", "Vic"];
const lastNames = ["Chen", "Smith", "Patel", "Kim", "Garcia", "Müller", "Tanaka", "Silva", "Johnson", "Lee"];
const roles: User["role"][] = ["admin", "editor", "editor", "viewer", "viewer"];
const userStatuses: User["status"][] = ["active", "active", "active", "inactive", "suspended"];

export const users: User[] = firstNames.map((first, i) => {
  const last = lastNames[i % lastNames.length];
  return {
    id: mockId("usr"),
    name: `${first} ${last}`,
    email: `${first.toLowerCase()}.${last.toLowerCase()}@dataagentx.io`,
    role: roles[i % roles.length],
    status: userStatuses[i % userStatuses.length],
    lastLoginAt: daysAgo(i % 10),
    createdAt: daysAgo(180 - i * 7),
  };
});

const plans: Workspace["plan"][] = ["free", "pro", "pro", "enterprise"];

export const workspaces: Workspace[] = Array.from({ length: 22 }, (_, i) => ({
  id: mockId("ws"),
  name: `${["Engineering", "Analytics", "Data Ops", "Research", "Marketing", "Finance", "Security", "Platform", "ML Ops", "QA", "DevOps"][i % 11]} Workspace ${Math.floor(i / 11) + 1}`,
  description: `Workspace for ${["engineering", "analytics", "data operations", "research", "marketing", "finance", "security", "platform", "ML operations", "QA", "DevOps"][i % 11]} team`,
  memberCount: 3 + (i % 20),
  plan: plans[i % plans.length],
  status: i % 8 === 7 ? "suspended" : "active",
  createdAt: daysAgo(120 + i * 5),
  owner: users[i % users.length].email,
}));

const auditActions = ["create", "update", "delete", "login", "logout", "export", "import", "execute", "configure", "deploy"];
const auditResources = ["source", "destination", "pipeline", "agent", "model", "report", "rule", "user", "workspace", "policy"];

export const auditLogs: AuditLog[] = Array.from({ length: 24 }, (_, i) => ({
  id: mockId("aud"),
  action: auditActions[i % auditActions.length],
  resource: auditResources[i % auditResources.length],
  userId: users[i % users.length].id,
  userName: users[i % users.length].name,
  ipAddress: `192.168.${1 + (i % 5)}.${10 + i}`,
  timestamp: daysAgo(i % 30),
  details: `${auditActions[i % auditActions.length]} ${auditResources[i % auditResources.length]} #${i + 1}`,
}));

const billingStatuses: BillingRecord["status"][] = ["paid", "paid", "paid", "pending", "overdue"];

export const billingRecords: BillingRecord[] = Array.from({ length: 12 }, (_, i) => ({
  id: mockId("bil"),
  period: `2024-${String(i + 1).padStart(2, "0")}`,
  amount: 500 + i * 150,
  currency: "USD",
  status: billingStatuses[i % billingStatuses.length],
  invoiceUrl: `https://billing.dataagentx.io/invoices/${i + 1}`,
  createdAt: daysAgo(365 - i * 30),
}));
