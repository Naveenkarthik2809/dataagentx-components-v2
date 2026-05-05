/**
 * Pipeline Workspace Constants
 */

/** Data types available for schema column definitions */
export const SCHEMA_COLUMN_DATA_TYPES = [
  "VARCHAR",
  "INTEGER",
  "BIGINT",
  "BOOLEAN",
  "TIMESTAMP",
  "DATE",
  "FLOAT",
  "DOUBLE",
  "TEXT",
  "JSON",
  "UUID",
] as const;

export type SchemaColumnDataType = (typeof SCHEMA_COLUMN_DATA_TYPES)[number];

/** Agent chat typing delay range (ms) */
export const AGENT_CHAT_MIN_DELAY = 1000;
export const AGENT_CHAT_MAX_DELAY = 2500;

/** Pipeline sidebar collapsed width */
export const SIDEBAR_COLLAPSED_WIDTH = 56;

/** Start node default config */
export const START_NODE_DEFAULT_CONFIG = {
  nodeMode: "output-only" as const,
};
