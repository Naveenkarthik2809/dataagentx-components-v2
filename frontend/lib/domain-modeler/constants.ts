// ── Event Editor Constants ───────────────────────────────────────────────────

export const classificationOptions = [
  { value: "business", label: "Domain Event" },
  { value: "system", label: "System Event" },
  { value: "integration", label: "Integration Event" },
  { value: "compliance", label: "Compliance Event" },
] as const;

export const operatorOptions = [
  "EQUALS",
  "NOT EQUALS",
  "CONTAINS",
  "GREATER THAN",
  "LESS THAN",
  "ACTION IS",
] as const;

export const valueOptions = [
  "Inpatient",
  "Outpatient",
  "Emergency",
  "created",
  "updated",
  "deleted",
  "active",
  "inactive",
] as const;

export const actionLibrary = [
  { type: "apply_rule", icon: "rule", label: "Apply Rule" },
  { type: "update_query", icon: "database", label: "Update Query" },
  { type: "trigger_event", icon: "notifications_active", label: "Trigger Event" },
  { type: "execute_python", icon: "code", label: "Execute Python" },
  { type: "call_webhook", icon: "webhook", label: "Call Webhook" },
] as const;

export const ruleOperatorOptions = [
  "EQUALS",
  "NOT EQUALS",
  "CONTAINS",
  "GREATER THAN",
  "LESS THAN",
  "IN",
  "NOT IN",
] as const;
