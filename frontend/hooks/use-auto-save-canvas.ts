"use client";

/**
 * Auto-Save Canvas Hook — Debounced (2s) auto-save of canvas state to backend.
 *
 * Subscribes to workspace-store node/connection changes, serializes the current
 * canvas into a PipelineDraft, and calls pipelines-store.saveDrafts(id, drafts).
 *
 * Shows a "✓ Saved" indicator on success, error toast on failure.
 *
 * Requirements: 8.1, 8.2
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { usePipelinesStore } from "@/stores/pipelines-store";
import type { PipelineDraft, CanvasNode, CanvasConnection } from "@/lib/pipeline-workspace/types";

// ── Constants ───────────────────────────────────────────────────────────────

const AUTO_SAVE_DELAY_MS = 2000;
const SAVED_INDICATOR_DURATION_MS = 3000;

// ── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Serialize current canvas nodes and connections into a PipelineDraft.
 */
function serializeCanvasToDraft(
  nodes: CanvasNode[],
  connections: CanvasConnection[],
): PipelineDraft {
  return {
    id: `draft-${Date.now()}`,
    name: "Auto-save",
    nodes,
    connections,
    savedAt: new Date().toISOString(),
    nodeCount: nodes.length,
    connectionCount: connections.length,
    status: "draft",
  };
}

// ── Hook ────────────────────────────────────────────────────────────────────

export interface AutoSaveStatus {
  /** Whether the last save was successful (shows "✓ Saved" indicator) */
  saved: boolean;
  /** Whether a save is currently in progress */
  saving: boolean;
}

export function useAutoSaveCanvas(): AutoSaveStatus {
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);

  // ── Save function ─────────────────────────────────────────────────────────

  const performSave = useCallback(async () => {
    const pipelineId = usePipelineBuilderStore.getState().currentPipelineId;
    if (!pipelineId) return;

    const { nodes, connections } = useWorkspaceStore.getState();

    // Don't save empty canvases (no meaningful state to persist)
    if (nodes.length === 0) return;

    const draft = serializeCanvasToDraft(nodes, connections);

    if (isMountedRef.current) setSaving(true);

    try {
      await usePipelinesStore.getState().saveDrafts(pipelineId, [draft]);

      // Check if saveDrafts set an error on the store
      const storeError = usePipelinesStore.getState().error;
      if (storeError) {
        toast.error("Failed to auto-save canvas");
        if (isMountedRef.current) setSaving(false);
        return;
      }

      if (isMountedRef.current) {
        setSaving(false);
        setSaved(true);

        // Clear "saved" indicator after a duration
        if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
        savedTimerRef.current = setTimeout(() => {
          if (isMountedRef.current) setSaved(false);
        }, SAVED_INDICATOR_DURATION_MS);
      }
    } catch {
      if (isMountedRef.current) setSaving(false);
      toast.error("Failed to auto-save canvas");
    }
  }, []);

  // ── Subscribe to workspace-store changes ──────────────────────────────────

  useEffect(() => {
    isMountedRef.current = true;

    const unsubscribe = useWorkspaceStore.subscribe((state, prevState) => {
      // Only trigger auto-save on meaningful canvas changes
      const nodesChanged = state.nodes !== prevState.nodes;
      const connectionsChanged = state.connections !== prevState.connections;

      if (!nodesChanged && !connectionsChanged) return;

      // Don't auto-save if no pipeline is open
      const pipelineId = usePipelineBuilderStore.getState().currentPipelineId;
      if (!pipelineId) return;

      // Debounce the save
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        performSave();
      }, AUTO_SAVE_DELAY_MS);
    });

    return () => {
      isMountedRef.current = false;
      unsubscribe();
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    };
  }, [performSave]);

  return { saved, saving };
}
