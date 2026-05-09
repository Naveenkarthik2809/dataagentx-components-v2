"use client";

import { useCallback } from "react";
import { Icon } from "@/components/ui/icon";
import { useProjectNavigatorStore } from "@/stores/project-navigator-store";
import type {
  NavigatorPipeline,
  NavigatorPipelineNode,
  NavigatorAgent,
  NavigatorAIModel,
  NavigatorSemanticModel,
  NavigatorDataSource,
} from "@/lib/mock/generators/project-navigator";

// ── Status badge color mapping ──────────────────────────────────────────────

type NavigatorStatus = "ACTIVE" | "DRAFT" | "DEPRECATED" | "INACTIVE" | "ERROR";

const STATUS_COLOR_MAP: Record<NavigatorStatus, string> = {
  ACTIVE: "text-tertiary",
  DRAFT: "text-amber-500",
  DEPRECATED: "text-on-surface-variant",
  INACTIVE: "text-on-surface-variant",
  ERROR: "text-error",
};

function NavigatorStatusBadge({ status }: { status: NavigatorStatus }) {
  const colorClass = STATUS_COLOR_MAP[status] ?? "text-on-surface-variant";
  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest ${colorClass}`}
    >
      {status}
    </span>
  );
}

// ── Child node type label ───────────────────────────────────────────────────

function getChildNodeLabel(node: NavigatorPipelineNode): string {
  switch (node.type) {
    case "source-table":
      return `${node.name} — SOURCE TABLE`;
    case "transform":
      return `${node.name} — ${(node.subtype ?? node.name).toUpperCase()}`;
    case "model":
      return `${node.name} — TARGET TABLE`;
    default:
      return node.name;
  }
}

// ── Resource type union ─────────────────────────────────────────────────────

export type NavigatorResourceType =
  | "pipeline"
  | "agent"
  | "ai-model"
  | "semantic-model"
  | "data-source";

export type NavigatorItemData =
  | { type: "pipeline"; item: NavigatorPipeline }
  | { type: "agent"; item: NavigatorAgent }
  | { type: "ai-model"; item: NavigatorAIModel }
  | { type: "semantic-model"; item: NavigatorSemanticModel }
  | { type: "data-source"; item: NavigatorDataSource };

export interface ProjectNavigatorItemProps {
  data: NavigatorItemData;
  onNavigate: (type: NavigatorResourceType, id: string, nodeId?: string) => void;
}

// ── Pipeline child node row ─────────────────────────────────────────────────

function PipelineChildNode({
  node,
  onNavigate,
  pipelineId,
}: {
  node: NavigatorPipelineNode;
  onNavigate: (type: NavigatorResourceType, id: string, nodeId?: string) => void;
  pipelineId: string;
}) {
  const handleClick = useCallback(() => {
    onNavigate("pipeline", pipelineId, node.id);
  }, [onNavigate, pipelineId, node.id]);

  return (
    <button
      type="button"
      onClick={handleClick}
      className="flex w-full items-center gap-2 py-1 pl-8 pr-2 text-left text-sm text-on-surface-variant hover:bg-surface-dim transition-colors"
    >
      <Icon name="subdirectory_arrow_right" size={14} className="text-on-surface-variant shrink-0" />
      <span className="truncate">{getChildNodeLabel(node)}</span>
    </button>
  );
}

// ── Main component ──────────────────────────────────────────────────────────

export function ProjectNavigatorItem({ data, onNavigate }: ProjectNavigatorItemProps) {
  const { type, item } = data;

  if (type === "pipeline") {
    return <PipelineItem pipeline={item} onNavigate={onNavigate} />;
  }

  return (
    <SimpleItem data={data} onNavigate={onNavigate} />
  );
}

// ── Pipeline item (expandable) ──────────────────────────────────────────────

function PipelineItem({
  pipeline,
  onNavigate,
}: {
  pipeline: NavigatorPipeline;
  onNavigate: (type: NavigatorResourceType, id: string, nodeId?: string) => void;
}) {
  const expandedPipelineId = useProjectNavigatorStore((s) => s.expandedPipelineId);
  const setExpandedPipeline = useProjectNavigatorStore((s) => s.setExpandedPipeline);
  const isExpanded = expandedPipelineId === pipeline.id;

  const handleToggle = useCallback(() => {
    setExpandedPipeline(isExpanded ? null : pipeline.id);
  }, [setExpandedPipeline, isExpanded, pipeline.id]);

  const handleNavigate = useCallback(() => {
    onNavigate("pipeline", pipeline.id);
  }, [onNavigate, pipeline.id]);

  return (
    <li className="list-none">
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={handleToggle}
          className="flex items-center justify-center w-6 h-6 shrink-0 text-on-surface-variant hover:text-on-surface transition-colors"
          aria-label={isExpanded ? "Collapse pipeline" : "Expand pipeline"}
        >
          <Icon name={isExpanded ? "expand_more" : "chevron_right"} size={16} />
        </button>
        <button
          type="button"
          onClick={handleNavigate}
          className="flex flex-1 items-center gap-2 py-1.5 pr-2 text-left text-sm text-on-surface hover:bg-surface-dim transition-colors min-w-0"
        >
          <span className="truncate font-medium">{pipeline.name}</span>
          <NavigatorStatusBadge status={pipeline.status} />
        </button>
      </div>
      {isExpanded && pipeline.childNodes.length > 0 && (
        <ul className="pb-1">
          {pipeline.childNodes.map((node) => (
            <li key={node.id}>
              <PipelineChildNode
                node={node}
                onNavigate={onNavigate}
                pipelineId={pipeline.id}
              />
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

// ── Simple item (agent, AI model, semantic model, data source) ──────────────

function SimpleItem({
  data,
  onNavigate,
}: {
  data: NavigatorItemData;
  onNavigate: (type: NavigatorResourceType, id: string, nodeId?: string) => void;
}) {
  const { type, item } = data;

  const handleClick = useCallback(() => {
    onNavigate(type, item.id);
  }, [onNavigate, type, item.id]);

  const status = "status" in item ? (item.status as NavigatorStatus) : null;
  const metadata = getMetadata(data);

  return (
    <li className="list-none">
      <button
        type="button"
        onClick={handleClick}
        className="flex w-full items-center gap-2 py-1.5 pl-7 pr-2 text-left text-sm text-on-surface hover:bg-surface-dim transition-colors min-w-0"
      >
        <span className="truncate">{item.name}</span>
        {metadata && (
          <span className="shrink-0 text-on-surface-variant text-xs">{metadata}</span>
        )}
        {status && <NavigatorStatusBadge status={status} />}
      </button>
    </li>
  );
}

// ── Metadata helper ─────────────────────────────────────────────────────────

function getMetadata(data: NavigatorItemData): string | null {
  switch (data.type) {
    case "semantic-model":
      return data.item.version;
    case "data-source":
      return data.item.type;
    default:
      return null;
  }
}
