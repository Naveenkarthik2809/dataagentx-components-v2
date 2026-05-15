"use client";

import { useState } from "react";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import {
  WorkspaceModal,
  ModalCancelButton,
  ModalPrimaryButton,
} from "./workspace-modal";
import {
  DatabaseTreeBrowser,
  SelectedTablePreview,
  type SelectedTableInfo,
} from "./database-tree-browser";

export function TargetSelectorModal() {
  const { targetModalOpen, setTargetModalOpen, addNode, nodes } =
    useWorkspaceStore();
  const [selectedTable, setSelectedTable] = useState<SelectedTableInfo | null>(
    null,
  );

  const handleAddTarget = () => {
    if (!selectedTable) return;
    const maxX =
      nodes.length > 0
        ? Math.max(...nodes.map((n) => n.position.x + n.width)) + 60
        : 800;
    const avgY =
      nodes.length > 0
        ? nodes.reduce((sum, n) => sum + n.position.y, 0) / nodes.length
        : 180;
    addNode("model", { x: maxX, y: avgY }, selectedTable.table.name, {
      database: selectedTable.db,
      schema: selectedTable.schema,
      table: selectedTable.table.name,
      materialization: "table",
      targetSchema: selectedTable.schema as
        | "raw"
        | "staging"
        | "intermediate"
        | "marts",
    });
    setTargetModalOpen(false);
    setSelectedTable(null);
  };

  return (
    <WorkspaceModal
      open={targetModalOpen}
      onClose={() => setTargetModalOpen(false)}
      title="Select Target Table"
      icon="cloud_upload"
      iconColor="text-secondary"
      footer={
        <>
          <ModalCancelButton onClick={() => setTargetModalOpen(false)} />
          <ModalPrimaryButton
            onClick={handleAddTarget}
            disabled={!selectedTable}
          >
            Add Target
          </ModalPrimaryButton>
        </>
      }
    >
      <DatabaseTreeBrowser
        connectorType=""
        authConfig={{}}
        selectedTable={selectedTable}
        onSelectTable={setSelectedTable}
        accentColor="secondary"
      />
      {selectedTable && <SelectedTablePreview selectedTable={selectedTable} />}
    </WorkspaceModal>
  );
}
