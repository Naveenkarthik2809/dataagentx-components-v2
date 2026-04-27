import { describe, it, expect, beforeEach } from "vitest";
import { useProjectNavigatorStore } from "@/stores/project-navigator-store";

const DEFAULT_GROUPS = new Set([
  "pipelines",
  "agents",
  "ai-models",
  "semantic-models",
  "data-sources",
]);

beforeEach(() => {
  useProjectNavigatorStore.getState().reset();
});

describe("useProjectNavigatorStore", () => {
  it("starts closed with all groups expanded", () => {
    const state = useProjectNavigatorStore.getState();
    expect(state.isOpen).toBe(false);
    expect(state.searchQuery).toBe("");
    expect(state.expandedGroups).toEqual(DEFAULT_GROUPS);
    expect(state.highlightedItemId).toBeNull();
    expect(state.expandedPipelineId).toBeNull();
  });

  it("open() sets isOpen to true", () => {
    useProjectNavigatorStore.getState().open();
    expect(useProjectNavigatorStore.getState().isOpen).toBe(true);
  });

  it("close() sets isOpen to false but preserves expandedGroups and highlightedItemId", () => {
    const store = useProjectNavigatorStore.getState();
    store.open();
    store.toggleGroup("pipelines"); // collapse pipelines
    store.setHighlightedItem("item-1");
    store.close();

    const state = useProjectNavigatorStore.getState();
    expect(state.isOpen).toBe(false);
    expect(state.highlightedItemId).toBe("item-1");
    expect(state.expandedGroups.has("pipelines")).toBe(false);
  });

  it("toggle() flips isOpen", () => {
    expect(useProjectNavigatorStore.getState().isOpen).toBe(false);
    useProjectNavigatorStore.getState().toggle();
    expect(useProjectNavigatorStore.getState().isOpen).toBe(true);
    useProjectNavigatorStore.getState().toggle();
    expect(useProjectNavigatorStore.getState().isOpen).toBe(false);
  });

  it("setSearchQuery() updates searchQuery", () => {
    useProjectNavigatorStore.getState().setSearchQuery("test query");
    expect(useProjectNavigatorStore.getState().searchQuery).toBe("test query");
  });

  it("toggleGroup() removes group if present, adds if absent", () => {
    const store = useProjectNavigatorStore.getState();
    expect(store.expandedGroups.has("pipelines")).toBe(true);

    useProjectNavigatorStore.getState().toggleGroup("pipelines");
    expect(useProjectNavigatorStore.getState().expandedGroups.has("pipelines")).toBe(false);

    useProjectNavigatorStore.getState().toggleGroup("pipelines");
    expect(useProjectNavigatorStore.getState().expandedGroups.has("pipelines")).toBe(true);
  });

  it("setHighlightedItem() updates highlightedItemId", () => {
    useProjectNavigatorStore.getState().setHighlightedItem("node-42");
    expect(useProjectNavigatorStore.getState().highlightedItemId).toBe("node-42");

    useProjectNavigatorStore.getState().setHighlightedItem(null);
    expect(useProjectNavigatorStore.getState().highlightedItemId).toBeNull();
  });

  it("setExpandedPipeline() updates expandedPipelineId", () => {
    useProjectNavigatorStore.getState().setExpandedPipeline("pl-1");
    expect(useProjectNavigatorStore.getState().expandedPipelineId).toBe("pl-1");

    useProjectNavigatorStore.getState().setExpandedPipeline(null);
    expect(useProjectNavigatorStore.getState().expandedPipelineId).toBeNull();
  });

  it("reset() restores initial state", () => {
    const store = useProjectNavigatorStore.getState();
    store.open();
    store.setSearchQuery("hello");
    store.toggleGroup("agents");
    store.setHighlightedItem("x");
    store.setExpandedPipeline("pl-5");

    useProjectNavigatorStore.getState().reset();

    const state = useProjectNavigatorStore.getState();
    expect(state.isOpen).toBe(false);
    expect(state.searchQuery).toBe("");
    expect(state.expandedGroups).toEqual(DEFAULT_GROUPS);
    expect(state.highlightedItemId).toBeNull();
    expect(state.expandedPipelineId).toBeNull();
  });
});
