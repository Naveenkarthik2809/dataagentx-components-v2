import { mockId, daysAgo } from "./helpers";

export interface Rule {
  id: string;
  name: string;
  type: "validation" | "transformation" | "routing" | "alerting" | "compliance";
  priority: number;
  status: "active" | "inactive" | "draft";
  conditionCount: number;
  actionCount: number;
  lastTriggeredAt: string | null;
  createdAt: string;
  owner: string;
}

export interface Policy {
  id: string;
  name: string;
  description: string;
  scope: "global" | "workspace" | "pipeline" | "source";
  ruleCount: number;
  status: "enforced" | "audit" | "disabled";
  createdAt: string;
  owner: string;
}

const ruleNames = [
  "Null Check Required Fields", "Email Format Validation", "Date Range Constraint",
  "Duplicate Detection", "PII Masking", "Currency Normalization",
  "Route High Priority", "Alert on Failure", "SLA Breach Notification",
  "GDPR Compliance Check", "Data Retention Policy", "Schema Drift Alert",
  "Threshold Breach", "Anomaly Flag", "Quality Score Gate",
  "Freshness Check", "Volume Spike Alert", "Format Standardization",
  "Cross-Reference Validation", "Completeness Check", "Consistency Rule",
  "Timeliness Constraint",
];
const ruleTypes: Rule["type"][] = ["validation", "transformation", "routing", "alerting", "compliance"];
const ruleStatuses: Rule["status"][] = ["active", "active", "active", "inactive", "draft"];

export const rules: Rule[] = ruleNames.map((name, i) => ({
  id: mockId("rul"),
  name,
  type: ruleTypes[i % ruleTypes.length],
  priority: (i + 1) * 50,
  status: ruleStatuses[i % ruleStatuses.length],
  conditionCount: 1 + (i % 5),
  actionCount: 1 + (i % 3),
  lastTriggeredAt: i % 4 === 0 ? null : daysAgo(i % 7),
  createdAt: daysAgo(60 + i * 2),
  owner: ["alice@dataagentx.io", "bob@dataagentx.io", "carol@dataagentx.io"][i % 3],
}));

const policyNames = [
  "Data Quality Standards", "PII Protection Policy", "Retention & Archival",
  "Access Control Policy", "Pipeline SLA Policy", "Cost Management",
  "Compliance Framework", "Security Baseline", "Change Management",
  "Incident Response", "Backup & Recovery", "Audit Trail",
  "Data Classification", "Encryption Standards", "API Rate Limiting",
  "Resource Quotas", "Naming Conventions", "Version Control",
  "Testing Requirements", "Documentation Standards", "Monitoring Policy",
  "Alerting Thresholds",
];
const scopes: Policy["scope"][] = ["global", "workspace", "pipeline", "source"];
const policyStatuses: Policy["status"][] = ["enforced", "enforced", "audit", "disabled"];

export const policies: Policy[] = policyNames.map((name, i) => ({
  id: mockId("pol"),
  name,
  description: `Policy for ${name.toLowerCase()}`,
  scope: scopes[i % scopes.length],
  ruleCount: 2 + (i % 6),
  status: policyStatuses[i % policyStatuses.length],
  createdAt: daysAgo(90 + i * 3),
  owner: ["alice@dataagentx.io", "bob@dataagentx.io"][i % 2],
}));
