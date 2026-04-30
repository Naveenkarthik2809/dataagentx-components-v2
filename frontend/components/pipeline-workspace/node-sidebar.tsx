"use client";

import { useCallback } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { SourceConnectorPicker } from "./source-connector-picker";
import { TargetConnectorPicker } from "./target-connector-picker";
import { TransformPicker } from "./transform-picker";
import { SemanticModelsPicker } from "./semantic-models-picker";
import { DomainModelsPicker } from "./domain-models-picker";
import { AITransformDrawer } from "./ai-transform-drawer";

// ── Category item definitions ───────────────────────────────────────────────

const prepareItems = [
  { icon: "cleaning_services", label: "DataCleansing" },
  { icon: "shield", label: "DataMasking" },
  { icon: "filter_list", label: "Deduplicate" },
  { icon: "filter_alt", label: "Filter" },
  { icon: "find_replace", label: "FindDuplicates" },
  { icon: "add_box", label: "GenerateRows" },
  { icon: "vertical_align_bottom", label: "Limit" },
  { icon: "edit_note", label: "MultiColumnEdit" },
  { icon: "drive_file_rename_outline", label: "MultiColumnRename" },
  { icon: "sort", label: "OrderBy" },
  { icon: "tag", label: "RecordID" },
  { icon: "code", label: "Reformat" },
];

const joinItems = [
  { icon: "remove", label: "Except" },
  { icon: "filter_none", label: "Intersect" },
  { icon: "merge_type", label: "Join" },
  { icon: "add", label: "Union" },
  { icon: "playlist_add", label: "UnionByName" },
];

const parseItems = [
  { icon: "content_cut", label: "Regex" },
  { icon: "view_column", label: "TextToColumns" },
];

const reportItems = [
  { icon: "email", label: "Email" },
  { icon: "bar_chart", label: "PowerBIWrite" },
  { icon: "auto_graph", label: "TableauWrite" },
  { icon: "monitoring", label: "Visualize" },
];

const customItems = [
  { icon: "call_split", label: "Condition" },
  { icon: "folder_open", label: "Directory" },
  { icon: "dynamic_feed", label: "DynamicInput" },
  { icon: "memory", label: "Macro" },
  { icon: "device_hub", label: "Pipeline" },
  { icon: "api", label: "RestAPI" },
  { icon: "storage", label: "RunStoredProcedure" },
  { icon: "terminal", label: "Script" },
  { icon: "data_object", label: "SQLStatement" },
  { icon: "checklist", label: "ToDo" },
];

// ── NodeItemList component ──────────────────────────────────────────────────

function NodeItemList({ items, iconColor }: { items: Array<{ icon: string; label: string }>; iconColor: string }) {
  const { addNode, closeSidebar } = useWorkspaceStore();

  const handleClick = useCallback(
    (label: string) => {
      addNode("transform", { x: 400 + Math.random() * 200, y: 200 + Math.random() * 200 }, label);
      closeSidebar();
    },
    [addNode, closeSidebar],
  );

  return (
    <div className="flex flex-col py-1">
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          onClick={() => handleClick(item.label)}
          className="flex items-center gap-3 px-4 py-2.5 text-left hover:bg-surface-container-high transition-colors group"
        >
          <Icon name={item.icon} size={20} className={iconColor} />
          <span className="font-body text-sm text-on-surface group-hover:text-primary transition-colors">
            {item.label}
          </span>
        </button>
      ))}
    </div>
  );
}

// ── NodeSidebar ─────────────────────────────────────────────────────────────

export function NodeSidebar() {
  const { sidebarOpen, sidebarTab, closeSidebar } = useWorkspaceStore();

  if (!sidebarOpen || !sidebarTab) return null;

  const tabTitles: Record<string, string> = {
    source: "Source",
    transform: "Transform",
    prepare: "Prepare",
    join: "Join",
    parse: "Parse",
    report: "Report",
    target: "Target",
    "semantic-models": "Semantic Models",
    "domain-models": "Domain Models",
    test: "Test",
    snapshot: "Snapshot",
    custom: "Custom",
    "ai-transform": "AI Transform",
    browse: "Browse",
  };

  const title = tabTitles[sidebarTab] ?? sidebarTab;

  return (
    <div className="w-[480px] border-l border-outline-variant bg-surface-container-lowest flex flex-col shrink-0 overflow-hidden">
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
        {sidebarTab === "semantic-models" && <SemanticModelsPicker />}
        {sidebarTab === "domain-models" && <DomainModelsPicker />}
        {sidebarTab === "prepare" && <NodeItemList items={prepareItems} iconColor="text-purple-600" />}
        {sidebarTab === "join" && <NodeItemList items={joinItems} iconColor="text-purple-600" />}
        {sidebarTab === "parse" && <NodeItemList items={parseItems} iconColor="text-green-600" />}
        {sidebarTab === "report" && <NodeItemList items={reportItems} iconColor="text-orange-600" />}
        {sidebarTab === "custom" && <NodeItemList items={customItems} iconColor="text-pink-600" />}
        {sidebarTab === "ai-transform" && <AITransformDrawer />}
        {(sidebarTab === "test" || sidebarTab === "snapshot" || sidebarTab === "browse") && (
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
