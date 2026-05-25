/**
 * Forward Sync — Canvas → File Tree
 *
 * Subscribes to useWorkspaceStore changes and propagates canvas mutations
 * (node add, remove, label change, config update) to the file sync store.
 *
 * Uses withSyncLock to prevent reverse propagation (infinite loop prevention).
 */

import { useWorkspaceStore } from "./workspace-store";
import { useFileSyncStore } from "@/stores/file-sync-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { generateCodeFromApi } from "@/lib/api/code-generation";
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
        // All config changes in nodesToGenerate — ensure stale generatedCode doesn't block regeneration
        // (generatedCode is persisted but should be refreshed when config changes)
      }
    }

    // Only proceed if there are actual changes to propagate
    const hasChanges =
      addedNodes.length > 0 ||
      removedNodeIds.length > 0 ||
      labelChanges.length > 0 ||
      configChanges.length > 0;

    if (hasChanges) {
      // Generate code for nodes that need it, then apply sync in lock
      // Nodes that already have persisted generatedCode (e.g., restored from draft) skip API call
      const nodesToGenerate = [
        ...addedNodes.filter((n) => n.type !== "start" && !n.config.generatedCode),
        ...configChanges.map(({ nodeId }) => currentNodes.find((n) => n.id === nodeId)).filter(Boolean) as CanvasNode[],
      ];

      // Kick off async code generation (API-first, local fallback on error OR empty response)
      const generateForNodes = async () => {
        const languageMaps = await Promise.all(
          nodesToGenerate.map((node) =>
            generateCodeFromApi(node)
              .then((langs) => {
                // If API returned empty code for all languages, fall back to local engine
                const hasCode = langs.sql || langs.python || langs.yaml || langs.snowsql;
                return hasCode ? langs : generateAllLanguages(node);
              })
              .catch(() => generateAllLanguages(node)),
          ),
        );
        const langByNodeId = new Map<string, ReturnType<typeof generateAllLanguages>>();
        nodesToGenerate.forEach((node, i) => {
          langByNodeId.set(node.id, languageMaps[i]);
        });

        withSyncLock(() => {
          const fileSyncState = useFileSyncStore.getState();
          const workspaceState = useWorkspaceStore.getState();
          const selectedCodeLanguage = workspaceState.selectedCodeLanguage;

          for (const node of addedNodes) {
            if (node.type === "start") continue;
            // Use persisted generatedCode if available, otherwise use freshly generated
            const languages = node.config.generatedCode
              ?? langByNodeId.get(node.id)
              ?? generateAllLanguages(node);
            fileSyncState.addNodeFile(tabId, node.id, node.label, templateMode, node.type, node.config);
            fileSyncState.updateNodeFileContent(tabId, node.id, languages[selectedCodeLanguage], languages);
            // Persist generated code in node state so it survives navigation
            if (!node.config.generatedCode) {
              workspaceState.updateNodeConfig(node.id, { generatedCode: languages });
            }
          }

          for (const nodeId of removedNodeIds) {
            fileSyncState.removeNodeFile(tabId, nodeId);
          }

          for (const { nodeId, newLabel } of labelChanges) {
            fileSyncState.renameNodeFile(tabId, nodeId, newLabel, templateMode);
          }

          for (const { nodeId } of configChanges) {
            const node = currentNodes.find((n) => n.id === nodeId);
            if (!node) continue;
            const languages = langByNodeId.get(nodeId) ?? generateAllLanguages(node);
            fileSyncState.updateNodeFileContent(tabId, nodeId, languages[selectedCodeLanguage], languages);
            // Persist generated code in node state so it survives navigation
            workspaceState.updateNodeConfig(nodeId, { generatedCode: languages });
          }
        });
      };

      generateForNodes();
    }

    // Update previous nodes reference for next comparison
    previousNodes = currentNodes;
  });

  return unsubscribe;
}
