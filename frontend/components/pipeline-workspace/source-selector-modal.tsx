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

export function SourceSelectorModal() {
  const { sourceModalOpen, setSourceModalOpen, addNode, nodes } =
    useWorkspaceStore();
  const [selectedTable, setSelectedTable] = useState<SelectedTableInfo | null>(
    null,
  );

  const handleAddSource = () => {
    if (!selectedTable) return;
    const maxY =
      nodes.length > 0
        ? Math.max(...nodes.map((n) => n.position.y)) + 80
        : 120;
    addNode("source-table", { x: 80, y: maxY }, selectedTable.table.name, {
      database: selectedTable.db,
      schema: selectedTable.schema,
      table: selectedTable.table.name,
      columns: selectedTable.table.columns,
    });
    setSourceModalOpen(false);
    setSelectedTable(null);
  };

  return (
    <WorkspaceModal
      open={sourceModalOpen}
      onClose={() => setSourceModalOpen(false)}
      title="Select Source Table"
      icon="database"
      iconColor="text-primary"
      footer={
        <>
          <ModalCancelButton onClick={() => setSourceModalOpen(false)} />
          <ModalPrimaryButton
            onClick={handleAddSource}
            disabled={!selectedTable}
          >
            Add Source
          </ModalPrimaryButton>
        </>
      }
    >
      <DatabaseTreeBrowser
        connectorType=""
        authConfig={{}}
        selectedTable={selectedTable}
        onSelectTable={setSelectedTable}
        accentColor="primary"
      />
      {selectedTable && <SelectedTablePreview selectedTable={selectedTable} />}
    </WorkspaceModal>
  );
}
