/**
 * Forward Sync — Canvas → File Tree
 *
 * Subscribes to useWorkspaceStore changes and propagates canvas mutations
 * (node add, remove, label change, config update) to the file sync store.
 *
 * Uses withSyncLock to prevent reverse propagation (infinite loop prevention).
 *
 * Code generation strategy:
 * - Forward sync uses the LOCAL engine only (no API calls).
 * - The API is called lazily when the user opens the Code tab in the inspector.
 * - On config change, generatedCode is cleared so the Code tab knows to re-fetch.
 */

import { useWorkspaceStore } from "./workspace-store";
import { useFileSyncStore } from "@/stores/file-sync-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { generateAllLanguages } from "./config-code-engine";
import type { CanvasNode, TemplateMode } from "./types";

/**
 * Returns the active tab ID from the pipeline builder store.
 */
function getActiveTabId(): string | null {
  const { tabs } = usePipelineBuilderStore.getState();
  const activeTab = tabs.find((t) => t.isActive);
  return activeTab?.id ?? null;
}

/**
 * Returns the current template mode from the workspace store.
 * Defaults to "sql" if not available.
 */
function getTemplateMode(): TemplateMode {
  const { templateMode } = useWorkspaceStore.getState();
  return templateMode ?? "sql";
}

/**
 * Serializes a node's config to a string for content comparison.
 * Excludes `generatedCode` to prevent infinite loops when code is persisted back.
 */
function serializeConfig(config: CanvasNode["config"]): string {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { generatedCode, ...rest } = config as Record<string, unknown>;
  return JSON.stringify(rest);
}

/**
 * Initializes the forward sync subscription from workspace store to file sync store.
 *
 * Listens for changes to the `nodes` array in the workspace store and detects:
 * - Added nodes (new IDs not present in previous state)
 * - Removed nodes (IDs missing from current state)
 * - Label changes (same ID, different label)
 * - Config changes (same ID, different serialized config)
 *
 * All file sync calls are wrapped in `withSyncLock` to prevent the reverse sync
 * from triggering back.
 *
 * @returns An unsubscribe function to tear down the subscription.
 */
export function initForwardSync(): () => void {
  let previousNodes: CanvasNode[] = useWorkspaceStore.getState().nodes;

  const unsubscribe = useWorkspaceStore.subscribe((state) => {
    const { syncLock, withSyncLock } = useFileSyncStore.getState();

    // Skip if sync lock is active (change came from reverse sync)
    if (syncLock) {
      // Still update previousNodes to keep tracking in sync
      previousNodes = state.nodes;
      return;
    }

    const currentNodes = state.nodes;
    const tabId = getActiveTabId();

    // Cannot sync without an active tab
    if (!tabId) {
      previousNodes = currentNodes;
      return;
    }

    const templateMode = getTemplateMode();

    // Build lookup maps for efficient comparison
    const prevMap = new Map<string, CanvasNode>();
    for (const node of previousNodes) {
      prevMap.set(node.id, node);
    }

    const currMap = new Map<string, CanvasNode>();
    for (const node of currentNodes) {
      currMap.set(node.id, node);
    }

    // Detect added nodes (IDs in current but not in previous)
    const addedNodes: CanvasNode[] = [];
    for (const node of currentNodes) {
      if (!prevMap.has(node.id)) {
        addedNodes.push(node);
      }
    }

    // Detect removed nodes (IDs in previous but not in current)
    const removedNodeIds: string[] = [];
    for (const node of previousNodes) {
      if (!currMap.has(node.id)) {
        removedNodeIds.push(node.id);
      }
    }

    // Detect label changes and config changes (same ID, different values)
    const labelChanges: { nodeId: string; newLabel: string }[] = [];
    const configChanges: { nodeId: string; content: string }[] = [];

    for (const node of currentNodes) {
      const prevNode = prevMap.get(node.id);
      if (!prevNode) continue; // Already handled as added
      if (node.type === "start") continue; // Start nodes produce no files

      if (prevNode.label !== node.label) {
        labelChanges.push({ nodeId: node.id, newLabel: node.label });
      }

      if (serializeConfig(prevNode.config) !== serializeConfig(node.config)) {
        configChanges.push({ nodeId: node.id, content: serializeConfig(node.config) });
      }
    }

    // Only proceed if there are actual changes to propagate
    const hasChanges =
      addedNodes.length > 0 ||
      removedNodeIds.length > 0 ||
      labelChanges.length > 0 ||
      configChanges.length > 0;

    if (hasChanges) {
      withSyncLock(() => {
        const fileSyncState = useFileSyncStore.getState();
        const workspaceState = useWorkspaceStore.getState();
        const selectedCodeLanguage = workspaceState.selectedCodeLanguage;

        // Added nodes — use persisted generatedCode or local engine
        for (const node of addedNodes) {
          if (node.type === "start") continue;
          const languages = node.config.generatedCode ?? generateAllLanguages(node);
          fileSyncState.addNodeFile(tabId, node.id, node.label, templateMode, node.type, node.config);
          fileSyncState.updateNodeFileContent(tabId, node.id, languages[selectedCodeLanguage], languages);
          if (!node.config.generatedCode) {
            workspaceState.updateNodeConfig(node.id, { generatedCode: languages });
          }
        }

        // Removed nodes
        for (const nodeId of removedNodeIds) {
          fileSyncState.removeNodeFile(tabId, nodeId);
        }

        // Label changes
        for (const { nodeId, newLabel } of labelChanges) {
          fileSyncState.renameNodeFile(tabId, nodeId, newLabel, templateMode);
        }

        // Config changes — use local engine, clear cached generatedCode so Code tab re-fetches from API
        for (const { nodeId } of configChanges) {
          const node = currentNodes.find((n) => n.id === nodeId);
          if (!node) continue;
          const languages = generateAllLanguages(node);
          fileSyncState.updateNodeFileContent(tabId, nodeId, languages[selectedCodeLanguage], languages);
          // Clear generatedCode to mark as stale — API will be called when Code tab opens
          workspaceState.updateNodeConfig(nodeId, { generatedCode: undefined });
        }
      });
    }

    // Update previous nodes reference for next comparison
    previousNodes = currentNodes;
  });

  return unsubscribe;
}
