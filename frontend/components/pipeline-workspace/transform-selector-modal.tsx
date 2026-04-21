"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import {
  WorkspaceModal,
  ModalCancelButton,
  ModalPrimaryButton,
} from "./workspace-modal";
import type { TransformSubtype, NodeType } from "@/lib/pipeline-workspace/types";

type OptionKey = TransformSubtype | "virtual-object" | "custom-transformation";

interface TransformOption {
  key: OptionKey;
  label: string;
  icon: string;
  description: string;
  /** Which node type to create — defaults to "transform" */
  nodeType?: NodeType;
}

const transformOptions: TransformOption[] = [
  { key: "deduplication", label: "Deduplication", icon: "filter_list", description: "Remove duplicate rows based on a key column" },
  { key: "type-casting", label: "Type Casting", icon: "swap_horiz", description: "Convert column data types" },
  { key: "null-handling", label: "Null Handling", icon: "block", description: "Replace or drop null values" },
  { key: "data-validation", label: "Data Validation", icon: "verified", description: "Validate data against rules" },
  { key: "standardization", label: "Standardization", icon: "straighten", description: "Normalize and standardize values" },
  { key: "pii-masking", label: "PII Masking", icon: "shield", description: "Mask or hash sensitive data" },
  { key: "filter", label: "Filter", icon: "filter_alt", description: "Filter rows by condition" },
  { key: "join", label: "Join", icon: "merge_type", description: "Join two datasets on a key" },
  { key: "virtual-object", label: "Virtual Object", icon: "layers", description: "Combined data view from multiple sources", nodeType: "virtual-object" },
  { key: "custom-transformation", label: "Custom Transformation", icon: "code", description: "Write custom SQL or Python logic", nodeType: "transform" },
];

export function TransformSelectorModal() {
  const { transformModalOpen, setTransformModalOpen, addNode, nodes } = useWorkspaceStore();
  const [selected, setSelected] = useState<OptionKey | null>(null);

  if (!transformModalOpen) return null;

  const handleAdd = () => {
    if (!selected) return;
    const option = transformOptions.find((t) => t.key === selected);
    if (!option) return;

    const maxY = nodes.length > 0 ? Math.max(...nodes.map((n) => n.position.y)) + 80 : 120;
    const maxX = nodes.length > 0 ? Math.max(...nodes.map((n) => n.position.x + n.width)) + 40 : 360;
    const nodeType: NodeType = option.nodeType ?? "transform";

    addNode(nodeType, { x: Math.min(maxX, 400), y: maxY }, option.label, {
      transformType: nodeType === "transform" ? (selected as TransformSubtype) : undefined,
      transformConfig: {},
    });
    setTransformModalOpen(false);
    setSelected(null);
  };

  return (
    <WorkspaceModal
      open={transformModalOpen}
      onClose={() => setTransformModalOpen(false)}
      title="Select Transform"
      icon="transform"
      iconColor="text-tertiary"
      footer={
        <>
          <ModalCancelButton onClick={() => setTransformModalOpen(false)} />
          <ModalPrimaryButton onClick={handleAdd} disabled={!selected}>
            Add Transform
          </ModalPrimaryButton>
        </>
      }
    >
      {/* Transform grid */}
      <div className="flex-1 overflow-y-auto p-4">
        <div className="grid grid-cols-2 gap-2">
          {transformOptions.map((t) => {
            const isSelected = selected === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setSelected(t.key)}
                className={`flex items-start gap-3 p-3 border text-left transition-colors ${
                  isSelected
                    ? "border-tertiary bg-tertiary-container/20"
                    : "border-outline-variant hover:border-outline hover:bg-surface-container-high"
                }`}
              >
                <Icon name={t.icon} size={20} className={isSelected ? "text-tertiary" : "text-on-surface-variant"} />
                <div className="min-w-0">
                  <span className="font-headline text-sm text-on-surface block">{t.label}</span>
                  <span className="text-xs text-on-surface-variant block mt-0.5">{t.description}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </WorkspaceModal>
  );
}
