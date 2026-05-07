"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { Icon } from "@/components/ui/icon";
import { CodeEditor } from "@/components/ui/code-editor";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { useFileSyncStore } from "@/stores/file-sync-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { generateCode, parseCode } from "@/lib/pipeline-workspace/config-code-engine";
import { initForwardSync } from "@/lib/pipeline-workspace/forward-sync";
import type { TemplateMode, CanvasNode } from "@/lib/pipeline-workspace/types";
import type { VirtualFileNode } from "@/lib/pipeline-workspace/file-sync-types";

// ── Types ───────────────────────────────────────────────────────────────────

type FileCategory = "source" | "transform" | "target" | "config";
type FileLang = "sql" | "python" | "yaml";

interface FileNode {
  name: string;
  type: "file" | "folder";
  category?: FileCategory;
  /** Language variants — yaml-only files omit sql/python keys */
  lang?: {
    sql?: string;
    python?: string;
    yaml?: string;
  };
  children?: FileNode[];
}

// ── Category filter tabs ────────────────────────────────────────────────────

type FilterTab = "all" | FileCategory;

const filterTabs: { value: FilterTab; label: string; icon: string }[] = [
  { value: "source", label: "Source", icon: "database" },
  { value: "transform", label: "Transform", icon: "transform" },
  { value: "target", label: "Target", icon: "cloud_upload" },
  { value: "all", label: "All", icon: "folder_open" },
];

// ── Mock file tree with dual SQL / Python content ───────────────────────────

const mockFileTree: FileNode[] = [
  {
    name: "sources",
    type: "folder",
    category: "source",
    children: [
      {
        name: "src_users",
        type: "file",
        category: "source",
        lang: {
          sql: `-- Source: users
-- Extracts raw user data from production_db.public.users

SELECT
    id,
    email,
    full_name,
    phone,
    created_at,
    status,
    country_code
FROM {{ source('production_db', 'users') }}`,
          python: `# Source: users
# Extracts raw user data from production_db.public.users

import pandas as pd
from sqlalchemy import create_engine

def extract_users(engine):
    query = """
    SELECT
        id, email, full_name, phone,
        created_at, status, country_code
    FROM public.users
    """
    return pd.read_sql(query, engine)`,
        },
      },
      {
        name: "src_orders",
        type: "file",
        category: "source",
        lang: {
          sql: `-- Source: orders
-- Extracts raw order data from production_db.public.orders

SELECT
    order_id,
    user_id,
    amount,
    currency,
    status,
    ordered_at,
    shipping_address
FROM {{ source('production_db', 'orders') }}`,
          python: `# Source: orders
# Extracts raw order data from production_db.public.orders

import pandas as pd

def extract_orders(engine):
    query = """
    SELECT
        order_id, user_id, amount, currency,
        status, ordered_at, shipping_address
    FROM public.orders
    """
    return pd.read_sql(query, engine)`,
        },
      },
      {
        name: "schema",
        type: "file",
        category: "source",
        lang: {
          yaml: `version: 2

sources:
  - name: production_db
    schema: public
    tables:
      - name: users
        description: "Raw user accounts"
        columns:
          - name: id
            tests: [unique, not_null]
          - name: email
            tests: [unique, not_null]
      - name: orders
        description: "Raw order transactions"
        columns:
          - name: order_id
            tests: [unique, not_null]
          - name: user_id
            tests: [not_null]`,
        },
      },
    ],
  },
  {
    name: "transforms",
    type: "folder",
    category: "transform",
    children: [
      {
        name: "trn_deduplicate_users",
        type: "file",
        category: "transform",
        lang: {
          sql: `-- Transform: Deduplicate Users
-- Removes duplicate user rows, keeping the most recent by created_at

WITH ranked AS (
    SELECT *,
        ROW_NUMBER() OVER (
            PARTITION BY email
            ORDER BY created_at DESC
        ) AS _row_num
    FROM {{ ref('src_users') }}
)

SELECT
    id, email, full_name, phone,
    created_at, status, country_code
FROM ranked
WHERE _row_num = 1`,
          python: `# Transform: Deduplicate Users
# Removes duplicate user rows, keeping the most recent by created_at

import pandas as pd

def deduplicate_users(df: pd.DataFrame) -> pd.DataFrame:
    return (
        df.sort_values("created_at", ascending=False)
          .drop_duplicates(subset=["email"], keep="first")
          .reset_index(drop=True)
    )`,
        },
      },
      {
        name: "trn_handle_nulls",
        type: "file",
        category: "transform",
        lang: {
          sql: `-- Transform: Handle Nulls
-- Replaces null shipping_address with 'N/A'

SELECT
    order_id,
    user_id,
    amount,
    currency,
    status,
    ordered_at,
    COALESCE(shipping_address, 'N/A') AS shipping_address
FROM {{ ref('src_orders') }}`,
          python: `# Transform: Handle Nulls
# Replaces null shipping_address with 'N/A'

import pandas as pd

def handle_nulls(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    df["shipping_address"] = df["shipping_address"].fillna("N/A")
    return df`,
        },
      },
      {
        name: "trn_join_users_orders",
        type: "file",
        category: "transform",
        lang: {
          sql: `-- Transform: Join Users & Orders
-- Inner join deduplicated users with null-handled orders

SELECT
    u.id AS customer_id,
    u.full_name AS name,
    u.email,
    u.country_code,
    u.status,
    u.created_at AS registered_at,
    o.order_id,
    o.amount,
    o.currency,
    o.ordered_at,
    o.shipping_address
FROM {{ ref('trn_deduplicate_users') }} u
INNER JOIN {{ ref('trn_handle_nulls') }} o
    ON u.id = o.user_id`,
          python: `# Transform: Join Users & Orders
# Inner join deduplicated users with null-handled orders

import pandas as pd

def join_users_orders(
    users_df: pd.DataFrame,
    orders_df: pd.DataFrame,
) -> pd.DataFrame:
    return pd.merge(
        users_df, orders_df,
        left_on="id", right_on="user_id",
        how="inner",
        suffixes=("_user", "_order"),
    )`,
        },
      },
      {
        name: "trn_mask_pii",
        type: "file",
        category: "transform",
        lang: {
          sql: `-- Transform: Mask PII
-- Hashes email column for PII compliance

SELECT
    customer_id,
    name,
    MD5(email) AS email_hash,
    country_code AS country,
    status,
    registered_at,
    order_id,
    amount,
    currency,
    ordered_at,
    shipping_address
FROM {{ ref('trn_join_users_orders') }}`,
          python: `# Transform: Mask PII
# Hashes email column for PII compliance

import hashlib
import pandas as pd

def mask_pii(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    df["email_hash"] = df["email"].apply(
        lambda x: hashlib.md5(x.encode()).hexdigest()
    )
    df = df.drop(columns=["email"])
    return df`,
        },
      },
      {
        name: "schema",
        type: "file",
        category: "transform",
        lang: {
          yaml: `version: 2

models:
  - name: trn_deduplicate_users
    description: "Deduplicated users by email"
    columns:
      - name: id
        tests: [unique, not_null]

  - name: trn_handle_nulls
    description: "Orders with nulls replaced"
    columns:
      - name: order_id
        tests: [unique, not_null]

  - name: trn_join_users_orders
    description: "Joined users and orders"

  - name: trn_mask_pii
    description: "PII-masked joined data"
    columns:
      - name: email_hash
        tests: [not_null]`,
        },
      },
    ],
  },
  {
    name: "targets",
    type: "folder",
    category: "target",
    children: [
      {
        name: "dim_customers",
        type: "file",
        category: "target",
        lang: {
          sql: `-- Target: dim_customers
-- Materialized table in marts schema
-- Customer dimension with masked PII

{{ config(
    materialized='table',
    schema='marts',
    tags=['production', 'pii-compliant']
) }}

SELECT
    customer_id,
    name,
    email_hash,
    country,
    status,
    registered_at,
    COUNT(order_id)  AS total_orders,
    SUM(amount)      AS total_spent
FROM {{ ref('trn_mask_pii') }}
GROUP BY
    customer_id, name, email_hash,
    country, status, registered_at`,
          python: `# Target: dim_customers
# Materialized table in marts schema
# Customer dimension with masked PII

import pandas as pd

def build_dim_customers(df: pd.DataFrame) -> pd.DataFrame:
    agg = (
        df.groupby([
            "customer_id", "name", "email_hash",
            "country", "status", "registered_at",
        ])
        .agg(
            total_orders=("order_id", "count"),
            total_spent=("amount", "sum"),
        )
        .reset_index()
    )
    return agg`,
        },
      },
      {
        name: "schema",
        type: "file",
        category: "target",
        lang: {
          yaml: `version: 2

models:
  - name: dim_customers
    description: "Customer dimension table with masked PII"
    config:
      materialized: table
      schema: marts
      tags: [production, pii-compliant]
    columns:
      - name: customer_id
        tests: [unique, not_null]
      - name: email_hash
        tests: [not_null]
      - name: total_orders
        tests: [not_null]`,
        },
      },
    ],
  },
  {
    name: "dbt_project.yml",
    type: "file",
    category: "config",
    lang: {
      yaml: `name: 'customer_etl_pipeline'
version: '1.0.0'
config-version: 2

model-paths: ['models']
test-paths: ['tests']

models:
  customer_etl_pipeline:
    sources:
      +materialized: view
      +schema: raw
    transforms:
      +materialized: view
      +schema: staging
    targets:
      +materialized: table
      +schema: marts`,
    },
  },
];

// ── Helpers ─────────────────────────────────────────────────────────────────

/** Resolve the display language for a file given the current template mode */
function resolveLanguage(node: FileNode, mode: TemplateMode): FileLang {
  if (!node.lang) return "yaml";
  // yaml-only files (no sql/python keys)
  if (node.lang.yaml && !node.lang.sql && !node.lang.python) return "yaml";
  if (mode === "python" && node.lang.python) return "python";
  return node.lang.sql ? "sql" : node.lang.python ? "python" : "yaml";
}

function resolveContent(node: FileNode, mode: TemplateMode): string {
  if (!node.lang) return "";
  const lang = resolveLanguage(node, mode);
  return node.lang[lang] ?? "";
}

function resolveFileName(node: FileNode, mode: TemplateMode): string {
  const lang = resolveLanguage(node, mode);
  if (lang === "yaml") return `${node.name}.yml`;
  return `${node.name}.${lang === "python" ? "py" : "sql"}`;
}

/** Recursively filter tree by category */
function filterTree(nodes: FileNode[], filter: FilterTab): FileNode[] {
  if (filter === "all") return nodes;
  return nodes.reduce<FileNode[]>((acc, node) => {
    if (node.type === "folder") {
      const filtered = filterTree(node.children ?? [], filter);
      if (filtered.length > 0 || node.category === filter) {
        acc.push({ ...node, children: filtered });
      }
    } else if (node.category === filter) {
      acc.push(node);
    }
    return acc;
  }, []);
}

// ── Auto-generated file tree from canvas nodes ──────────────────────────────

function buildAutoGeneratedTree(canvasNodes: CanvasNode[], templateMode: TemplateMode): FileNode[] {
  const sourceFiles: FileNode[] = [];
  const transformFiles: FileNode[] = [];
  const targetFiles: FileNode[] = [];

  for (const node of canvasNodes) {
    // Only generate files for code-producing node types
    if (!["source-table", "source", "transform", "model", "exposure"].includes(node.type)) continue;

    const sqlResult = generateCode(node, "sql");
    const pyResult = generateCode(node, "python");

    const category: FileCategory =
      node.type === "source-table" || node.type === "source" ? "source" :
      node.type === "transform" ? "transform" :
      "target";

    const baseName = node.label.toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "");
    const prefix =
      node.type === "source-table" || node.type === "source" ? "src_" :
      node.type === "transform" ? "stg_" :
      node.type === "model" ? "mart_" :
      node.type === "exposure" ? "exp_" : "";

    const fileNode: FileNode = {
      name: `${prefix}${baseName}`,
      type: "file",
      category,
      lang: {
        sql: sqlResult.code,
        python: pyResult.code,
      },
    };

    // Store nodeId in a data attribute for reverse lookup
    (fileNode as FileNode & { _nodeId?: string })._nodeId = node.id;

    if (category === "source") sourceFiles.push(fileNode);
    else if (category === "transform") transformFiles.push(fileNode);
    else targetFiles.push(fileNode);
  }

  const tree: FileNode[] = [];
  if (sourceFiles.length > 0) {
    tree.push({ name: "sources", type: "folder", category: "source", children: sourceFiles });
  }
  if (transformFiles.length > 0) {
    tree.push({ name: "transforms", type: "folder", category: "transform", children: transformFiles });
  }
  if (targetFiles.length > 0) {
    tree.push({ name: "targets", type: "folder", category: "target", children: targetFiles });
  }
  return tree;
}

// ── Helpers ─────────────────────────────────────────────────────────────────

/** Recursively find a file node whose name matches (case-insensitive partial match) */
function findFileNode(
  nodes: FileNode[],
  target: string,
  parents: string[] = [],
): { node: FileNode; parents: string[] } | null {
  for (const node of nodes) {
    if (node.type === "file" && node.name.toLowerCase().includes(target)) {
      return { node, parents };
    }
    if (node.type === "folder" && node.children) {
      const found = findFileNode(node.children, target, [...parents, node.name]);
      if (found) return found;
    }
  }
  return null;
}

// ── Mock run output per file ────────────────────────────────────────────────

interface ConsoleLog {
  ts: string;
  level: "INFO" | "WARN" | "ERROR" | "SUCCESS";
  msg: string;
}

const mockRunOutputs: Record<string, ConsoleLog[]> = {
  src_users: [
    { ts: "10:23:41.001", level: "INFO", msg: "Compiling src_users.sql..." },
    { ts: "10:23:41.120", level: "INFO", msg: "Connecting to production_db.public.users" },
    { ts: "10:23:41.340", level: "INFO", msg: "Schema validated — 7 columns detected" },
    { ts: "10:23:41.800", level: "INFO", msg: "Extracted 1,500 rows in 0.46s" },
    { ts: "10:23:41.810", level: "SUCCESS", msg: "src_users.sql completed successfully" },
  ],
  src_orders: [
    { ts: "10:23:42.001", level: "INFO", msg: "Compiling src_orders.sql..." },
    { ts: "10:23:42.110", level: "INFO", msg: "Connecting to production_db.public.orders" },
    { ts: "10:23:42.350", level: "INFO", msg: "Schema validated — 7 columns detected" },
    { ts: "10:23:42.900", level: "INFO", msg: "Extracted 23,210 rows in 0.55s" },
    { ts: "10:23:42.910", level: "SUCCESS", msg: "src_orders.sql completed successfully" },
  ],
  trn_deduplicate_users: [
    { ts: "10:23:43.001", level: "INFO", msg: "Running trn_deduplicate_users.sql..." },
    { ts: "10:23:43.200", level: "INFO", msg: "Partitioning by email, ordering by created_at DESC" },
    { ts: "10:23:43.600", level: "WARN", msg: "12 duplicate records found and removed" },
    { ts: "10:23:43.610", level: "INFO", msg: "Output: 1,488 rows" },
    { ts: "10:23:43.620", level: "SUCCESS", msg: "trn_deduplicate_users.sql completed in 0.62s" },
  ],
  trn_handle_nulls: [
    { ts: "10:23:44.001", level: "INFO", msg: "Running trn_handle_nulls.sql..." },
    { ts: "10:23:44.150", level: "INFO", msg: "Replacing NULL shipping_address with 'N/A'" },
    { ts: "10:23:44.400", level: "WARN", msg: "847 null values replaced" },
    { ts: "10:23:44.410", level: "INFO", msg: "Output: 23,210 rows" },
    { ts: "10:23:44.420", level: "SUCCESS", msg: "trn_handle_nulls.sql completed in 0.42s" },
  ],
  trn_join_users_orders: [
    { ts: "10:23:45.001", level: "INFO", msg: "Running trn_join_users_orders.sql..." },
    { ts: "10:23:45.200", level: "INFO", msg: "INNER JOIN on users.id = orders.user_id" },
    { ts: "10:23:45.700", level: "INFO", msg: "Join produced 23,210 matched rows" },
    { ts: "10:23:45.710", level: "SUCCESS", msg: "trn_join_users_orders.sql completed in 0.71s" },
  ],
  trn_mask_pii: [
    { ts: "10:23:46.001", level: "INFO", msg: "Running trn_mask_pii.sql..." },
    { ts: "10:23:46.150", level: "INFO", msg: "Hashing email column with MD5" },
    { ts: "10:23:46.500", level: "INFO", msg: "Output: 23,210 rows, email_hash generated" },
    { ts: "10:23:46.510", level: "SUCCESS", msg: "trn_mask_pii.sql completed in 0.51s" },
  ],
  dim_customers: [
    { ts: "10:23:47.001", level: "INFO", msg: "Building dim_customers (materialized: table)..." },
    { ts: "10:23:47.200", level: "INFO", msg: "Aggregating by customer_id — COUNT(order_id), SUM(amount)" },
    { ts: "10:23:47.800", level: "INFO", msg: "Output: 1,488 customer rows" },
    { ts: "10:23:47.900", level: "INFO", msg: "Writing to marts.dim_customers..." },
    { ts: "10:23:48.200", level: "SUCCESS", msg: "dim_customers.sql completed in 1.2s" },
  ],
};

const defaultRunOutput: ConsoleLog[] = [
  { ts: "10:23:41.001", level: "INFO", msg: "Compiling file..." },
  { ts: "10:23:41.500", level: "INFO", msg: "Validating schema..." },
  { ts: "10:23:42.000", level: "SUCCESS", msg: "File compiled successfully" },
];

const levelColors: Record<string, string> = {
  INFO: "text-on-surface-variant",
  WARN: "text-[#E8A317]",
  ERROR: "text-error",
  SUCCESS: "text-tertiary",
};

// ── Git status indicator helper ──────────────────────────────────────────────

function GitStatusBadge({ status }: { status: VirtualFileNode["fileStatus"] }) {
  switch (status) {
    case "added":
      return <span className="inline-block w-2 h-2 rounded-full bg-tertiary shrink-0" title="Added" />;
    case "modified":
      return <span className="inline-block w-2 h-2 rounded-full bg-[#E8A317] shrink-0" title="Modified" />;
    case "deleted":
      return <span className="inline-block w-2 h-2 rounded-full bg-error shrink-0" title="Deleted" />;
    case "untracked":
      return <span className="inline-block w-2 h-2 rounded-full bg-on-surface-variant/50 shrink-0" title="Untracked" />;
    case "committed":
    default:
      return null;
  }
}

// ── Virtual file tree node renderer ─────────────────────────────────────────

function VirtualFileTreeNode({
  node,
  depth,
  expandedFolders,
  toggleFolder,
  selectedVirtualFilePath,
  onSelectVirtualFile,
  onDeleteVirtualFile,
  buildNodePath,
}: {
  node: VirtualFileNode;
  depth: number;
  expandedFolders: Set<string>;
  toggleFolder: (path: string) => void;
  selectedVirtualFilePath: string | null;
  onSelectVirtualFile: (node: VirtualFileNode, path: string) => void;
  onDeleteVirtualFile: (path: string) => void;
  buildNodePath: (node: VirtualFileNode, parentPath: string) => string;
}) {
  const path = `vfs:${node.id}`;
  const isExpanded = expandedFolders.has(path);

  // Build the full file path for this node (used for sync operations)
  const fullPath = buildNodePath(node, "");

  if (node.type === "folder") {
    return (
      <div>
        <button
          type="button"
          onClick={() => toggleFolder(path)}
          className="flex items-center gap-1.5 w-full px-2 py-1 hover:bg-surface-container-high transition-colors"
          style={{ paddingLeft: `${depth * 12 + 8}px` }}
        >
          <Icon name={isExpanded ? "expand_more" : "chevron_right"} size={14} className="text-on-surface-variant" />
          <Icon name={isExpanded ? "folder_open" : "folder"} size={14} className="text-secondary" />
          <span className="text-sm text-on-surface truncate flex-1 text-left">{node.name}</span>
          <GitStatusBadge status={node.fileStatus} />
        </button>
        {isExpanded && node.children?.map((child) => (
          <VirtualFileTreeNode
            key={child.id}
            node={child}
            depth={depth + 1}
            expandedFolders={expandedFolders}
            toggleFolder={toggleFolder}
            selectedVirtualFilePath={selectedVirtualFilePath}
            onSelectVirtualFile={onSelectVirtualFile}
            onDeleteVirtualFile={onDeleteVirtualFile}
            buildNodePath={buildNodePath}
          />
        ))}
      </div>
    );
  }

  // File node
  const extIcon = node.extension === ".py" ? "terminal" :
    node.extension === ".sql" ? "code" :
    node.extension === ".json" ? "data_object" :
    node.extension === ".md" ? "description" : "description";

  const isSelected = selectedVirtualFilePath === fullPath;

  return (
    <div
      className={`group flex items-center gap-1.5 w-full px-2 py-1 transition-colors cursor-pointer ${
        isSelected ? "bg-primary-container/30 text-primary" : "text-on-surface hover:bg-surface-container-high"
      }`}
      style={{ paddingLeft: `${depth * 12 + 8}px` }}
      onClick={() => onSelectVirtualFile(node, fullPath)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onSelectVirtualFile(node, fullPath); }}
    >
      <Icon name={extIcon} size={14} className={isSelected ? "text-primary" : "text-on-surface-variant"} />
      <span className="text-sm truncate flex-1 text-left">{node.name}</span>
      <GitStatusBadge status={node.fileStatus} />
      {/* Delete button — visible on hover */}
      {node.nodeId && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onDeleteVirtualFile(fullPath); }}
          className="opacity-0 group-hover:opacity-100 p-0.5 text-on-surface-variant hover:text-error transition-all"
          title="Delete file"
          aria-label={`Delete ${node.name}`}
        >
          <Icon name="delete" size={14} />
        </button>
      )}
    </div>
  );
}

// ── Component ───────────────────────────────────────────────────────────────

export function FileTreeView() {
  const { templateMode, setTemplateMode, pendingFileNavigation, nodes: canvasNodes, updateNodeConfig, pipelineName } = useWorkspaceStore();
  const fileTree = useFileSyncStore((s) => s.fileTree);
  const initializeProject = useFileSyncStore((s) => s.initializeProject);
  const [selectedFile, setSelectedFile] = useState<FileNode | null>(null);
  const [selectedVirtualFile, setSelectedVirtualFile] = useState<{ node: VirtualFileNode; path: string } | null>(null);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(
    new Set([]),
  );
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [consoleLogs, setConsoleLogs] = useState<ConsoleLog[]>([]);
  const [isRunning, setIsRunning] = useState(false);

  // Initialize the file sync store project when the component mounts
  useEffect(() => {
    if (fileTree.name === "") {
      initializeProject(pipelineName || "My Pipeline Project");
      // Create folders for existing tabs and add node files for existing canvas nodes
      const { tabs } = usePipelineBuilderStore.getState();
      const fsState = useFileSyncStore.getState();
      const wsState = useWorkspaceStore.getState();
      for (const tab of tabs) {
        fsState.addPipelineFolder(tab.id, tab.label);
      }
      // Add node files for current canvas nodes into the active tab's folder
      const activeTab = tabs.find((t) => t.isActive);
      if (activeTab) {
        for (const node of wsState.nodes) {
          useFileSyncStore.getState().addNodeFile(activeTab.id, node.id, node.label, wsState.templateMode || "sql");
        }
      }
      useFileSyncStore.getState().updateReadme(tabs.map((t) => t.label));
    }
  }, [fileTree.name, initializeProject, pipelineName]);

  // Initialize forward sync (canvas → file tree) subscription
  useEffect(() => {
    const unsubscribe = initForwardSync();
    return unsubscribe;
  }, []);
  const [consoleTab, setConsoleTab] = useState<"output" | "problems">("output");
  const [consoleHeight, setConsoleHeight] = useState(200);
  const [editedContent, setEditedContent] = useState<Record<string, string>>({});
  const isDraggingConsole = useRef(false);

  /** Get the current content for a file — edited version if available, otherwise original */
  const getFileContent = useCallback(
    (file: FileNode | null) => {
      if (!file) return "";
      const key = `${file.name}:${templateMode}`;
      if (editedContent[key] !== undefined) return editedContent[key];
      return resolveContent(file, templateMode);
    },
    [editedContent, templateMode],
  );

  /** Find the canvas node corresponding to a file node */
  const findCanvasNodeForFile = useCallback(
    (file: FileNode): CanvasNode | undefined => {
      // Check if file has a stored nodeId
      const nodeId = (file as FileNode & { _nodeId?: string })._nodeId;
      if (nodeId) {
        return canvasNodes.find((n) => n.id === nodeId);
      }
      // Fallback: match by file name pattern
      const fileName = file.name.toLowerCase();
      return canvasNodes.find((n) => {
        const baseName = n.label.toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "");
        const prefix =
          n.type === "source-table" || n.type === "source" ? "src_" :
          n.type === "transform" ? "stg_" :
          n.type === "model" ? "mart_" :
          n.type === "exposure" ? "exp_" : "";
        return `${prefix}${baseName}` === fileName;
      });
    },
    [canvasNodes],
  );

  const handleCodeChange = useCallback(
    (value: string) => {
      if (!selectedFile) return;
      const key = `${selectedFile.name}:${templateMode}`;
      setEditedContent((prev) => ({ ...prev, [key]: value }));

      // Task 16.2: Parse edited code and update corresponding node config
      const lang = resolveLanguage(selectedFile, templateMode);
      if (lang === "yaml") return; // Don't parse YAML files

      const matchedNode = findCanvasNodeForFile(selectedFile);
      if (matchedNode) {
        const parseResult = parseCode(value, templateMode);
        if (parseResult.parseErrors.length === 0 && Object.keys(parseResult.config).length > 0) {
          updateNodeConfig(matchedNode.id, parseResult.config);
        }
      }
    },
    [selectedFile, templateMode, findCanvasNodeForFile, updateNodeConfig],
  );

  // ── Virtual file tree helpers (Task 12.2) ──────────────────────────────────

  /** Build the full path for a virtual file node by traversing the tree */
  const buildVirtualNodePath = useCallback(
    (targetNode: VirtualFileNode, _parentPath: string): string => {
      // Traverse the file tree to find the path to this node
      function findPath(node: VirtualFileNode, currentPath: string): string | null {
        const nodePath = currentPath ? `${currentPath}/${node.name}` : node.name;
        if (node.id === targetNode.id) return nodePath;
        if (node.children) {
          for (const child of node.children) {
            const found = findPath(child, nodePath);
            if (found) return found;
          }
        }
        return null;
      }
      return findPath(fileTree, "") || targetNode.name;
    },
    [fileTree],
  );

  /** Handle selecting a virtual file for viewing/editing */
  const handleSelectVirtualFile = useCallback(
    (node: VirtualFileNode, path: string) => {
      setSelectedVirtualFile({ node, path });
      // Deselect any auto-generated file selection
      setSelectedFile(null);
    },
    [],
  );

  /** Handle code changes for a virtual file — calls onFileEdit for reverse sync */
  const handleVirtualFileCodeChange = useCallback(
    (value: string) => {
      if (!selectedVirtualFile) return;
      // Call the reverse sync action
      useFileSyncStore.getState().onFileEdit(selectedVirtualFile.path, value);
      // Update local state to reflect the change
      setSelectedVirtualFile((prev) => prev ? { ...prev, node: { ...prev.node, content: value } } : null);
    },
    [selectedVirtualFile],
  );

  /** Handle deleting a virtual file — calls onFileDelete for reverse sync */
  const handleDeleteVirtualFile = useCallback(
    (filePath: string) => {
      useFileSyncStore.getState().onFileDelete(filePath);
      // If the deleted file was selected, clear selection
      if (selectedVirtualFile?.path === filePath) {
        setSelectedVirtualFile(null);
      }
    },
    [selectedVirtualFile],
  );

  const handleConsoleResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    isDraggingConsole.current = true;
    const startY = e.clientY;
    const startHeight = consoleHeight;

    const onMouseMove = (ev: MouseEvent) => {
      if (!isDraggingConsole.current) return;
      const delta = startY - ev.clientY;
      const newHeight = Math.max(100, Math.min(startHeight + delta, 500));
      setConsoleHeight(newHeight);
    };

    const onMouseUp = () => {
      isDraggingConsole.current = false;
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };

    document.body.style.cursor = "row-resize";
    document.body.style.userSelect = "none";
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
  }, [consoleHeight]);

  const handleRunFile = useCallback(() => {
    if (!selectedFile || isRunning) return;
    setIsRunning(true);
    setConsoleOpen(true);
    setConsoleTab("output");
    setConsoleLogs([]);

    const logs = mockRunOutputs[selectedFile.name] ?? defaultRunOutput;
    // Simulate logs appearing one by one
    logs.forEach((log, i) => {
      setTimeout(() => {
        setConsoleLogs((prev) => [...prev, log]);
        if (i === logs.length - 1) setIsRunning(false);
      }, (i + 1) * 350);
    });
  }, [selectedFile, isRunning]);

  // Auto-select file when navigating from inspector "Take to File"
  useEffect(() => {
    if (!pendingFileNavigation) return;
    // Clear the pending navigation
    useWorkspaceStore.setState({ pendingFileNavigation: null });
  }, [pendingFileNavigation]);

  // Keep selected virtual file content in sync with file tree updates
  useEffect(() => {
    if (!selectedVirtualFile) return;
    // Find the node in the updated file tree by path
    const segments = selectedVirtualFile.path.split("/");
    let current: VirtualFileNode | undefined = fileTree;
    for (let i = 1; i < segments.length; i++) {
      if (!current || !current.children) { current = undefined; break; }
      current = current.children.find((child) => child.name === segments[i]);
    }
    if (current && current.type === "file") {
      setSelectedVirtualFile((prev) => prev ? { ...prev, node: current! } : null);
    } else {
      // File was deleted from the tree
      setSelectedVirtualFile(null);
    }
  }, [fileTree]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleFolder = (path: string) => {
    setExpandedFolders((prev: Set<string>) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const selectedLang = selectedFile ? resolveLanguage(selectedFile, templateMode) : null;
  const selectedFileName = selectedFile ? resolveFileName(selectedFile, templateMode) : "";
  const isYamlOnly = selectedFile?.lang ? (!selectedFile.lang.sql && !selectedFile.lang.python) : true;

  return (
    <div className="flex-1 flex overflow-hidden">
      {/* File tree sidebar */}
      <div className="w-60 border-r border-outline-variant bg-surface-container-low overflow-y-auto shrink-0 flex flex-col">
        {/* Header */}
        <div className="px-3 py-2 border-b border-outline-variant flex items-center justify-between">
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
            Project Files
          </span>
        </div>

        {/* Project Files — virtual file tree from useFileSyncStore */}
        <div className="flex-1 overflow-y-auto py-1">
          {fileTree.name !== "" ? (
            <VirtualFileTreeNode
              node={fileTree}
              depth={0}
              expandedFolders={expandedFolders}
              toggleFolder={toggleFolder}
              selectedVirtualFilePath={selectedVirtualFile?.path ?? null}
              onSelectVirtualFile={handleSelectVirtualFile}
              onDeleteVirtualFile={handleDeleteVirtualFile}
              buildNodePath={buildVirtualNodePath}
            />
          ) : (
            <p className="px-3 py-4 text-xs text-on-surface-variant text-center">No project initialized</p>
          )}
        </div>
      </div>

      {/* File content pane */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {selectedVirtualFile ? (
          <>
            {/* Virtual file header */}
            <div className="flex items-center gap-2 px-4 py-2 border-b border-outline-variant bg-surface-container-lowest">
              <Icon
                name={selectedVirtualFile.node.extension === ".py" ? "terminal" : selectedVirtualFile.node.extension === ".sql" ? "code" : selectedVirtualFile.node.extension === ".json" ? "data_object" : "description"}
                size={14}
                className="text-on-surface-variant"
              />
              <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface">
                {selectedVirtualFile.node.name}
              </span>
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant ml-auto">
                {selectedVirtualFile.node.extension === ".py" ? "Python" : selectedVirtualFile.node.extension === ".sql" ? "SQL" : selectedVirtualFile.node.extension === ".json" ? "JSON" : "Markdown"}
              </span>
            </div>

            {/* Code editor for virtual file */}
            <div className="flex-1">
              <CodeEditor
                value={selectedVirtualFile.node.content ?? ""}
                onChange={handleVirtualFileCodeChange}
                language={selectedVirtualFile.node.extension === ".py" ? "python" : selectedVirtualFile.node.extension === ".sql" ? "sql" : selectedVirtualFile.node.extension === ".json" ? "json" : "markdown"}
                height="100%"
                className="border-0"
              />
            </div>
          </>
        ) : selectedFile ? (
          <>
            {/* File header with language toggle + Run button */}
            <div className="flex items-center gap-2 px-4 py-2 border-b border-outline-variant bg-surface-container-lowest">
              <Icon
                name={selectedLang === "sql" ? "code" : selectedLang === "python" ? "terminal" : "description"}
                size={14}
                className="text-on-surface-variant"
              />
              <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface">
                {selectedFileName}
              </span>

              {/* Language toggle — only for files that have both sql & python */}
              {!isYamlOnly && (
                <div className="flex border border-outline-variant ml-auto">
                  {(["sql", "python"] as TemplateMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setTemplateMode(mode)}
                      className={`px-2.5 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
                        templateMode === mode
                          ? "bg-primary text-on-primary"
                          : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high"
                      }`}
                    >
                      {mode === "sql" ? "SQL" : "Python"}
                    </button>
                  ))}
                </div>
              )}

              {isYamlOnly && (
                <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant ml-auto">
                  YAML
                </span>
              )}

              {/* Run button */}
              {!isYamlOnly && (
                <button
                  type="button"
                  onClick={handleRunFile}
                  disabled={isRunning}
                  className="flex items-center gap-1.5 bg-primary text-on-primary px-3 py-1 ml-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
                >
                  <Icon name={isRunning ? "sync" : "play_arrow"} size={14} className={isRunning ? "animate-spin" : ""} />
                  {isRunning ? "Running..." : "Run"}
                </button>
              )}
            </div>

            {/* Code editor (editable) */}
            <div className={consoleOpen ? "min-h-0" : "flex-1"} style={consoleOpen ? { flex: "1 1 0%", minHeight: 0 } : undefined}>
              <CodeEditor
                value={getFileContent(selectedFile)}
                onChange={handleCodeChange}
                language={selectedLang === "yaml" ? "yaml" : selectedLang === "python" ? "python" : "sql"}
                height="100%"
                className="border-0"
              />
            </div>

            {/* Console panel (draggable) */}
            {consoleOpen && (
              <div className="shrink-0 border-t border-outline-variant bg-surface-container-lowest flex flex-col" style={{ height: consoleHeight }}>
                {/* Drag handle */}
                <div
                  onMouseDown={handleConsoleResizeStart}
                  className="h-1.5 cursor-row-resize bg-surface-container-high hover:bg-primary/30 transition-colors shrink-0"
                  role="separator"
                  aria-orientation="horizontal"
                  aria-label="Resize console panel"
                />
                <div className="flex items-center justify-between border-b border-outline-variant px-4">
                  <div className="flex">
                    {(["output", "problems"] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setConsoleTab(tab)}
                        className={`px-4 py-1.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
                          consoleTab === tab
                            ? "text-primary border-b-2 border-primary"
                            : "text-on-surface-variant hover:text-on-surface"
                        }`}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setConsoleOpen(false)}
                    className="p-1 text-on-surface-variant hover:text-on-surface transition-colors"
                    aria-label="Close console"
                  >
                    <Icon name="close" size={14} />
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto p-3 font-mono text-[length:var(--text-body-sm)]">
                  {consoleTab === "output" ? (
                    consoleLogs.length > 0 ? (
                      consoleLogs.map((log, i) => (
                        <div key={i} className="flex gap-3 py-0.5">
                          <span className="text-on-surface-variant shrink-0">{log.ts}</span>
                          <span className={`shrink-0 w-16 ${levelColors[log.level]}`}>[{log.level}]</span>
                          <span className="text-on-surface">{log.msg}</span>
                        </div>
                      ))
                    ) : (
                      <div className="flex items-center gap-2 text-on-surface-variant py-4 justify-center">
                        <Icon name="sync" size={16} className="animate-spin text-primary" />
                        <span className="font-label text-[length:var(--text-label-sm)]">Running...</span>
                      </div>
                    )
                  ) : (
                    <div className="flex items-center gap-2 text-on-surface-variant py-4 justify-center">
                      <Icon name="check_circle" size={18} className="text-tertiary" />
                      <span className="font-label text-[length:var(--text-label-md)]">No problems detected</span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center">
              <Icon name="description" size={48} className="text-on-surface-variant/30 mx-auto mb-2" />
              <p className="text-sm text-on-surface-variant">Select a file to view its contents</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Tree node renderer ──────────────────────────────────────────────────────

function FileTreeNode({
  node, path, depth, expandedFolders, toggleFolder,
  selectedFile, onSelectFile, templateMode,
}: {
  node: FileNode;
  path: string;
  depth: number;
  expandedFolders: Set<string>;
  toggleFolder: (path: string) => void;
  selectedFile: FileNode | null;
  onSelectFile: (file: FileNode) => void;
  templateMode: TemplateMode;
}) {
  const isExpanded = expandedFolders.has(path);
  const isSelected = selectedFile === node;

  if (node.type === "folder") {
    return (
      <div>
        <button
          type="button"
          onClick={() => toggleFolder(path)}
          className="flex items-center gap-1.5 w-full px-2 py-1 hover:bg-surface-container-high transition-colors"
          style={{ paddingLeft: `${depth * 12 + 8}px` }}
        >
          <Icon name={isExpanded ? "expand_more" : "chevron_right"} size={14} className="text-on-surface-variant" />
          <Icon name={isExpanded ? "folder_open" : "folder"} size={14} className="text-secondary" />
          <span className="text-sm text-on-surface truncate">{node.name}</span>
        </button>
        {isExpanded && node.children?.map((child) => (
          <FileTreeNode
            key={child.name}
            node={child}
            path={`${path}/${child.name}`}
            depth={depth + 1}
            expandedFolders={expandedFolders}
            toggleFolder={toggleFolder}
            selectedFile={selectedFile}
            onSelectFile={onSelectFile}
            templateMode={templateMode}
          />
        ))}
      </div>
    );
  }

  const lang = resolveLanguage(node, templateMode);
  const displayName = resolveFileName(node, templateMode);
  const langIcon = lang === "sql" ? "code" : lang === "python" ? "terminal" : "description";

  return (
    <button
      type="button"
      onClick={() => onSelectFile(node)}
      className={`flex items-center gap-1.5 w-full px-2 py-1 transition-colors ${
        isSelected ? "bg-primary-container/30 text-primary" : "hover:bg-surface-container-high text-on-surface"
      }`}
      style={{ paddingLeft: `${depth * 12 + 8}px` }}
    >
      <Icon name={langIcon} size={14} className={isSelected ? "text-primary" : "text-on-surface-variant"} />
      <span className="text-sm truncate">{displayName}</span>
    </button>
  );
}
