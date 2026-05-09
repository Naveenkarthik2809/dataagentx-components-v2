/**
 * Mock Schema Browser Data — Provides sample schema tree data
 * for the Schema Browser panel in the pipeline workspace.
 */

import type { SchemaTreeNode } from "../types";

export const mockSchemaTree: SchemaTreeNode[] = [
  {
    id: "schema-public",
    name: "PUBLIC",
    type: "schema",
    children: [
      {
        id: "public-tables",
        name: "Tables",
        type: "tables-folder",
        children: [
          { id: "tbl-engineering-metrics", name: "ENGINEERING_METRICS", type: "table" },
          { id: "tbl-issue-type", name: "ISSUE_TYPE", type: "table" },
          { id: "tbl-team", name: "TEAM", type: "table" },
          { id: "tbl-sprint", name: "SPRINT", type: "table" },
          { id: "tbl-users", name: "USERS", type: "table" },
          { id: "tbl-orders", name: "ORDERS", type: "table" },
        ],
      },
      {
        id: "public-views",
        name: "Views",
        type: "views-folder",
        children: [
          { id: "view-active-users", name: "ACTIVE_USERS", type: "view" },
          { id: "view-monthly-summary", name: "MONTHLY_SUMMARY", type: "view" },
        ],
      },
    ],
  },
  {
    id: "schema-information",
    name: "INFORMATION_SCHEMA",
    type: "schema",
    children: [
      {
        id: "info-tables",
        name: "Tables",
        type: "tables-folder",
        children: [
          { id: "tbl-columns", name: "COLUMNS", type: "table" },
          { id: "tbl-schemata", name: "SCHEMATA", type: "table" },
          { id: "tbl-tables", name: "TABLES", type: "table" },
        ],
      },
      {
        id: "info-views",
        name: "Views",
        type: "views-folder",
        children: [
          { id: "view-table-privileges", name: "TABLE_PRIVILEGES", type: "view" },
        ],
      },
    ],
  },
  {
    id: "schema-analytics",
    name: "ANALYTICS",
    type: "schema",
    children: [
      {
        id: "analytics-tables",
        name: "Tables",
        type: "tables-folder",
        children: [
          { id: "tbl-events", name: "EVENTS", type: "table" },
          { id: "tbl-sessions", name: "SESSIONS", type: "table" },
          { id: "tbl-page-views", name: "PAGE_VIEWS", type: "table" },
        ],
      },
      {
        id: "analytics-views",
        name: "Views",
        type: "views-folder",
        children: [
          { id: "view-daily-active", name: "DAILY_ACTIVE_USERS", type: "view" },
          { id: "view-funnel", name: "CONVERSION_FUNNEL", type: "view" },
        ],
      },
    ],
  },
];
