/**
 * Unit tests for tab management in usePipelineBuilderStore.
 * Covers: addTab, closeTab, switchTab, reorderTabs
 */

import { describe, it, expect, beforeEach } from "vitest";
import { usePipelineBuilderStore } from "../pipeline-builder-store";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";

function resetStores() {
  usePipelineBuilderStore.setState({
    tabs: [
      {
        id: "tab-1",
        label: "Untitled Pipeline",
        pipelineId: null,
        pipelineType: "orchestration",
        isActive: true,
        isDirty: false,
      },
    ],
    pipelineCanvasMap: {},
  });
  useWorkspaceStore.setState({
    nodes: [],
    connections: [],
    pipelineName: "Untitled Pipeline",
  });
}

describe("usePipelineBuilderStore — Tab Management", () => {
  beforeEach(() => {
    resetStores();
  });

  describe("initial state", () => {
    it("should have one default tab that is active", () => {
      const { tabs } = usePipelineBuilderStore.getState();
      expect(tabs).toHaveLength(1);
      expect(tabs[0].id).toBe("tab-1");
      expect(tabs[0].label).toBe("Untitled Pipeline");
      expect(tabs[0].pipelineId).toBeNull();
      expect(tabs[0].isActive).toBe(true);
      expect(tabs[0].isDirty).toBe(false);
    });
  });

  describe("addTab", () => {
    it("should append a new tab and set it as active", () => {
      usePipelineBuilderStore.getState().addTab();
      const { tabs } = usePipelineBuilderStore.getState();

      expect(tabs).toHaveLength(2);
      expect(tabs[0].isActive).toBe(false);
      expect(tabs[1].isActive).toBe(true);
      expect(tabs[1].label).toBe("Untitled Pipeline");
      expect(tabs[1].pipelineId).toBeNull();
    });

    it("should save current tab's canvas state before switching", () => {
      // Set some nodes on the canvas for the current tab
      useWorkspaceStore.setState({
        nodes: [{ id: "n1", type: "start", label: "Start", position: { x: 0, y: 0 }, width: 180, height: 48, selected: false, config: {} }],
        connections: [],
      });

      usePipelineBuilderStore.getState().addTab();
      const { pipelineCanvasMap } = usePipelineBuilderStore.getState();

      // The first tab's canvas state should be saved using its id (since pipelineId is null)
      expect(pipelineCanvasMap["tab-1"]).toBeDefined();
      expect(pipelineCanvasMap["tab-1"].nodes).toHaveLength(1);
    });

    it("should load empty canvas for the new tab", () => {
      useWorkspaceStore.setState({
        nodes: [{ id: "n1", type: "start", label: "Start", position: { x: 0, y: 0 }, width: 180, height: 48, selected: false, config: {} }],
        connections: [],
      });

      usePipelineBuilderStore.getState().addTab();
      const ws = useWorkspaceStore.getState();

      expect(ws.nodes).toHaveLength(0);
      expect(ws.connections).toHaveLength(0);
    });
  });

  describe("closeTab", () => {
    it("should create a new default tab when closing the last tab", () => {
      usePipelineBuilderStore.getState().closeTab("tab-1");
      const { tabs } = usePipelineBuilderStore.getState();

      expect(tabs).toHaveLength(1);
      expect(tabs[0].isActive).toBe(true);
      expect(tabs[0].label).toBe("Untitled Pipeline");
      expect(tabs[0].id).not.toBe("tab-1"); // new tab has a different id
    });

    it("should activate the adjacent tab when closing the active tab", () => {
      // Add two more tabs
      usePipelineBuilderStore.getState().addTab();
      usePipelineBuilderStore.getState().addTab();
      const { tabs } = usePipelineBuilderStore.getState();

      // The last tab (index 2) is active
      expect(tabs[2].isActive).toBe(true);
      const activeTabId = tabs[2].id;

      usePipelineBuilderStore.getState().closeTab(activeTabId);
      const updated = usePipelineBuilderStore.getState().tabs;

      expect(updated).toHaveLength(2);
      // The last remaining tab should be active
      expect(updated[updated.length - 1].isActive).toBe(true);
    });

    it("should not change active tab when closing an inactive tab", () => {
      usePipelineBuilderStore.getState().addTab();
      const { tabs } = usePipelineBuilderStore.getState();

      // tab-1 is inactive, the new tab is active
      const inactiveTabId = tabs[0].id;
      const activeTabId = tabs[1].id;

      usePipelineBuilderStore.getState().closeTab(inactiveTabId);
      const updated = usePipelineBuilderStore.getState().tabs;

      expect(updated).toHaveLength(1);
      expect(updated[0].id).toBe(activeTabId);
      expect(updated[0].isActive).toBe(true);
    });
  });

  describe("switchTab", () => {
    it("should save current canvas state and load target tab's canvas state", () => {
      // Set up canvas for tab-1
      useWorkspaceStore.setState({
        nodes: [{ id: "n1", type: "start", label: "Start", position: { x: 10, y: 20 }, width: 180, height: 48, selected: false, config: {} }],
        connections: [],
      });

      // Add a second tab (saves tab-1's state, loads empty canvas)
      usePipelineBuilderStore.getState().addTab();
      const { tabs } = usePipelineBuilderStore.getState();
      const secondTabId = tabs[1].id;

      // Put some nodes on the second tab's canvas
      useWorkspaceStore.setState({
        nodes: [{ id: "n2", type: "transform", label: "Transform", position: { x: 50, y: 60 }, width: 180, height: 48, selected: false, config: {} }],
        connections: [],
      });

      // Switch back to tab-1
      usePipelineBuilderStore.getState().switchTab("tab-1");

      // Canvas should now have tab-1's nodes
      const ws = useWorkspaceStore.getState();
      expect(ws.nodes).toHaveLength(1);
      expect(ws.nodes[0].id).toBe("n1");

      // Second tab's state should be preserved in the map
      const { pipelineCanvasMap } = usePipelineBuilderStore.getState();
      expect(pipelineCanvasMap[secondTabId]).toBeDefined();
      expect(pipelineCanvasMap[secondTabId].nodes[0].id).toBe("n2");
    });

    it("should not do anything when switching to the already active tab", () => {
      const before = usePipelineBuilderStore.getState().tabs;
      usePipelineBuilderStore.getState().switchTab("tab-1");
      const after = usePipelineBuilderStore.getState().tabs;

      expect(before).toEqual(after);
    });

    it("should not do anything when switching to a non-existent tab", () => {
      const before = usePipelineBuilderStore.getState().tabs;
      usePipelineBuilderStore.getState().switchTab("non-existent");
      const after = usePipelineBuilderStore.getState().tabs;

      expect(before).toEqual(after);
    });
  });

  describe("reorderTabs", () => {
    it("should reorder tabs without changing the active tab", () => {
      // Add two more tabs so we have 3
      usePipelineBuilderStore.getState().addTab();
      usePipelineBuilderStore.getState().addTab();

      const { tabs } = usePipelineBuilderStore.getState();
      const originalIds = tabs.map((t) => t.id);
      const activeTab = tabs.find((t) => t.isActive)!;

      // Move first tab to last position
      usePipelineBuilderStore.getState().reorderTabs(0, 2);
      const reordered = usePipelineBuilderStore.getState().tabs;

      // The active tab should still be active
      const stillActive = reordered.find((t) => t.isActive)!;
      expect(stillActive.id).toBe(activeTab.id);

      // Order should have changed
      expect(reordered[0].id).toBe(originalIds[1]);
      expect(reordered[1].id).toBe(originalIds[2]);
      expect(reordered[2].id).toBe(originalIds[0]);
    });
  });
});
