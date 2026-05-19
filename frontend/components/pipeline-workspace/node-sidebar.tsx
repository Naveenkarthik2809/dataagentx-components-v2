"use client";

import { useState, useCallback } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { SourceTargetPicker } from "./source-target-picker";
import { SourceConnectorPicker } from "./source-connector-picker";
import { TargetConnectorPicker } from "./target-connector-picker";
import { TransformPicker } from "./transform-picker";
import { SemanticModelsPicker } from "./semantic-models-picker";
import { DomainModelsPicker } from "./domain-models-picker";
import { AITransformDrawer } from "./ai-transform-drawer";
import { SchemaBrowserPanel } from "./schema-browser-panel";
import { VariablePanel } from "@/components/pipelines/variable-panel";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";

// ── Category item definitions (with descriptions for grid cards) ────────────

interface CategoryItem {
  icon: string;
  label: string;
  description: string;
}

const prepareItems: CategoryItem[] = [
  { icon: "cleaning_services", label: "DataCleansing", description: "Clean and standardize data values" },
  { icon: "shield", label: "DataMasking", description: "Mask sensitive data fields" },
  { icon: "filter_list", label: "Deduplicate", description: "Remove duplicate rows" },
  { icon: "filter_alt", label: "Filter", description: "Filter rows by condition" },
  { icon: "find_replace", label: "FindDuplicates", description: "Identify duplicate records" },
  { icon: "add_box", label: "GenerateRows", description: "Generate synthetic rows" },
  { icon: "vertical_align_bottom", label: "Limit", description: "Limit output row count" },
  { icon: "edit_note", label: "MultiColumnEdit", description: "Edit multiple columns at once" },
  { icon: "drive_file_rename_outline", label: "MultiColumnRename", description: "Rename multiple columns" },
  { icon: "sort", label: "OrderBy", description: "Sort rows by column" },
  { icon: "tag", label: "RecordID", description: "Add a unique record identifier" },
  { icon: "code", label: "Reformat", description: "Reformat column values" },
];

const joinItems: CategoryItem[] = [
  { icon: "remove", label: "Except", description: "Rows in first but not second" },
  { icon: "filter_none", label: "Intersect", description: "Rows common to both sets" },
  { icon: "merge_type", label: "Join", description: "Join two datasets on a key" },
  { icon: "add", label: "Union", description: "Combine rows from two sets" },
  { icon: "playlist_add", label: "UnionByName", description: "Union matching column names" },
  { icon: "content_cut", label: "Regex", description: "Extract values with regex" },
  { icon: "view_column", label: "TextToColumns", description: "Split text into columns" },
];

const logicItems: CategoryItem[] = [
  { icon: "radio_button_checked", label: "And", description: "Waits for all inputs to complete before continuing" },
  { icon: "error", label: "End Failure", description: "Mark the pipeline as failed, even if successful" },
  { icon: "check_circle", label: "End Success", description: "Mark the pipeline as succeeded, even if parts failed" },
  { icon: "folder_open", label: "File Iterator", description: "Loop over matching files in a remote file system" },
  { icon: "repeat", label: "Fixed Iterator", description: "Loop over rows of fixed data values" },
  { icon: "grid_view", label: "State Table Iterator", description: "Loop over values of a state table sequence" },
  { icon: "share", label: "If", description: "Evaluate a true/false expression and direct flow accordingly" },
  { icon: "loop", label: "Loop Iterator", description: "Run a component multiple times, iterating a variable" },
  { icon: "play_circle", label: "Or", description: "Wait for any one input to complete before continuing" },
  { icon: "replay", label: "Retry", description: "Repeatedly run a connected component until it succeeds" },
  { icon: "play_arrow", label: "Start", description: "The starting point for an orchestration pipeline" },
  { icon: "table_rows", label: "Table Iterator", description: "Run a component on each row of data" },
];

const rulesItems: CategoryItem[] = [
  { icon: "rule", label: "ValidationRule", description: "Validate data against rules" },
  { icon: "checklist_rtl", label: "BusinessRule", description: "Apply business logic rules" },
  { icon: "filter_alt", label: "QualityCheck", description: "Run data quality checks" },
  { icon: "gavel", label: "ComplianceRule", description: "Enforce compliance policies" },
  { icon: "schema", label: "SchemaValidation", description: "Validate against a schema" },
  { icon: "error_outline", label: "ErrorHandler", description: "Handle rule violations" },
];

const reportItems: CategoryItem[] = [
  { icon: "email", label: "Email", description: "Send data via email" },
  { icon: "bar_chart", label: "PowerBIWrite", description: "Write to Power BI dataset" },
  { icon: "auto_graph", label: "TableauWrite", description: "Write to Tableau server" },
  { icon: "monitoring", label: "Visualize", description: "Create inline visualizations" },
];

const customItems: CategoryItem[] = [
  { icon: "call_split", label: "Condition", description: "Branch flow by condition" },
  { icon: "folder_open", label: "Directory", description: "Read from a directory" },
  { icon: "dynamic_feed", label: "DynamicInput", description: "Dynamic input source" },
  { icon: "memory", label: "Macro", description: "Reusable macro logic" },
  { icon: "device_hub", label: "Pipeline", description: "Embed a sub-pipeline" },
  { icon: "api", label: "RestAPI", description: "Call an external REST API" },
  { icon: "storage", label: "RunStoredProcedure", description: "Execute a stored procedure" },
  { icon: "terminal", label: "Script", description: "Run a custom script" },
  { icon: "data_object", label: "SQLStatement", description: "Execute raw SQL" },
  { icon: "checklist", label: "ToDo", description: "Add a task placeholder" },
];

// ── NodeCardGrid component — 2-column grid with icon + label + description ──

function NodeCardGrid({
  items,
  iconColor,
}: {
  items: CategoryItem[];
  iconColor: string;
}) {
  const { addNode, closeSidebar } = useWorkspaceStore();

  const handleClick = useCallback(
    (label: string) => {
      addNode(
        "transform",
        { x: 400 + Math.random() * 200, y: 200 + Math.random() * 200 },
        label,
      );
      closeSidebar();
    },
    [addNode, closeSidebar],
  );

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto p-4">
        <div className="grid grid-cols-2 gap-2">
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => handleClick(item.label)}
              className="flex items-start gap-3 p-3 border border-outline-variant text-left transition-colors hover:border-outline hover:bg-surface-container-high"
            >
              <Icon
                name={item.icon}
                size={20}
                className={`${iconColor} shrink-0 mt-0.5`}
              />
              <div className="min-w-0">
                <span className="font-headline text-sm text-on-surface block">
                  {item.label}
                </span>
                <span className="text-xs text-on-surface-variant block mt-0.5">
                  {item.description}
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Resize constraints ──────────────────────────────────────────────────────

const NODE_SIDEBAR_MIN_WIDTH = 360;
const NODE_SIDEBAR_MAX_WIDTH = 600;

// ── NodeSidebar ─────────────────────────────────────────────────────────────

export function NodeSidebar() {
  const { sidebarOpen, sidebarTab, closeSidebar } = useWorkspaceStore();
  const [sidebarWidth, setSidebarWidth] = useState(480);

  const handleResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = sidebarWidth;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const delta = startX - moveEvent.clientX;
      const newWidth = Math.min(NODE_SIDEBAR_MAX_WIDTH, Math.max(NODE_SIDEBAR_MIN_WIDTH, startWidth + delta));
      setSidebarWidth(newWidth);
    };

    const handleMouseUp = () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
  }, [sidebarWidth]);

  if (!sidebarOpen || !sidebarTab) return null;

  const tabTitles: Record<string, string> = {
    source: "Source",
    transform: "Transform",
    prepare: "Prepare",
    join: "Join / Parse",
    logic: "Logic",
    rules: "Rules",
    report: "Report",
    target: "Target",
    "source-target": "Source / Target",
    "semantic-models": "Semantic Models",
    "domain-models": "Domain Models",
    test: "Test",
    snapshot: "Snapshot",
    custom: "Custom",
    "ai-transform": "AI Transform",
    browse: "Browse",
    schemas: "Schema Browser",
    variables: "Pipeline Variables",
  };

  const title = tabTitles[sidebarTab] ?? sidebarTab;

  return (
    <div className="border-l border-outline-variant bg-surface-container-lowest flex flex-col shrink-0 overflow-hidden relative" style={{ width: `${sidebarWidth}px` }}>
      {/* Resize handle — left edge */}
      <div
        className="absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-blue-400/40 active:bg-blue-500/50 z-10"
        onMouseDown={handleResizeStart}
      />
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-outline-variant">
        <span className="font-headline text-[length:var(--text-title-sm)] text-on-surface uppercase tracking-widest">
          {title}
        </span>
        <button
          type="button"
          onClick={closeSidebar}
          className="p-1 hover:bg-surface-container-high transition-colors"
          aria-label="Close sidebar"
        >
          <Icon name="close" size={16} />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden">
        {sidebarTab === "source" && <SourceConnectorPicker />}
        {sidebarTab === "transform" && <TransformPicker />}
        {sidebarTab === "target" && <TargetConnectorPicker />}
        {sidebarTab === "source-target" && <SourceTargetPicker />}
        {sidebarTab === "semantic-models" && <SemanticModelsPicker />}
        {sidebarTab === "domain-models" && <DomainModelsPicker />}
        {sidebarTab === "prepare" && (
          <NodeCardGrid items={prepareItems} iconColor="text-purple-600" />
        )}
        {sidebarTab === "join" && (
          <NodeCardGrid items={joinItems} iconColor="text-purple-600" />
        )}
        {sidebarTab === "logic" && (
          <NodeCardGrid items={logicItems} iconColor="text-blue-600" />
        )}
        {sidebarTab === "rules" && (
          <NodeCardGrid items={rulesItems} iconColor="text-amber-600" />
        )}
        {sidebarTab === "report" && (
          <NodeCardGrid items={reportItems} iconColor="text-orange-600" />
        )}
        {sidebarTab === "custom" && (
          <NodeCardGrid items={customItems} iconColor="text-pink-600" />
        )}
        {sidebarTab === "ai-transform" && <AITransformDrawer />}
        {sidebarTab === "schemas" && <SchemaBrowserPanel />}
        {sidebarTab === "variables" && <VariablesPanelWrapper />}
        {(sidebarTab === "test" ||
          sidebarTab === "snapshot" ||
          sidebarTab === "browse") && (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-on-surface-variant">
            <Icon name="construction" size={48} className="opacity-40" />
            <span className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest">
              Coming Soon
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Variables Panel Wrapper ─────────────────────────────────────────────────

/**
 * Wraps the VariablePanel with the current pipeline project's ID.
 * Resolves projectId from the pipeline builder store.
 */
function VariablesPanelWrapper() {
  const currentPipelineId = usePipelineBuilderStore((s) => s.currentPipelineId);
  const pipelines = usePipelineBuilderStore((s) => s.pipelines);
  const currentPipeline = pipelines.find((p) => p.id === currentPipelineId);
  const projectId = currentPipeline?.pipelineProjectId ?? null;

  if (!projectId) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-16 text-on-surface-variant">
        <Icon name="info" size={48} className="opacity-40" />
        <span className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-center px-4">
          No project linked. Create a pipeline project first.
        </span>
      </div>
    );
  }

  return (
    <div className="p-4">
      <VariablePanel projectId={projectId} />
    </div>
  );
}
