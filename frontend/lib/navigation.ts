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
    ],
  },
  {
    label: "Workspaces",
    icon: "folder_special",
    href: "/projects",
    section: "projects",
    resource: "projects.*",
    children: [
      { label: "All Workspaces", href: "/projects", resource: "projects.list" },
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
    ],
  },
  {
    label: "Semantic Models",
    icon: "schema",
    href: "/models/semantic",
    section: "models",
    resource: "models.*",
    children: [
      { label: "Dashboard", href: "/models/semantic", resource: "models.semantic" },
      { label: "Builder", href: "/models/semantic/builder", resource: "models.semantic" },
    ],
  },
  {
    label: "Domain Models",
    icon: "category",
    href: "/models/domain-models",
    section: "models",
    resource: "models.*",
    children: [
      { label: "All Models", href: "/models/domain-models", resource: "models.domain-models" },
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
      { label: "Scheduling", href: "/pipelines/scheduling", resource: "pipelines.scheduling" },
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
      { label: "Prompts", href: "/agents/prompts", resource: "agents.prompts" },
      { label: "RAG", href: "/agents/rag", resource: "agents.rag" },
      { label: "Tools", href: "/agents/tools", resource: "agents.tools" },
      { label: "Monitoring", href: "/agents/monitoring", resource: "agents.monitoring" },
      { label: "AI Models – Registry", href: "/ai-models/registry", resource: "ai-models.registry" },
      { label: "AI Models – Evaluation", href: "/ai-models/evaluation", resource: "ai-models.evaluation" },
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
