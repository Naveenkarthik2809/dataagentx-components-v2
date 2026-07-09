"use client";

import { useState, useEffect } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { TransformationBuilder } from "./transformation-builder";
import { mockGeneratedSQL } from "@/lib/pipeline-workspace/mock-data";
import { getSemanticModelDetail } from "@/lib/pipeline-workspace/mock/mock-semantic-models";
import { getDomainModelById } from "@/lib/pipeline-workspace/mock/mock-domain-models";
import { getSampleRows } from "@/lib/pipeline-workspace/mock/mock-selection-data";
import type { TransformSubtype, TemplateMode, NodeMode, VirtualObjectField, VirtualObjectJoin, RuntimeEnvironment } from "@/lib/pipeline-workspace/types";
import { RUNTIME_CONFIGS } from "@/lib/pipeline-workspace/types";
import { generateCode } from "@/lib/pipeline-workspace/config-code-engine";
import { generateCodeFromApi } from "@/lib/api/code-generation";
import type { LanguageMap } from "@/lib/pipeline-workspace/file-sync-types";

type InspectorTab = "properties" | "columns" | "transform" | "code" | "ai";

// ── Node code by label (keyed by lowercase label) ───────────────────────────

const nodeCodeMap: Record<string, { sql: string; python: string }> = {
  users: {
    sql: `-- Source: users\nSELECT\n    id, email, full_name, phone,\n    created_at, status, country_code\nFROM {{ source('production_db', 'users') }}`,
    python: `# Source: users\nimport pandas as pd\n\ndef extract_users(engine):\n    query = """\n    SELECT id, email, full_name, phone,\n           created_at, status, country_code\n    FROM public.users\n    """\n    return pd.read_sql(query, engine)`,
  },
  orders: {
    sql: `-- Source: orders\nSELECT\n    order_id, user_id, amount, currency,\n    status, ordered_at, shipping_address\nFROM {{ source('production_db', 'orders') }}`,
    python: `# Source: orders\nimport pandas as pd\n\ndef extract_orders(engine):\n    query = """\n    SELECT order_id, user_id, amount, currency,\n           status, ordered_at, shipping_address\n    FROM public.orders\n    """\n    return pd.read_sql(query, engine)`,
  },
  "deduplicate users": {
    sql: `-- Transform: Deduplicate Users\nWITH ranked AS (\n    SELECT *,\n        ROW_NUMBER() OVER (\n            PARTITION BY email\n            ORDER BY created_at DESC\n        ) AS _row_num\n    FROM {{ ref('src_users') }}\n)\nSELECT\n    id, email, full_name, phone,\n    created_at, status, country_code\nFROM ranked\nWHERE _row_num = 1`,
    python: `# Transform: Deduplicate Users\nimport pandas as pd\n\ndef deduplicate_users(df: pd.DataFrame) -> pd.DataFrame:\n    return (\n        df.sort_values("created_at", ascending=False)\n          .drop_duplicates(subset=["email"], keep="first")\n          .reset_index(drop=True)\n    )`,
  },
  "handle nulls": {
    sql: `-- Transform: Handle Nulls\nSELECT\n    order_id, user_id, amount, currency,\n    status, ordered_at,\n    COALESCE(shipping_address, 'N/A') AS shipping_address\nFROM {{ ref('src_orders') }}`,
    python: `# Transform: Handle Nulls\nimport pandas as pd\n\ndef handle_nulls(df: pd.DataFrame) -> pd.DataFrame:\n    df = df.copy()\n    df["shipping_address"] = df["shipping_address"].fillna("N/A")\n    return df`,
  },
  "join users & orders": {
    sql: `-- Transform: Join Users & Orders\nSELECT\n    u.id AS customer_id,\n    u.full_name AS name,\n    u.email, u.country_code,\n    u.status,\n    u.created_at AS registered_at,\n    o.order_id, o.amount,\n    o.currency, o.ordered_at\nFROM {{ ref('trn_deduplicate_users') }} u\nINNER JOIN {{ ref('trn_handle_nulls') }} o\n    ON u.id = o.user_id`,
    python: `# Transform: Join Users & Orders\nimport pandas as pd\n\ndef join_users_orders(\n    users_df: pd.DataFrame,\n    orders_df: pd.DataFrame,\n) -> pd.DataFrame:\n    return pd.merge(\n        users_df, orders_df,\n        left_on="id", right_on="user_id",\n        how="inner",\n    )`,
  },
  "mask pii": {
    sql: `-- Transform: Mask PII\nSELECT\n    customer_id, name,\n    MD5(email) AS email_hash,\n    country_code AS country,\n    status, registered_at,\n    order_id, amount, currency\nFROM {{ ref('trn_join_users_orders') }}`,
    python: `# Transform: Mask PII\nimport hashlib\nimport pandas as pd\n\ndef mask_pii(df: pd.DataFrame) -> pd.DataFrame:\n    df = df.copy()\n    df["email_hash"] = df["email"].apply(\n        lambda x: hashlib.md5(x.encode()).hexdigest()\n    )\n    df = df.drop(columns=["email"])\n    return df`,
  },
  dim_customers: {
    sql: `-- Target: dim_customers\n{{ config(\n    materialized='table',\n    schema='marts',\n    tags=['production', 'pii-compliant']\n) }}\n\nSELECT\n    customer_id, name, email_hash,\n    country, status, registered_at,\n    COUNT(order_id)  AS total_orders,\n    SUM(amount)      AS total_spent\nFROM {{ ref('trn_mask_pii') }}\nGROUP BY\n    customer_id, name, email_hash,\n    country, status, registered_at`,
    python: `# Target: dim_customers\nimport pandas as pd\n\ndef build_dim_customers(df: pd.DataFrame) -> pd.DataFrame:\n    return (\n        df.groupby([\n            "customer_id", "name", "email_hash",\n            "country", "status", "registered_at",\n        ])\n        .agg(\n            total_orders=("order_id", "count"),\n            total_spent=("amount", "sum"),\n        )\n        .reset_index()\n    )`,
  },
};

function getNodeCode(label: string, mode: TemplateMode): string {
  const key = label.toLowerCase();
  const entry = nodeCodeMap[key];
  if (!entry) return `-- No code generated for "${label}" yet`;
  return mode === "python" ? entry.python : entry.sql;
}

export function InspectorPanel() {
  const {
    inspectorOpen, inspectorNodeId, toggleInspector,
    nodes, updateNodeConfig, updateNodeLabel,
    setColumnMapperOpen, setDestinationModalOpen,
    templateMode, setTemplateMode,
  } = useWorkspaceStore();

  const [activeTab, setActiveTab] = useState<InspectorTab>("properties");
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiCode, setAiCode] = useState("");

  if (!inspectorOpen || !inspectorNodeId) return null;

  const node = nodes.find((n) => n.id === inspectorNodeId);
  if (!node) return null;

  const isTransform = node.type === "transform";
  const isSourceOrTarget = node.type === "source-table" || node.type === "source" || node.type === "model";
  const isVirtualObject = node.type === "virtual-object";
  const isSemanticModel = node.type === "semantic-model";
  const isDomainModel = node.type === "domain-model";
  const isSourceNode = node.type === "source" || node.type === "source-table";
  const isStartNode = node.type === "start";

  // Start node: no tabs, just show name and type
  if (isStartNode) {
    return (
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-3 py-2 border-b border-outline-variant">
          <div className="flex items-center gap-2 min-w-0">
            <Icon name="info" size={16} className="text-on-surface-variant shrink-0" />
            <span className="font-headline text-[length:var(--text-title-sm)] text-on-surface truncate">
              {node.label}
            </span>
          </div>
          <button type="button" onClick={() => toggleInspector()} className="p-1 hover:bg-surface-container-high transition-colors" aria-label="Close inspector">
            <Icon name="close" size={16} />
          </button>
        </div>
        {/* Simple content: Name + Type only */}
        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          <div>
            <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">Name</label>
            <input
              value={node.label}
              onChange={(e) => updateNodeLabel(node.id, e.target.value)}
              className="w-full bg-surface-container-low border border-outline-variant px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none transition-colors"
            />
          </div>
          <div>
            <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">Type</label>
            <span className="px-2 py-1 bg-surface-container-high font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
              {node.type}
            </span>
          </div>
        </div>
      </div>
    );
  }

  const tabs: { id: InspectorTab; label: string; icon: string }[] = [
    { id: "properties", label: isSourceOrTarget || isVirtualObject ? "Config" : isSemanticModel ? "Entities" : isDomainModel ? "Overview" : "Props", icon: isSourceOrTarget || isVirtualObject ? "settings" : isSemanticModel || isDomainModel ? "hub" : "tune" },
    ...(!isTransform && !isSemanticModel && !isDomainModel ? [{ id: "columns" as InspectorTab, label: "Columns", icon: "view_column" }] : []),
    ...(isTransform ? [{ id: "transform" as InspectorTab, label: "Config", icon: "settings" }] : []),
    { id: "code", label: "Code", icon: "code" },
    { id: "ai", label: "AI", icon: "auto_awesome" },
  ];

  const handleAiGenerate = () => {
    if (!aiPrompt.trim()) return;
    setAiGenerating(true);
    setAiCode("");
    // Simulate streaming
    const lines = mockGeneratedSQL.split("\n");
    let idx = 0;
    const interval = setInterval(() => {
      if (idx < lines.length) {
        setAiCode((prev) => prev + (idx > 0 ? "\n" : "") + lines[idx]);
        idx++;
      } else {
        clearInterval(interval);
        setAiGenerating(false);
      }
    }, 50);
  };

  const handleApplyAiCode = () => {
    updateNodeConfig(node.id, { code: aiCode, codeLanguage: "sql" });
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-outline-variant">
        <div className="flex items-center gap-2 min-w-0">
          <Icon name="info" size={16} className="text-on-surface-variant shrink-0" />
          <span className="font-headline text-[length:var(--text-title-sm)] text-on-surface truncate">
            {node.label}
          </span>
        </div>
        <button type="button" onClick={() => toggleInspector()} className="p-1 hover:bg-surface-container-high transition-colors" aria-label="Close inspector">
          <Icon name="close" size={16} />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-outline-variant overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-1 px-2.5 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest whitespace-nowrap transition-colors ${
              activeTab === tab.id
                ? "text-primary border-b-2 border-primary"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <Icon name={tab.icon} size={12} />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-y-auto p-3">
        {activeTab === "properties" && isSemanticModel && (
          <SemanticModelInspector node={node} />
        )}
        {activeTab === "properties" && isDomainModel && (
          <DomainModelInspector node={node} />
        )}
        {activeTab === "properties" && !isSemanticModel && !isDomainModel && (
          <PropertiesTab node={node} updateNodeLabel={updateNodeLabel} updateNodeConfig={updateNodeConfig} onOpenDestination={() => setDestinationModalOpen(true)} />
        )}
        {activeTab === "columns" && (
          <ColumnsTab node={node} onOpenMapper={() => setColumnMapperOpen(true)} />
        )}
        {activeTab === "transform" && node.type === "transform" && (
          <TransformationBuilder node={node} />
        )}
        {activeTab === "code" && (
          <CodeTab node={node} templateMode={templateMode} setTemplateMode={setTemplateMode} />
        )}
        {activeTab === "ai" && (
          <AiTab
            prompt={aiPrompt}
            setPrompt={setAiPrompt}
            generating={aiGenerating}
            code={aiCode}
            onGenerate={handleAiGenerate}
            onApply={handleApplyAiCode}
          />
        )}
        {/* Data Preview for source/source-table nodes */}
        {isSourceNode && (
          <DataPreviewSection node={node} />
        )}
      </div>
    </div>
  );
}

// ── Sub-tabs ────────────────────────────────────────────────────────────────

function PropertiesTab({ node, updateNodeLabel, updateNodeConfig, onOpenDestination }: {
  node: ReturnType<typeof useWorkspaceStore.getState>["nodes"][0];
  updateNodeLabel: (id: string, label: string) => void;
  updateNodeConfig: (id: string, config: Record<string, unknown>) => void;
  onOpenDestination: () => void;
}) {
  const { setColumnMapperOpen, columnMappings, setSidebarTab, toggleInspector } = useWorkspaceStore();
  const [name, setName] = useState(node.label);

  const isSource = node.type === "source" || node.type === "source-table";
  const isTarget = node.type === "model";
  const isExposure = node.type === "exposure";
  const isVirtualObject = node.type === "virtual-object";
  const nodeMode: NodeMode = node.config.nodeMode ?? (
    node.type === "start" ? "output-only"
    : node.type === "model" ? "input-only"
    : "input-output"
  );
  const mappedCount = columnMappings.filter((m) => m.mapped).length;

  const nodeModeOptions: { value: NodeMode; label: string }[] = [
    { value: "input-only", label: "Input Only" },
    { value: "input-output", label: "Input/Output" },
    { value: "output-only", label: "Output Only" },
  ];

  const modeDescriptions: Record<NodeMode, { title: string; desc: string; mapping: string }> = {
    "input-only": { title: "Terminal node - input only", desc: "Can only receive connections", mapping: "Mapping REQUIRED" },
    "input-output": { title: "Intermediate node - both connections", desc: "Can receive and send connections", mapping: "Mapping REQUIRED" },
    "output-only": { title: "Source node - output only", desc: "Can only send connections", mapping: "No mapping needed" },
  };

  const modeInfo = modeDescriptions[nodeMode];

  return (
    <div className="space-y-4">
      <div>
        <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">Name</label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => updateNodeLabel(node.id, name)}
          className="w-full bg-surface-container-low border border-outline-variant px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none transition-colors"
        />
      </div>

      <div>
        <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">Type</label>
        <span className="px-2 py-1 bg-surface-container-high font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
          {node.type}
        </span>
      </div>

      {node.config.database && (
        <div>
          <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">Source</label>
          <span className="text-sm text-on-surface">{node.config.database}.{node.config.schema}.{node.config.table}</span>
        </div>
      )}

      {/* Source Connection Section (Req 14.1, 14.2, 14.3) */}
      {isSource && (
        <div className="border border-outline-variant p-3 space-y-2">
          <div className="flex items-center gap-2">
            <Icon name="link" size={14} className="text-primary" />
            <span className="font-headline text-sm text-on-surface">Connection Source</span>
          </div>
          {node.config.database ? (
            <div className="space-y-1 text-xs text-on-surface-variant">
              <div className="flex items-center gap-1.5">
                <Icon name="database" size={12} className="text-primary" />
                <span className="text-on-surface">{node.config.database}</span>
                <span className="px-1.5 py-0.5 bg-surface-container-high font-label text-[10px] uppercase tracking-widest">table</span>
              </div>
              <p>{node.config.schema}.{node.config.table}</p>
            </div>
          ) : (
            <p className="text-xs text-on-surface-variant">No source configured yet.</p>
          )}
          <button
            type="button"
            onClick={() => { toggleInspector(); setSidebarTab("source"); }}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-2 border border-outline-variant bg-surface-container-lowest font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-primary hover:border-primary transition-colors"
          >
            <Icon name="search" size={14} />
            {node.config.database ? "Change Source" : "Browse Sources"}
          </button>
        </div>
      )}

      {/* Target Destination Section (Req 14.5) */}
      {(isTarget || isExposure) && (
        <div className="border border-outline-variant p-3 space-y-2">
          <div className="flex items-center gap-2">
            <Icon name="output" size={14} className="text-secondary" />
            <span className="font-headline text-sm text-on-surface">Target Destination</span>
          </div>
          {node.config.targetSchema ? (
            <div className="space-y-1 text-xs text-on-surface-variant">
              <div className="flex items-center gap-1.5">
                <Icon name="table_chart" size={12} className="text-secondary" />
                <span className="text-on-surface">{node.config.materialization ?? "table"}</span>
                <span className="px-1.5 py-0.5 bg-surface-container-high font-label text-[10px] uppercase tracking-widest">{node.config.targetSchema}</span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-on-surface-variant">No target destination configured yet.</p>
          )}
          <button
            type="button"
            onClick={() => { toggleInspector(); setSidebarTab("target"); }}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-2 border border-outline-variant bg-surface-container-lowest font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-secondary hover:border-secondary transition-colors"
          >
            <Icon name="search" size={14} />
            {node.config.targetSchema ? "Change Target" : "Browse Targets"}
          </button>
        </div>
      )}

      {node.config.description !== undefined && (
        <div>
          <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">Description</label>
          <textarea
            value={node.config.description ?? ""}
            onChange={(e) => updateNodeConfig(node.id, { description: e.target.value })}
            rows={3}
            className="w-full bg-surface-container-low border border-outline-variant px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none transition-colors resize-none"
          />
        </div>
      )}

      {isTarget && (
        <>
          <div>
            <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">Materialization</label>
            <select
              value={node.config.materialization ?? "table"}
              onChange={(e) => updateNodeConfig(node.id, { materialization: e.target.value })}
              className="w-full bg-surface-container-low border border-outline-variant px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="table">Table</option>
              <option value="view">View</option>
              <option value="incremental">Incremental</option>
              <option value="ephemeral">Ephemeral (CTE)</option>
            </select>
          </div>
          <div>
            <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">Target Schema</label>
            <select
              value={node.config.targetSchema ?? "staging"}
              onChange={(e) => updateNodeConfig(node.id, { targetSchema: e.target.value })}
              className="w-full bg-surface-container-low border border-outline-variant px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="raw">Raw</option>
              <option value="staging">Staging</option>
              <option value="intermediate">Intermediate</option>
              <option value="marts">Marts</option>
            </select>
          </div>

          {/* Node Mode */}
          <div>
            <label className="font-headline text-sm text-on-surface block mb-1">Node Mode</label>
            <select
              value={nodeMode}
              onChange={(e) => updateNodeConfig(node.id, { nodeMode: e.target.value })}
              className="w-full bg-surface-container-low border border-outline-variant px-2 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            >
              {nodeModeOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
            <div className="mt-2 px-3 py-2 bg-surface-container-low border-l-2 border-outline-variant text-xs text-on-surface-variant space-y-0.5">
              <p>• {modeInfo.title}</p>
              <p>• {modeInfo.desc}</p>
              <p className={nodeMode !== "output-only" ? "text-warning font-medium" : ""}>
                {nodeMode !== "output-only" ? (
                  <span className="text-orange-600">• {modeInfo.mapping}</span>
                ) : (
                  <span>• {modeInfo.mapping}</span>
                )}
              </p>
            </div>
          </div>

          {/* Mapping Configuration */}
          {nodeMode !== "output-only" && (
            <div className="border border-green-200 bg-green-50/30 p-3 space-y-2">
              <div className="flex items-center gap-2">
                <Icon name="check_circle" size={18} className="text-green-600" />
                <span className="font-headline text-sm text-green-700">Mapping Configuration</span>
              </div>
              <p className="text-xs text-on-surface-variant">
                {mappedCount > 0
                  ? "Column mapping is configured and ready"
                  : "Column mapping not yet configured"}
              </p>
              <button
                type="button"
                onClick={() => setColumnMapperOpen(true)}
                className="w-full flex items-center justify-center gap-1.5 px-3 py-2 border border-outline-variant bg-surface-container-lowest font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-on-surface hover:border-primary transition-colors"
              >
                <Icon name="settings" size={14} />
                Edit Mapping
              </button>
              {mappedCount > 0 && (
                <p className="text-xs text-green-600">{mappedCount} columns mapped</p>
              )}
            </div>
          )}
        </>
      )}

      {/* Virtual Object Builder */}
      {isVirtualObject && (
        <VirtualObjectBuilder node={node} updateNodeConfig={updateNodeConfig} />
      )}

      {node.config.tags && node.config.tags.length > 0 && (
        <div>
          <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">Tags</label>
          <div className="flex flex-wrap gap-1">
            {node.config.tags.map((tag) => (
              <span key={tag} className="px-2 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                {tag}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function ColumnsTab({ node, onOpenMapper }: {
  node: ReturnType<typeof useWorkspaceStore.getState>["nodes"][0];
  onOpenMapper: () => void;
}) {
  const columns = node.config.columns ?? [];

  return (
    <div className="space-y-3">
      {columns.length === 0 ? (
        <p className="text-sm text-on-surface-variant">No columns defined for this node.</p>
      ) : (
        <>
          <div className="flex items-center justify-between">
            <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
              {columns.length} columns
            </span>
            <button type="button" onClick={onOpenMapper} className="flex items-center gap-1 text-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest hover:underline">
              <Icon name="swap_horiz" size={12} />
              Map
            </button>
          </div>
          <div className="space-y-1">
            {columns.map((col) => (
              <div key={col.name} className="flex items-center justify-between py-1.5 px-2 bg-surface-container-low border-l-2 border-outline-variant">
                <div className="flex items-center gap-2 min-w-0">
                  {col.isPii && <Icon name="shield" size={12} className="text-error shrink-0" />}
                  <span className="text-sm text-on-surface truncate">{col.name}</span>
                </div>
                <span className="font-mono text-[length:var(--text-label-sm)] text-on-surface-variant shrink-0 ml-2">
                  {col.type}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function CodeTab({ node, templateMode, setTemplateMode }: {
  node: ReturnType<typeof useWorkspaceStore.getState>["nodes"][0];
  templateMode: TemplateMode;
  setTemplateMode: (mode: TemplateMode) => void;
}) {
  const { setViewMode, navigateToFile, runtimeEnvironment, updateNodeConfig } = useWorkspaceStore();

  // Fetch generated code from backend API only when Code tab opens and no cached code exists.
  // Result is persisted in node.config.generatedCode (Zustand) so subsequent opens are instant.
  const [apiLanguages, setApiLanguages] = useState<LanguageMap | null>(null);
  const [codeLoading, setCodeLoading] = useState(false);

  useEffect(() => {
    // If we already have cached generatedCode for this node, use it directly — no API call
    if (node.config.generatedCode) {
      setApiLanguages(node.config.generatedCode as LanguageMap);
      setCodeLoading(false);
      return;
    }

    // No cached code — fetch from API once when Code tab opens
    let cancelled = false;
    setCodeLoading(true);
    setApiLanguages(null);

    generateCodeFromApi(node)
      .then((langs) => {
        if (cancelled) return;
        const hasCode = langs.sql || langs.python || langs.yaml || langs.snowsql;
        const finalLangs = hasCode ? langs : null;
        setApiLanguages(finalLangs);
        // Persist in Zustand so we don't re-fetch until config changes
        if (finalLangs) {
          updateNodeConfig(node.id, { generatedCode: finalLangs });
        }
      })
      .catch(() => {
        // silently fall through to local engine
      })
      .finally(() => {
        if (!cancelled) setCodeLoading(false);
      });

    return () => { cancelled = true; };
  // Only re-fetch when node identity changes (not on every config keystroke).
  // Config changes clear generatedCode in forward-sync, which triggers this effect.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [node.id, node.config.generatedCode]);

  const localResult = generateCode(node, templateMode);
  const langKey = (templateMode === "hybrid" ? "sql" : templateMode) as keyof LanguageMap;
  const generatedCode = apiLanguages?.[langKey] ?? localResult.code;
  const code = node.config.code ?? generatedCode;
  const lang = templateMode === "python" ? "Python" : "SQL";
  const isTransformOrSource = node.type === "transform" || node.type === "source-table" || node.type === "source" || node.type === "model";

  // Determine if Python is disabled based on runtime environment
  const runtimeConfig = RUNTIME_CONFIGS[runtimeEnvironment];
  const pythonDisabled = !runtimeConfig.supportedLanguages.includes("python");

  const handleTakeToFile = () => {
    // Map node label to a file name in the tree
    const label = node.label.toLowerCase();
    let fileName = "";
    if (node.type === "source-table" || node.type === "source") {
      fileName = `src_${label.replace(/\s+/g, "_")}`;
    } else if (node.type === "transform") {
      fileName = `trn_${label.replace(/\s+/g, "_")}`;
    } else if (node.type === "model") {
      fileName = label.replace(/\s+/g, "_");
    } else {
      fileName = label.replace(/\s+/g, "_");
    }
    navigateToFile(fileName);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
          Generated {lang}
        </span>
        <div className="flex items-center gap-2">
          {/* SQL / Python toggle */}
          <div className="flex border border-outline-variant">
            {(["sql", "python"] as TemplateMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => !pythonDisabled || mode === "sql" ? setTemplateMode(mode) : undefined}
                disabled={mode === "python" && pythonDisabled}
                className={`px-2 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
                  templateMode === mode
                    ? "bg-primary text-on-primary"
                    : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high"
                } ${mode === "python" && pythonDisabled ? "opacity-40 cursor-not-allowed" : ""}`}
              >
                {mode === "sql" ? "SQL" : "PY"}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => navigator.clipboard.writeText(code)}
            className="flex items-center gap-1 text-on-surface-variant hover:text-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors"
          >
            <Icon name="content_copy" size={12} />
            Copy
          </button>
        </div>
      </div>
      {pythonDisabled && templateMode === "sql" && (
        <p className="text-xs text-on-surface-variant">
          Python disabled — {runtimeConfig.label} supports SQL only
        </p>
      )}
      {codeLoading && !apiLanguages && (
        <p className="text-xs text-on-surface-variant animate-pulse">Generating…</p>
      )}
      <pre className="bg-surface-container-low border border-outline-variant p-3 text-xs font-mono text-on-surface overflow-auto max-h-[60vh] whitespace-pre">
        {code}
      </pre>
      {isTransformOrSource && (
        <button
          type="button"
          onClick={handleTakeToFile}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-2 border border-primary text-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest hover:bg-primary hover:text-on-primary transition-colors"
        >
          <Icon name="description" size={14} />
          Take to File
        </button>
      )}
    </div>
  );
}

function AiTab({ prompt, setPrompt, generating, code, onGenerate, onApply }: {
  prompt: string;
  setPrompt: (v: string) => void;
  generating: boolean;
  code: string;
  onGenerate: () => void;
  onApply: () => void;
}) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-on-surface-variant">Describe the transformation you want in natural language.</p>
      <textarea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        placeholder="e.g. Join users with orders, deduplicate by email, mask PII columns..."
        rows={4}
        className="w-full bg-surface-container-low border border-outline-variant px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none transition-colors resize-none"
      />
      <button
        type="button"
        onClick={onGenerate}
        disabled={generating || !prompt.trim()}
        className="w-full flex items-center justify-center gap-1.5 px-3 py-2 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
      >
        <Icon name={generating ? "hourglass_empty" : "auto_awesome"} size={14} className={generating ? "animate-spin" : ""} />
        {generating ? "Generating..." : "Generate Code"}
      </button>

      {code && (
        <>
          <pre className="bg-surface-container-low border border-outline-variant p-3 text-xs font-mono text-on-surface overflow-auto max-h-48 whitespace-pre">
            {code}
          </pre>
          {!generating && (
            <button
              type="button"
              onClick={onApply}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 border border-primary text-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest hover:bg-primary hover:text-on-primary transition-colors"
            >
              <Icon name="check" size={14} />
              Apply to Node
            </button>
          )}
        </>
      )}
    </div>
  );
}

// ── Virtual Object Builder ──────────────────────────────────────────────────

const availableTables = ["users", "orders", "products", "sessions", "events"];
const tableColumns: Record<string, string[]> = {
  users: ["id", "email", "full_name", "phone", "created_at", "status", "country_code"],
  orders: ["order_id", "user_id", "amount", "currency", "status", "ordered_at", "shipping_address"],
  products: ["product_id", "name", "category", "price", "stock_qty", "created_at"],
  sessions: ["session_id", "user_id", "started_at", "duration_sec", "page_views"],
  events: ["event_id", "event_type", "user_id", "payload", "created_at"],
};

const joinTypes: VirtualObjectJoin["joinType"][] = ["LEFT JOIN", "INNER JOIN", "RIGHT JOIN", "FULL JOIN", "CROSS JOIN"];

function generateSqlPreview(fields: VirtualObjectField[], joins: VirtualObjectJoin[]): string {
  if (fields.length === 0) return "-- Add fields to generate SQL preview";
  const tables = [...new Set(fields.map((f) => f.sourceTable))];
  const baseTable = tables[0] ?? "?";
  const selectLines = fields.map((f) => `  ${f.sourceTable}.${f.sourceField} AS ${f.alias}`).join(",\n");
  const joinLines = joins.map((j) =>
    `${j.joinType} ${j.toTable}\n  ON ${j.fromTable}.${j.fromKey} = ${j.toTable}.${j.toKey}`
  ).join("\n");
  return `SELECT\n${selectLines}\nFROM ${baseTable}${joinLines ? "\n" + joinLines : ""}`;
}

function VirtualObjectBuilder({ node, updateNodeConfig }: {
  node: ReturnType<typeof useWorkspaceStore.getState>["nodes"][0];
  updateNodeConfig: (id: string, config: Record<string, unknown>) => void;
}) {
  const fields: VirtualObjectField[] = node.config.voFields ?? [];
  const joins: VirtualObjectJoin[] = node.config.voJoins ?? [];

  const [fieldsOpen, setFieldsOpen] = useState(false);
  const [joinsOpen, setJoinsOpen] = useState(false);
  const [sqlOpen, setSqlOpen] = useState(true);
  const [editFieldIdx, setEditFieldIdx] = useState<number | null>(null);
  const [editJoinIdx, setEditJoinIdx] = useState<number | null>(null);

  // New field form state
  const [newAlias, setNewAlias] = useState("");
  const [newTable, setNewTable] = useState(availableTables[0]);
  const [newField, setNewField] = useState("");

  // New join form state
  const [newJoinType, setNewJoinType] = useState<VirtualObjectJoin["joinType"]>("LEFT JOIN");
  const [newFromTable, setNewFromTable] = useState(availableTables[0]);
  const [newToTable, setNewToTable] = useState(availableTables[1] ?? availableTables[0]);
  const [newFromKey, setNewFromKey] = useState("");
  const [newToKey, setNewToKey] = useState("");

  const handleAddField = () => {
    if (!newAlias.trim() || !newField) return;
    const updated = [...fields, { alias: newAlias.trim(), sourceTable: newTable, sourceField: newField }];
    const sql = generateSqlPreview(updated, joins);
    updateNodeConfig(node.id, { voFields: updated, voSqlPreview: sql });
    setNewAlias(""); setNewField("");
  };

  const handleUpdateField = (idx: number, patch: Partial<VirtualObjectField>) => {
    const updated = fields.map((f, i) => i === idx ? { ...f, ...patch } : f);
    updateNodeConfig(node.id, { voFields: updated, voSqlPreview: generateSqlPreview(updated, joins) });
  };

  const handleRemoveField = (idx: number) => {
    const updated = fields.filter((_, i) => i !== idx);
    updateNodeConfig(node.id, { voFields: updated, voSqlPreview: generateSqlPreview(updated, joins) });
    if (editFieldIdx === idx) setEditFieldIdx(null);
  };

  const handleAddJoin = () => {
    if (!newFromKey || !newToKey) return;
    const updated = [...joins, { joinType: newJoinType, fromTable: newFromTable, toTable: newToTable, fromKey: newFromKey, toKey: newToKey }];
    updateNodeConfig(node.id, { voJoins: updated, voSqlPreview: generateSqlPreview(fields, updated) });
    setNewFromKey(""); setNewToKey("");
  };

  const handleUpdateJoin = (idx: number, patch: Partial<VirtualObjectJoin>) => {
    const updated = joins.map((j, i) => i === idx ? { ...j, ...patch } : j);
    updateNodeConfig(node.id, { voJoins: updated, voSqlPreview: generateSqlPreview(fields, updated) });
  };

  const handleRemoveJoin = (idx: number) => {
    const updated = joins.filter((_, i) => i !== idx);
    updateNodeConfig(node.id, { voJoins: updated, voSqlPreview: generateSqlPreview(fields, updated) });
    if (editJoinIdx === idx) setEditJoinIdx(null);
  };

  const sqlPreview = node.config.voSqlPreview ?? generateSqlPreview(fields, joins);

  return (
    <div className="space-y-4">
      {/* ── Field Mappings ─────────────────────────────────────── */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Field Mappings</label>
          <span className="text-xs text-on-surface-variant">{fields.length} fields</span>
        </div>
        <div className="space-y-1 mb-2">
          {fields.map((f, i) => (
            <div key={i} className="border border-outline-variant">
              <div className="flex items-center justify-between px-2 py-1.5 text-xs cursor-pointer hover:bg-surface-container-high/50 transition-colors" onClick={() => setEditFieldIdx(editFieldIdx === i ? null : i)}>
                <div className="flex items-center gap-1.5 min-w-0">
                  <Icon name={editFieldIdx === i ? "expand_more" : "chevron_right"} size={12} className="text-on-surface-variant shrink-0" />
                  <span className="font-mono text-on-surface truncate">{f.alias}</span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-on-surface-variant">{f.sourceTable}.{f.sourceField}</span>
                  <button type="button" onClick={(e) => { e.stopPropagation(); handleRemoveField(i); }} className="p-0.5 text-on-surface-variant hover:text-error transition-colors" aria-label="Remove"><Icon name="close" size={12} /></button>
                </div>
              </div>
              {editFieldIdx === i && (
                <div className="border-t border-outline-variant px-2 py-2 space-y-1.5 bg-surface-container-low/50">
                  <div><label className="text-[10px] uppercase tracking-widest text-on-surface-variant">Alias</label><input value={f.alias} onChange={(e) => handleUpdateField(i, { alias: e.target.value })} className="w-full bg-surface-container-lowest border border-outline-variant px-2 py-1 text-xs text-on-surface focus:border-primary focus:outline-none" /></div>
                  <div className="grid grid-cols-2 gap-1">
                    <div><label className="text-[10px] uppercase tracking-widest text-on-surface-variant">Table</label><select value={f.sourceTable} onChange={(e) => handleUpdateField(i, { sourceTable: e.target.value, sourceField: "" })} className="w-full bg-surface-container-lowest border border-outline-variant px-1 py-1 text-xs text-on-surface focus:border-primary focus:outline-none">{availableTables.map((t) => <option key={t} value={t}>{t}</option>)}</select></div>
                    <div><label className="text-[10px] uppercase tracking-widest text-on-surface-variant">Field</label><select value={f.sourceField} onChange={(e) => handleUpdateField(i, { sourceField: e.target.value })} className="w-full bg-surface-container-lowest border border-outline-variant px-1 py-1 text-xs text-on-surface focus:border-primary focus:outline-none"><option value="">Select…</option>{(tableColumns[f.sourceTable] ?? []).map((c) => <option key={c} value={c}>{c}</option>)}</select></div>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="space-y-1.5 p-2 border border-outline-variant bg-surface-container-low">
          <input value={newAlias} onChange={(e) => setNewAlias(e.target.value)} placeholder="Alias (e.g. employee_id)" className="w-full bg-surface-container-lowest border border-outline-variant px-2 py-1 text-xs text-on-surface focus:border-primary focus:outline-none" />
          <div className="grid grid-cols-2 gap-1">
            <select value={newTable} onChange={(e) => { setNewTable(e.target.value); setNewField(""); }} className="bg-surface-container-lowest border border-outline-variant px-1 py-1 text-xs text-on-surface focus:border-primary focus:outline-none">{availableTables.map((t) => <option key={t} value={t}>{t}</option>)}</select>
            <select value={newField} onChange={(e) => setNewField(e.target.value)} className="bg-surface-container-lowest border border-outline-variant px-1 py-1 text-xs text-on-surface focus:border-primary focus:outline-none"><option value="">Select field…</option>{(tableColumns[newTable] ?? []).map((c) => <option key={c} value={c}>{c}</option>)}</select>
          </div>
          <button type="button" onClick={handleAddField} disabled={!newAlias.trim() || !newField} className="w-full flex items-center justify-center gap-1 px-2 py-1 text-xs font-label uppercase tracking-widest border border-outline-variant text-on-surface-variant hover:text-primary hover:border-primary transition-colors disabled:opacity-40 disabled:cursor-not-allowed"><Icon name="add" size={12} /> Add Field</button>
        </div>
      </div>

      {/* ── Joins ──────────────────────────────────────────────── */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Joins</label>
          <span className="text-xs text-on-surface-variant">{joins.length} joins</span>
        </div>
        <div className="space-y-1 mb-2">
          {joins.map((j, i) => (
            <div key={i} className="border border-outline-variant">
              <div className="flex items-center justify-between px-2 py-1.5 text-xs cursor-pointer hover:bg-surface-container-high/50 transition-colors" onClick={() => setEditJoinIdx(editJoinIdx === i ? null : i)}>
                <div className="flex items-center gap-1.5 min-w-0 truncate">
                  <Icon name={editJoinIdx === i ? "expand_more" : "chevron_right"} size={12} className="text-on-surface-variant shrink-0" />
                  <span className="font-mono text-on-surface">{j.joinType}</span>
                  <span className="text-on-surface-variant">{j.fromTable}.{j.fromKey} = {j.toTable}.{j.toKey}</span>
                </div>
                <button type="button" onClick={(e) => { e.stopPropagation(); handleRemoveJoin(i); }} className="p-0.5 text-on-surface-variant hover:text-error transition-colors shrink-0" aria-label="Remove"><Icon name="close" size={12} /></button>
              </div>
              {editJoinIdx === i && (
                <div className="border-t border-outline-variant px-2 py-2 space-y-1.5 bg-surface-container-low/50">
                  <div><label className="text-[10px] uppercase tracking-widest text-on-surface-variant">Join Type</label><select value={j.joinType} onChange={(e) => handleUpdateJoin(i, { joinType: e.target.value as VirtualObjectJoin["joinType"] })} className="w-full bg-surface-container-lowest border border-outline-variant px-2 py-1 text-xs text-on-surface focus:border-primary focus:outline-none">{joinTypes.map((jt) => <option key={jt} value={jt}>{jt}</option>)}</select></div>
                  <div className="grid grid-cols-2 gap-1">
                    <div><label className="text-[10px] uppercase tracking-widest text-on-surface-variant">From Table</label><select value={j.fromTable} onChange={(e) => handleUpdateJoin(i, { fromTable: e.target.value, fromKey: "" })} className="w-full bg-surface-container-lowest border border-outline-variant px-1 py-1 text-xs text-on-surface focus:border-primary focus:outline-none">{availableTables.map((t) => <option key={t} value={t}>{t}</option>)}</select></div>
                    <div><label className="text-[10px] uppercase tracking-widest text-on-surface-variant">From Key</label><select value={j.fromKey} onChange={(e) => handleUpdateJoin(i, { fromKey: e.target.value })} className="w-full bg-surface-container-lowest border border-outline-variant px-1 py-1 text-xs text-on-surface focus:border-primary focus:outline-none"><option value="">Select…</option>{(tableColumns[j.fromTable] ?? []).map((c) => <option key={c} value={c}>{c}</option>)}</select></div>
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    <div><label className="text-[10px] uppercase tracking-widest text-on-surface-variant">To Table</label><select value={j.toTable} onChange={(e) => handleUpdateJoin(i, { toTable: e.target.value, toKey: "" })} className="w-full bg-surface-container-lowest border border-outline-variant px-1 py-1 text-xs text-on-surface focus:border-primary focus:outline-none">{availableTables.map((t) => <option key={t} value={t}>{t}</option>)}</select></div>
                    <div><label className="text-[10px] uppercase tracking-widest text-on-surface-variant">To Key</label><select value={j.toKey} onChange={(e) => handleUpdateJoin(i, { toKey: e.target.value })} className="w-full bg-surface-container-lowest border border-outline-variant px-1 py-1 text-xs text-on-surface focus:border-primary focus:outline-none"><option value="">Select…</option>{(tableColumns[j.toTable] ?? []).map((c) => <option key={c} value={c}>{c}</option>)}</select></div>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="space-y-1.5 p-2 border border-outline-variant bg-surface-container-low">
          <select value={newJoinType} onChange={(e) => setNewJoinType(e.target.value as VirtualObjectJoin["joinType"])} className="w-full bg-surface-container-lowest border border-outline-variant px-2 py-1 text-xs text-on-surface focus:border-primary focus:outline-none">{joinTypes.map((jt) => <option key={jt} value={jt}>{jt}</option>)}</select>
          <div className="grid grid-cols-2 gap-1">
            <select value={newFromTable} onChange={(e) => setNewFromTable(e.target.value)} className="bg-surface-container-lowest border border-outline-variant px-1 py-1 text-xs text-on-surface focus:border-primary focus:outline-none">{availableTables.map((t) => <option key={t} value={t}>{t}</option>)}</select>
            <select value={newFromKey} onChange={(e) => setNewFromKey(e.target.value)} className="bg-surface-container-lowest border border-outline-variant px-1 py-1 text-xs text-on-surface focus:border-primary focus:outline-none"><option value="">From key…</option>{(tableColumns[newFromTable] ?? []).map((c) => <option key={c} value={c}>{c}</option>)}</select>
          </div>
          <div className="grid grid-cols-2 gap-1">
            <select value={newToTable} onChange={(e) => setNewToTable(e.target.value)} className="bg-surface-container-lowest border border-outline-variant px-1 py-1 text-xs text-on-surface focus:border-primary focus:outline-none">{availableTables.map((t) => <option key={t} value={t}>{t}</option>)}</select>
            <select value={newToKey} onChange={(e) => setNewToKey(e.target.value)} className="bg-surface-container-lowest border border-outline-variant px-1 py-1 text-xs text-on-surface focus:border-primary focus:outline-none"><option value="">To key…</option>{(tableColumns[newToTable] ?? []).map((c) => <option key={c} value={c}>{c}</option>)}</select>
          </div>
          <button type="button" onClick={handleAddJoin} disabled={!newFromKey || !newToKey} className="w-full flex items-center justify-center gap-1 px-2 py-1 text-xs font-label uppercase tracking-widest border border-outline-variant text-on-surface-variant hover:text-primary hover:border-primary transition-colors disabled:opacity-40 disabled:cursor-not-allowed"><Icon name="add" size={12} /> Add Join</button>
        </div>
      </div>

      {/* ── SQL Preview ────────────────────────────────────────── */}
      <div>
        <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">Resolved SQL Preview</label>
        <pre className="bg-surface-container-low border border-outline-variant p-2 text-xs font-mono text-on-surface overflow-auto max-h-40 whitespace-pre">{sqlPreview}</pre>
      </div>
    </div>
  );
}


// ── Semantic Model Inspector (Task 11.1) ────────────────────────────────────

function SemanticModelInspector({ node }: {
  node: ReturnType<typeof useWorkspaceStore.getState>["nodes"][0];
}) {
  const detail = node.config.semanticModelId
    ? getSemanticModelDetail(node.config.semanticModelId)
    : undefined;

  if (!detail) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-on-surface-variant">No semantic model data available.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Version & Status */}
      <div className="flex items-center justify-between">
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
          v{detail.version}
        </span>
        <span className={`px-2 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest ${
          detail.status === "ACTIVE" ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"
        }`}>
          {detail.status}
        </span>
      </div>

      {/* Entity Count */}
      <div className="flex items-center gap-2">
        <Icon name="hub" size={14} className="text-on-surface-variant" />
        <span className="text-sm text-on-surface">{detail.entityCount} entities</span>
      </div>

      {/* Entity List */}
      <div>
        <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-2">Entities</label>
        <div className="space-y-2">
          {detail.entities.map((entity) => (
            <div key={entity.id} className="border border-outline-variant p-2 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-headline text-sm text-on-surface">{entity.name}</span>
                <span className="text-xs text-on-surface-variant">{entity.sourceTables.length} tables</span>
              </div>
              <p className="text-xs text-on-surface-variant">{entity.description}</p>
              {/* Source Tables */}
              <div className="mt-1 space-y-0.5">
                {entity.sourceTables.map((table) => (
                  <div key={table.name} className="flex items-center justify-between px-2 py-1 bg-surface-container-low text-xs">
                    <span className="font-mono text-on-surface">{table.name}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-on-surface-variant">{table.databaseType}</span>
                      <span className="text-on-surface-variant">{table.columnCount} cols</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Domain Model Inspector (Task 11.2) ──────────────────────────────────────

function DomainModelInspector({ node }: {
  node: ReturnType<typeof useWorkspaceStore.getState>["nodes"][0];
}) {
  const [entitiesOpen, setEntitiesOpen] = useState(true);
  const [eventsOpen, setEventsOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [semanticOpen, setSemanticOpen] = useState(false);

  const model = node.config.domainModelId
    ? getDomainModelById(node.config.domainModelId)
    : undefined;

  if (!model) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-on-surface-variant">No domain model data available.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Header info */}
      <div className="flex items-center justify-between">
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
          v{model.version}
        </span>
        <span className="px-2 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
          {model.industry}
        </span>
      </div>

      {/* Entities Section */}
      <CollapsibleSection
        title="Entities"
        count={model.entities.length}
        icon="category"
        open={entitiesOpen}
        onToggle={() => setEntitiesOpen(!entitiesOpen)}
      >
        <div className="space-y-2">
          {model.entities.map((entity) => (
            <div key={entity.id} className="border border-outline-variant p-2 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-headline text-sm text-on-surface">{entity.name}</span>
                <span className="text-xs text-on-surface-variant">{entity.sourceTables.length} tables</span>
              </div>
              <p className="text-xs text-on-surface-variant">{entity.description}</p>
              <div className="mt-1 space-y-0.5">
                {entity.sourceTables.map((table) => (
                  <div key={table.id} className="flex items-center justify-between px-2 py-1 bg-surface-container-low text-xs">
                    <span className="font-mono text-on-surface">{table.name}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-on-surface-variant">{table.databaseType}</span>
                      <span className="text-on-surface-variant">{table.columnCount} cols</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </CollapsibleSection>

      {/* Events Section */}
      <CollapsibleSection
        title="Events"
        count={model.events.length}
        icon="bolt"
        open={eventsOpen}
        onToggle={() => setEventsOpen(!eventsOpen)}
      >
        <div className="space-y-2">
          {model.events.map((event) => (
            <div key={event.id} className="border border-outline-variant p-2 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-headline text-sm text-on-surface">{event.name}</span>
                <span className={`px-1.5 py-0.5 text-[10px] uppercase tracking-widest ${
                  event.classification === "business" ? "bg-blue-100 text-blue-700" :
                  event.classification === "system" ? "bg-purple-100 text-purple-700" :
                  event.classification === "compliance" ? "bg-red-100 text-red-700" :
                  "bg-gray-100 text-gray-700"
                }`}>
                  {event.classification}
                </span>
              </div>
              <p className="text-xs text-on-surface-variant">{event.description}</p>
              {/* Trigger Logic */}
              <div className="mt-1 px-2 py-1 bg-surface-container-low border-l-2 border-primary text-xs">
                <span className="text-on-surface-variant">Trigger: </span>
                <span className="font-mono text-on-surface">
                  {event.triggerLogic.conditions.map((c) => `${c.field} ${c.operator} ${c.value}`).join(` ${event.triggerLogic.logicalOperator} `)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </CollapsibleSection>

      {/* Rules Section */}
      <CollapsibleSection
        title="Rules"
        count={model.rules.length}
        icon="gavel"
        open={rulesOpen}
        onToggle={() => setRulesOpen(!rulesOpen)}
      >
        <div className="space-y-2">
          {model.rules.map((rule) => (
            <div key={rule.id} className="border border-outline-variant p-2 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-headline text-sm text-on-surface">{rule.name}</span>
                <span className="text-xs text-on-surface-variant">P{rule.priority}</span>
              </div>
              <p className="text-xs text-on-surface-variant">{rule.description}</p>
              {/* Conditions */}
              <div className="mt-1 px-2 py-1 bg-surface-container-low border-l-2 border-warning text-xs">
                <span className="text-on-surface-variant">Conditions: </span>
                <span className="font-mono text-on-surface">
                  {rule.conditionGroup.conditions.map((c) => `${c.field} ${c.operator} ${c.value}`).join(` ${rule.conditionGroup.logicalOperator} `)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </CollapsibleSection>

      {/* Semantic Models Section */}
      <CollapsibleSection
        title="Semantic Models"
        count={model.semanticModels.length}
        icon="schema"
        open={semanticOpen}
        onToggle={() => setSemanticOpen(!semanticOpen)}
      >
        <div className="space-y-1">
          {model.semanticModels.map((sm) => (
            <div key={sm.id} className="flex items-center justify-between px-2 py-1.5 border border-outline-variant">
              <div className="min-w-0">
                <span className="text-sm text-on-surface block truncate">{sm.name}</span>
                <span className="text-xs text-on-surface-variant">{sm.description}</span>
              </div>
              <span className="px-1.5 py-0.5 bg-surface-container-high text-[10px] uppercase tracking-widest text-on-surface-variant shrink-0 ml-2">
                {sm.type}
              </span>
            </div>
          ))}
        </div>
      </CollapsibleSection>
    </div>
  );
}

// ── Collapsible Section Helper ──────────────────────────────────────────────

function CollapsibleSection({ title, count, icon, open, onToggle, children }: {
  title: string;
  count: number;
  icon: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="border border-outline-variant">
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-center justify-between px-2 py-2 hover:bg-surface-container-high/50 transition-colors"
      >
        <div className="flex items-center gap-2">
          <Icon name={open ? "expand_more" : "chevron_right"} size={14} className="text-on-surface-variant" />
          <Icon name={icon} size={14} className="text-on-surface-variant" />
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface">
            {title}
          </span>
        </div>
        <span className="text-xs text-on-surface-variant">{count}</span>
      </button>
      {open && (
        <div className="px-2 pb-2">
          {children}
        </div>
      )}
    </div>
  );
}

// ── Data Preview Section (Task 11.3) ────────────────────────────────────────

function DataPreviewSection({ node }: {
  node: ReturnType<typeof useWorkspaceStore.getState>["nodes"][0];
}) {
  const [previewOpen, setPreviewOpen] = useState(true);
  const [sampleRows, setSampleRows] = useState<Record<string, unknown>[]>([]);

  const database = node.config.database;
  const schema = node.config.schema;
  const table = node.config.table;

  useEffect(() => {
    if (database && schema && table) {
      const rows = getSampleRows(database, schema, table);
      setSampleRows(rows);
    } else {
      setSampleRows([]);
    }
  }, [database, schema, table]);

  if (!database || !schema || !table || sampleRows.length === 0) {
    return null;
  }

  const columns = Object.keys(sampleRows[0] ?? {});

  return (
    <div className="mt-4 border-t border-outline-variant pt-3">
      <button
        type="button"
        onClick={() => setPreviewOpen(!previewOpen)}
        className="w-full flex items-center justify-between mb-2"
      >
        <div className="flex items-center gap-2">
          <Icon name={previewOpen ? "expand_more" : "chevron_right"} size={14} className="text-on-surface-variant" />
          <Icon name="table_chart" size={14} className="text-on-surface-variant" />
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface">
            Data Preview
          </span>
        </div>
        <span className="text-xs text-on-surface-variant">{sampleRows.length} rows</span>
      </button>

      {previewOpen && (
        <div className="overflow-auto max-h-60 border border-outline-variant">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-surface-container-high sticky top-0">
                {columns.map((col) => (
                  <th key={col} className="px-2 py-1.5 text-left font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant whitespace-nowrap border-b border-outline-variant">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sampleRows.map((row, rowIdx) => (
                <tr key={rowIdx} className="border-b border-outline-variant last:border-b-0 hover:bg-surface-container-low/50">
                  {columns.map((col) => (
                    <td key={col} className="px-2 py-1 font-mono text-on-surface whitespace-nowrap">
                      {row[col] === null ? (
                        <span className="text-on-surface-variant italic">null</span>
                      ) : typeof row[col] === "object" ? (
                        JSON.stringify(row[col])
                      ) : (
                        String(row[col])
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
