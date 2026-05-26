"use client";

import { Icon } from "@/components/ui/icon";
import { StatusBadge } from "@/components/ui/status-badge";
import type { StatusType } from "@/components/ui/status-badge";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { mockSemanticModels } from "@/lib/pipeline-workspace/mock/pipeline-builder-mock";

const statusMap: Record<string, StatusType> = {
  ACTIVE: "healthy",
  DRAFT: "pending",
};

export function SemanticModelsPicker() {
  const { addNode, closeSidebar, nodes } = useWorkspaceStore();

  const handleAddSource = (model: (typeof mockSemanticModels)[number]) => {
    const maxY = nodes.length > 0 ? Math.max(...nodes.map((n) => n.position.y)) : 40;
    addNode("source-table", { x: 80, y: maxY + 80 }, model.name, {
      description: model.name,
    });
    closeSidebar();
  };

  const handleAddTarget = (model: (typeof mockSemanticModels)[number]) => {
    const maxX =
      nodes.length > 0
        ? Math.max(...nodes.map((n) => n.position.x + n.width)) + 40
        : 1240;
    const midY =
      nodes.length > 0
        ? Math.round(
            nodes.reduce((sum, n) => sum + n.position.y, 0) / nodes.length,
          )
        : 180;

    addNode("model", { x: maxX, y: midY }, model.name, {
      nodeMode: "input-only",
      materialization: "table",
      targetSchema: "marts",
      description: model.name,
      tags: [model.version, model.status.toLowerCase()],
    });
    closeSidebar();
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto p-4 space-y-2">
        {mockSemanticModels.map((model) => (
          <div
            key={model.id}
            className="border border-outline-variant/50 p-3 flex flex-col gap-2 hover:bg-surface-container-high transition-colors"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="font-headline text-sm text-on-surface block">
                  {model.name}
                </span>
                <span className="text-xs text-on-surface-variant block mt-0.5">
                  {model.version}
                </span>
              </div>
              <StatusBadge status={statusMap[model.status] ?? "pending"} label={model.status} />
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs text-on-surface-variant flex items-center gap-1">
                <Icon name="view_in_ar" size={14} className="text-on-surface-variant" />
                {model.entityCount} entities
              </span>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => handleAddSource(model)}
                  className="px-3 py-1.5 text-xs font-medium border border-primary text-primary hover:bg-primary/10 transition-colors"
                >
                  Add as Source
                </button>
                <button
                  type="button"
                  onClick={() => handleAddTarget(model)}
                  className="px-3 py-1.5 text-xs font-medium bg-primary text-on-primary hover:bg-primary/90 transition-colors"
                >
                  Add as Target
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
