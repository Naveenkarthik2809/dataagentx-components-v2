"use client";

export interface NavSubItem {
  label: string;
  href: string;
  resource: string;
}

export interface NavItem {
  label: string;
  icon: string;
  href: string;
  section: string;
  resource: string;
  children?: NavSubItem[];
}

/** Index of the first "System" section (Operations) — used for divider rendering. */
export const SYSTEM_DIVIDER_INDEX = 8;

export const navigationItems: NavItem[] = [
  {
    label: "Overview",
    icon: "dashboard",
    href: "/overview/dashboard",
    section: "overview",
    resource: "overview.*",
    children: [
      { label: "Welcome", href: "/overview/welcome", resource: "overview.welcome" },
      { label: "Dashboard", href: "/overview/dashboard", resource: "overview.dashboard" },
      { label: "Workspace Setup", href: "/overview/workspace-setup", resource: "overview.workspace-setup" },
      { label: "Connect Source", href: "/overview/connect-source", resource: "overview.connect-source" },
    ],
  },
  {
    label: "Data",
    icon: "database",
    href: "/data/sources",
    section: "data",
    resource: "data.*",
    children: [
      { label: "Sources", href: "/data/sources", resource: "data.sources" },
      { label: "Destinations", href: "/data/destinations", resource: "data.destinations" },
      { label: "Marketplace", href: "/data/marketplace", resource: "data.marketplace" },
      { label: "Preview", href: "/data/preview", resource: "data.preview" },
      { label: "Sync", href: "/data/sync", resource: "data.sync" },
      { label: "Export", href: "/data/export", resource: "data.export" },
    ],
  },
  {
    label: "Models",
    icon: "account_tree",
    href: "/models/objects",
    section: "models",
    resource: "models.*",
    children: [
      { label: "Objects", href: "/models/objects", resource: "models.objects" },
      { label: "Relationships", href: "/models/relationships", resource: "models.relationships" },
      { label: "Schema", href: "/models/schema", resource: "models.schema" },
      { label: "Contracts", href: "/models/contracts", resource: "models.contracts" },
      { label: "Semantic", href: "/models/semantic", resource: "models.semantic" },
      { label: "Lineage", href: "/models/lineage", resource: "models.lineage" },
    ],
  },
  {
    label: "Pipelines",
    icon: "hub",
    href: "/pipelines/dashboard",
    section: "pipelines",
    resource: "pipelines.*",
    children: [
      { label: "Dashboard", href: "/pipelines/dashboard", resource: "pipelines.dashboard" },
      { label: "Builder", href: "/pipelines/builder", resource: "pipelines.builder" },
      { label: "Code", href: "/pipelines/code", resource: "pipelines.code" },
      { label: "Serializer", href: "/pipelines/serializer", resource: "pipelines.serializer" },
      { label: "Executor", href: "/pipelines/executor", resource: "pipelines.executor" },
      { label: "Auto-Generate", href: "/pipelines/auto-generate", resource: "pipelines.auto-generate" },
      { label: "Validation", href: "/pipelines/validation", resource: "pipelines.validation" },
      { label: "Scheduling", href: "/pipelines/scheduling", resource: "pipelines.scheduling" },
      { label: "Console", href: "/pipelines/console", resource: "pipelines.console" },
      { label: "Runs", href: "/pipelines/runs", resource: "pipelines.runs" },
    ],
  },
  {
    label: "Agents",
    icon: "smart_toy",
    href: "/agents/library",
    section: "agents",
    resource: "agents.*",
    children: [
      { label: "Library", href: "/agents/library", resource: "agents.library" },
      { label: "Builder", href: "/agents/builder", resource: "agents.builder" },
      { label: "Prompts", href: "/agents/prompts", resource: "agents.prompts" },
      { label: "Prompt Designer", href: "/agents/prompt-designer", resource: "agents.prompt-designer" },
      { label: "RAG", href: "/agents/rag", resource: "agents.rag" },
      { label: "Tools", href: "/agents/tools", resource: "agents.tools" },
      { label: "Monitoring", href: "/agents/monitoring", resource: "agents.monitoring" },
    ],
  },
  {
    label: "AI Models",
    icon: "psychology",
    href: "/ai-models/registry",
    section: "ai-models",
    resource: "ai-models.*",
    children: [
      { label: "Registry", href: "/ai-models/registry", resource: "ai-models.registry" },
      { label: "Evaluation", href: "/ai-models/evaluation", resource: "ai-models.evaluation" },
      { label: "Runtime", href: "/ai-models/runtime", resource: "ai-models.runtime" },
    ],
  },
  {
    label: "Reports",
    icon: "assessment",
    href: "/reports/explorer",
    section: "reports",
    resource: "reports.*",
    children: [
      { label: "Explorer", href: "/reports/explorer", resource: "reports.explorer" },
      { label: "Builder", href: "/reports/builder", resource: "reports.builder" },
      { label: "Dashboards", href: "/reports/dashboards", resource: "reports.dashboards" },
      { label: "Scheduled", href: "/reports/scheduled", resource: "reports.scheduled" },
      { label: "Insights", href: "/reports/insights", resource: "reports.insights" },
    ],
  },
  {
    label: "Rules",
    icon: "rule",
    href: "/rules/library",
    section: "rules",
    resource: "rules.*",
    children: [
      { label: "Library", href: "/rules/library", resource: "rules.library" },
      { label: "Builder", href: "/rules/builder", resource: "rules.builder" },
      { label: "Attachments", href: "/rules/attachments", resource: "rules.attachments" },
      { label: "Monitoring", href: "/rules/monitoring", resource: "rules.monitoring" },
      { label: "Policies", href: "/rules/policies", resource: "rules.policies" },
      { label: "Governance", href: "/rules/governance", resource: "rules.governance" },
      { label: "Simulation", href: "/rules/simulation", resource: "rules.simulation" },
    ],
  },
  // ── System section ──
  {
    label: "Operations",
    icon: "settings_applications",
    href: "/operations/dashboard",
    section: "operations",
    resource: "operations.*",
    children: [
      { label: "Dashboard", href: "/operations/dashboard", resource: "operations.dashboard" },
      { label: "Agent Runs", href: "/operations/agent-runs", resource: "operations.agent-runs" },
      { label: "Alerts", href: "/operations/alerts", resource: "operations.alerts" },
      { label: "Performance", href: "/operations/performance", resource: "operations.performance" },
      { label: "Usage", href: "/operations/usage", resource: "operations.usage" },
    ],
  },
  {
    label: "Admin",
    icon: "admin_panel_settings",
    href: "/admin/users",
    section: "admin",
    resource: "admin.*",
    children: [
      { label: "Users", href: "/admin/users", resource: "admin.users" },
      { label: "Workspaces", href: "/admin/workspaces", resource: "admin.workspaces" },
      { label: "Audit", href: "/admin/audit", resource: "admin.audit" },
      { label: "Security", href: "/admin/security", resource: "admin.security" },
      { label: "Billing", href: "/admin/billing", resource: "admin.billing" },
    ],
  },
];
