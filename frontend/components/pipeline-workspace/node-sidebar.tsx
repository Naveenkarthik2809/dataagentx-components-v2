"use client";

import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { SourceConnectorPicker } from "./source-connector-picker";
import { TargetConnectorPicker } from "./target-connector-picker";
import { TransformPicker } from "./transform-picker";
import { SemanticModelsPicker } from "./semantic-models-picker";

export function NodeSidebar() {
  const { sidebarOpen, sidebarTab, closeSidebar } = useWorkspaceStore();

  if (!sidebarOpen || !sidebarTab) return null;

  const tabTitles: Record<string, string> = {
    source: "Source",
    transform: "Transform",
    target: "Target",
    "semantic-models": "Semantic Models",
    test: "Test",
    snapshot: "Snapshot",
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
