"use client";

import { memo, useState } from "react";
import { Handle, Position } from "@xyflow/react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { usePipelineExecutionStore } from "@/stores/pipeline-execution-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { useSchemaDiscoveryStore } from "@/stores/schema-discovery-store";
import { toast } from "sonner";
import type { PipelineNodeProps } from "./types";
import type { NodeMode } from "@/lib/pipeline-workspace/types";

/**
 * Shared rectangular node component used by all pipeline flow node types.
 * Renders a consistent rounded-rectangle card with a colored icon on the left
 * and the node label on the right. Handles sit outside the card so they render
 * as full circles and are never clipped.
 *
 * On hover: shows a toolbar above the node with run, run all, delete, disconnect icons.
 * On click: opens the inspector/config sidebar.
 */

export interface RectNodeConfig {
  /** Material icon name */
  icon: string;
  /** Background color for the icon strip */
  accentColor: string;
  /** Fallback label shown below the card (e.g. "Source Table", "Transform") */
  typeLabel: string;
}

function PipelineRectNodeComponent({
  data,
  selected,
  config,
}: PipelineNodeProps & { config: RectNodeConfig }) {
  const { canvasNode } = data;
  const [hovered, setHovered] = useState(false);
  const [ddlRunning, setDdlRunning] = useState(false);

  // Per-node execution status for canvas visualization
  const execStatus = usePipelineExecutionStore((s) => s.nodeExecutionStatus[canvasNode.id]);

  // DDL nodes always accept connections regardless of stored nodeMode
  const nodeMode: NodeMode =
    canvasNode.type === "ddl"
      ? "input-output"
      : (canvasNode.config.nodeMode ??
          (canvasNode.type === "start"
            ? "output-only"
            : canvasNode.type === "model"
              ? "input-only"
              : "input-output"));

  const showLeftHandle = nodeMode === "input-only" || nodeMode === "input-output";
  const showRightHandle = nodeMode === "output-only" || nodeMode === "input-output";

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    const store = useWorkspaceStore.getState();
    store.selectNode(canvasNode.id);
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    // Don't stopPropagation — let React Flow's onNodeContextMenu handle it
    const store = useWorkspaceStore.getState();
    store.selectNode(canvasNode.id);
  };

  const handleRun = async (e: React.MouseEvent) => {
    e.stopPropagation();

    // DDL create-table: run CREATE TABLE directly instead of full pipeline execution
    if (canvasNode.type === "ddl" && canvasNode.config?.subtype === "create-table") {
      const cfg = canvasNode.config as Record<string, unknown>;
      const database = (cfg.database as string) ?? "";
      const schema = (cfg.schema as string) ?? "";
      const tableName = ((cfg.tableName as string) ?? "").trim();
      if (!tableName || !schema || !database) return;

      setDdlRunning(true);

      const builderState = usePipelineBuilderStore.getState();
      const pipeline = builderState.pipelines.find((p) => p.id === builderState.currentPipelineId);
      const discoveryContext = pipeline?.systemRuntimeId ? { runtimeId: pipeline.systemRuntimeId } : {};

      const rawColumns = (cfg.createTableColumns as Array<Record<string, unknown>>) ?? [];
      const columns = rawColumns.map((c) => ({
        name: c.name as string,
        data_type: c.type as string,
        nullable: (c.nullable as boolean) ?? true,
        ...(c.size ? { precision: String(c.size) } : {}),
        ...(c.precision ? { scale: String(c.precision) } : {}),
        ...(c.defaultValue ? { default: String(c.defaultValue) } : {}),
        unique: c.unique === true || c.unique === "Yes",
        ...(c.maskingPolicy ? { masking_policy: String(c.maskingPolicy) } : {}),
      }));

      const result = await useSchemaDiscoveryStore.getState().createTable(
        {
          database,
          schema,
          tableName,
          columns,
          tableType: (cfg.tableType as string) ?? "permanent",
          ifNotExists: (cfg.ifNotExists as boolean) ?? true,
          primaryKeys: (cfg.primaryKeys as string) || undefined,
          clusteringKeys: (cfg.clusteringKeys as string) || undefined,
          dataRetention: cfg.dataRetention ? Number(cfg.dataRetention) : undefined,
          comment: (cfg.tableComment as string) || (cfg.comment as string) || undefined,
          maskingPolicy: (cfg.maskingPolicy as string) || undefined,
        },
        discoveryContext,
      );

      if (result.success) {
        useWorkspaceStore.getState().addUserCreatedTable({
          database,
          schema,
          tableName,
          columns: rawColumns.map((c) => ({ name: c.name as string, type: c.type as string, nullable: (c.nullable as boolean) ?? true })),
        });
        useSchemaDiscoveryStore.getState().refetchSchemaTree(discoveryContext);
        toast.success(`Table "${tableName}" created successfully`);
      } else {
        toast.error(result.error ?? "Failed to create table");
      }

      setDdlRunning(false);
      return;
    }

    const pipelineId = usePipelineBuilderStore.getState().currentPipelineId;
    if (pipelineId) {
      useWorkspaceStore.getState().openNodeRunDrawer(canvasNode.id);
      usePipelineExecutionStore.getState().executeNode(pipelineId, canvasNode.id);
    }
  };

  const handleRunAll = (e: React.MouseEvent) => {
    e.stopPropagation();
    const pipelineId = usePipelineBuilderStore.getState().currentPipelineId;
    if (pipelineId) {
      useWorkspaceStore.getState().openRunner("run");
      usePipelineExecutionStore.getState().executePipeline(pipelineId, { dry_run: false });
    }
  };

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    useWorkspaceStore.getState().removeNode(canvasNode.id);
  };

  const handleDisconnect = (e: React.MouseEvent) => {
    e.stopPropagation();
    useWorkspaceStore.getState().disconnectAllFromNode(canvasNode.id);
  };

  return (
    <div
      style={{ cursor: "grab", position: "relative", marginTop: -40 }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Invisible hover extension area above the node */}
      <div style={{ height: 40 }} />

      {/* Node content wrapper — handles and card */}
      <div style={{ position: "relative" }} onClick={handleClick} onContextMenu={handleContextMenu}>
        {/* ── Hover Toolbar — above the node ── */}
        {hovered && (
          <div
            style={{
              position: "absolute",
              top: -40,
              left: "50%",
              transform: "translateX(-50%)",
              display: "flex",
            alignItems: "center",
            gap: 2,
            background: "var(--color-surface-container-lowest)",
            border: "1px solid color-mix(in srgb, var(--color-outline-variant) 50%, transparent)",
            borderRadius: 6,
            padding: "3px 4px",
            boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
            zIndex: 50,
          }}
        >
          {canvasNode.type !== "start" && (
          <>
          <button
            type="button"
            onClick={handleRun}
            disabled={ddlRunning}
            title="Run"
            style={{
              width: 26,
              height: 26,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              border: "none",
              background: "transparent",
              borderRadius: 4,
              cursor: ddlRunning ? "not-allowed" : "pointer",
              color: "var(--color-on-surface-variant)",
              opacity: ddlRunning ? 0.5 : 1,
            }}
            onMouseOver={(e) => { if (!ddlRunning) e.currentTarget.style.background = "var(--color-surface-container-high)"; }}
            onMouseOut={(e) => (e.currentTarget.style.background = "transparent")}
          >
            <Icon name={ddlRunning ? "hourglass_empty" : "play_arrow"} size={16} />
          </button>
          <button
            type="button"
            onClick={handleRunAll}
            title="Run All"
            style={{
              width: 26,
              height: 26,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              border: "none",
              background: "transparent",
              borderRadius: 4,
              cursor: "pointer",
              color: "var(--color-on-surface-variant)",
            }}
            onMouseOver={(e) => (e.currentTarget.style.background = "var(--color-surface-container-high)")}
            onMouseOut={(e) => (e.currentTarget.style.background = "transparent")}
          >
            <Icon name="fast_forward" size={16} />
          </button>
          </>
          )}
          <button
            type="button"
            onClick={handleDisconnect}
            title="Disconnect"
            style={{
              width: 26,
              height: 26,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              border: "none",
              background: "transparent",
              borderRadius: 4,
              cursor: "pointer",
              color: "var(--color-on-surface-variant)",
            }}
            onMouseOver={(e) => (e.currentTarget.style.background = "var(--color-surface-container-high)")}
            onMouseOut={(e) => (e.currentTarget.style.background = "transparent")}
          >
            <Icon name="link_off" size={16} />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              useWorkspaceStore.getState().navigateToFile(canvasNode.id);
            }}
            title="Go to file"
            style={{
              width: 26,
              height: 26,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              border: "none",
              background: "transparent",
              borderRadius: 4,
              cursor: "pointer",
              color: "var(--color-on-surface-variant)",
            }}
            onMouseOver={(e) => (e.currentTarget.style.background = "var(--color-surface-container-high)")}
            onMouseOut={(e) => (e.currentTarget.style.background = "transparent")}
          >
            <Icon name="file_open" size={16} />
          </button>
          <button
            type="button"
            onClick={handleDelete}
            title="Delete"
            style={{
              width: 26,
              height: 26,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              border: "none",
              background: "transparent",
              borderRadius: 4,
              cursor: "pointer",
              color: "var(--color-error)",
            }}
            onMouseOver={(e) => (e.currentTarget.style.background = "var(--color-surface-container-high)")}
            onMouseOut={(e) => (e.currentTarget.style.background = "transparent")}
          >
            <Icon name="delete" size={16} />
          </button>
        </div>
      )}

      {/* ── Handles — placed on the outer wrapper so they are never clipped ── */}
      {showLeftHandle && (
        <Handle
          id="left"
          type="target"
          position={Position.Left}
          style={{
            width: 12,
            height: 12,
            background: "var(--color-surface-container-highest)",
            border: "2px solid var(--color-outline-variant)",
            borderRadius: "50%",
            zIndex: 10,
          }}
        />
      )}
      {showRightHandle && (
        <Handle
          id="right"
          type="source"
          position={Position.Right}
          style={{
            width: 12,
            height: 12,
            background: "var(--color-surface-container-highest)",
            border: "2px solid var(--color-outline-variant)",
            borderRadius: "50%",
            zIndex: 10,
          }}
        />
      )}

      {/* ── Rectangular card ──────────────────────────────────────────── */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          width: 180,
          height: 48,
          borderRadius: 18,
          border: selected
            ? "2px solid var(--color-primary)"
            : execStatus === "pending"
            ? "2px dashed color-mix(in srgb, var(--color-outline-variant) 60%, transparent)"
            : "1.5px solid color-mix(in srgb, var(--color-outline-variant) 50%, transparent)",
          background: "var(--color-surface-container-lowest)",
          boxShadow: selected
            ? "0 0 0 2px var(--color-primary)"
            : "0 1px 3px rgba(0,0,0,0.08)",
          overflow: "hidden",
          position: "relative",
          opacity: execStatus === "pending" ? 0.65 : 1,
          transition: "border 0.3s, opacity 0.3s, outline-color 0.3s",
          outline: execStatus === "running"
            ? "2.5px solid var(--color-primary)"
            : execStatus === "completed"
            ? "2.5px solid #22c55e"
            : execStatus === "failed"
            ? "2.5px solid var(--color-error)"
            : "2.5px solid transparent",
          outlineOffset: execStatus && execStatus !== "pending" ? "3px" : "0px",
          animation: execStatus === "running" ? "pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite" : undefined,
        }}
      >
        {/* Execution status badge */}
        {execStatus === "running" && (
          <div
            style={{
              position: "absolute",
              top: -10,
              right: -10,
              width: 20,
              height: 20,
              borderRadius: "50%",
              background: "var(--color-primary)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 30,
              boxShadow: "0 2px 6px rgba(0,0,0,0.25)",
            }}
          >
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" style={{ animation: "spin 1s linear infinite" }}>
              <circle opacity="0.25" cx="12" cy="12" r="10" stroke="white" strokeWidth="4" />
              <path opacity="0.75" fill="white" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
            </svg>
          </div>
        )}
        {execStatus === "completed" && (
          <div
            style={{
              position: "absolute",
              top: -10,
              right: -10,
              width: 20,
              height: 20,
              borderRadius: "50%",
              background: "#22c55e",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 30,
              boxShadow: "0 2px 6px rgba(0,0,0,0.25)",
            }}
          >
            <Icon name="check" size={12} className="text-white" />
          </div>
        )}
        {execStatus === "failed" && (
          <div
            style={{
              position: "absolute",
              top: -10,
              right: -10,
              width: 20,
              height: 20,
              borderRadius: "50%",
              background: "var(--color-error)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 30,
              boxShadow: "0 2px 6px rgba(0,0,0,0.25)",
            }}
          >
            <Icon name="close" size={12} className="text-white" />
          </div>
        )}
        {/* Saved/Unsaved indicator dot */}
        {canvasNode.type !== "start" && (
          <div
            style={{
              position: "absolute",
              top: 4,
              right: 6,
              width: 8,
              height: 8,
              borderRadius: "50%",
              background: (canvasNode.config as Record<string, unknown>).nodeConfigured
                ? "#22c55e"
                : "#f59e0b",
              border: "1.5px solid var(--color-surface-container-lowest)",
              zIndex: 5,
            }}
            title={(canvasNode.config as Record<string, unknown>).nodeConfigured ? "Saved" : "Unsaved"}
          />
        )}
        {/* Icon strip */}
        <div
          style={{
            width: 44,
            minWidth: 44,
            height: "100%",
            background: config.accentColor,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon name={config.icon} size={22} className="text-white" />
        </div>

        {/* Label area */}
        <div
          style={{
            flex: 1,
            minWidth: 0,
            padding: "4px 10px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
          }}
        >
          <span
            style={{
              fontFamily: "var(--font-body)",
              fontSize: 14,
              fontWeight: 500,
              color: "var(--color-on-surface)",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              lineHeight: 1.3,
            }}
          >
            {canvasNode.label}
          </span>
          <span
            style={{
              fontFamily: "var(--font-label)",
              fontSize: 10,
              color: "var(--color-on-surface-variant)",
              fontWeight: 500,
              lineHeight: 1.3,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {config.typeLabel}
          </span>
        </div>
      </div>
      </div>
    </div>
  );
}

export const PipelineRectNode = memo(PipelineRectNodeComponent);
