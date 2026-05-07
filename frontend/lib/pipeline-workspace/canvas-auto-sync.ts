/**
 * Canvas Auto-Sync — Debounced subscription that syncs workspace canvas state
 * (nodes/connections) to the pipelineCanvasMap in usePipelineBuilderStore.
 *
 * Listens for changes to `nodes` and `connections` in useWorkspaceStore and
 * debounces saving to `pipelineCanvasMap` by 300ms. The debounce ensures the
 * final state is always persisted even during rapid changes.
 *
 * @module canvas-auto-sync
 */

import { useWorkspaceStore } from "./workspace-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import type { CanvasNode, CanvasConnection } from "./types";

const DEBOUNCE_MS = 300;

/**
 * Initializes the canvas auto-sync subscription.
 *
 * Subscribes to `useWorkspaceStore` and debounces saving the current
 * nodes/connections to `pipelineCanvasMap` in `usePipelineBuilderStore`
 * whenever the canvas state changes.
 *
 * @returns An unsubscribe function to tear down the subscription.
 */
export function initCanvasAutoSync(): () => void {
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let previousNodes: CanvasNode[] = useWorkspaceStore.getState().nodes;
  let previousConnections: CanvasConnection[] = useWorkspaceStore.getState().connections;

  const unsubscribe = useWorkspaceStore.subscribe((state) => {
    const currentNodes = state.nodes;
    const currentConnections = state.connections;

    // Only trigger debounce if nodes or connections reference changed
    if (currentNodes === previousNodes && currentConnections === previousConnections) {
      return;
    }

    previousNodes = currentNodes;
    previousConnections = currentConnections;

    // Clear any pending debounce so only the latest state is persisted
    if (debounceTimer !== null) {
      clearTimeout(debounceTimer);
    }

    debounceTimer = setTimeout(() => {
      debounceTimer = null;

      const builderState = usePipelineBuilderStore.getState();
      const activeTab = builderState.tabs.find((t) => t.isActive);
      if (!activeTab) return;

      const canvasKey = activeTab.pipelineId || activeTab.id;

      usePipelineBuilderStore.setState((s) => ({
        pipelineCanvasMap: {
          ...s.pipelineCanvasMap,
          [canvasKey]: {
            nodes: currentNodes,
            connections: currentConnections,
          },
        },
      }));
    }, DEBOUNCE_MS);
  });

  // Return cleanup function that also clears any pending timer
  return () => {
    if (debounceTimer !== null) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    unsubscribe();
  };
}
