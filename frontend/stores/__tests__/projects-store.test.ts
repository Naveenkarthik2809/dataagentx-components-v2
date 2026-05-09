import { describe, it, expect, beforeEach } from "vitest";
import { useProjectsStore } from "@/stores/projects-store";
import { projects as seedProjects } from "@/lib/mock/generators";

beforeEach(() => {
  useProjectsStore.getState().reset();
});

describe("useProjectsStore", () => {
  it("initializes with seed data and default state", () => {
    const state = useProjectsStore.getState();
    expect(state.data).toHaveLength(seedProjects.length);
    expect(state.loading).toBe(false);
    expect(state.error).toBeNull();
    expect(state.selectedItem).toBeNull();
    expect(state.filters).toEqual({ status: "all", owner: "all", environment: "all" });
    expect(state.searchQuery).toBe("");
    expect(state.sortBy).toBe("lastUpdated");
    expect(state.page).toBe(1);
    expect(state.pageSize).toBe(10);
    expect(state.activeTab).toBe("overview");
    expect(state.drawerItem).toBeNull();
  });

  it("setFilter() updates the specified filter and resets page to 1", () => {
    useProjectsStore.getState().setPage(3);
    useProjectsStore.getState().setFilter("status", "Active");
    const state = useProjectsStore.getState();
    expect(state.filters.status).toBe("Active");
    expect(state.page).toBe(1);
  });

  it("setSearchQuery() updates searchQuery and resets page to 1", () => {
    useProjectsStore.getState().setPage(2);
    useProjectsStore.getState().setSearchQuery("healthcare");
    const state = useProjectsStore.getState();
    expect(state.searchQuery).toBe("healthcare");
    expect(state.page).toBe(1);
  });

  it("setSortBy() updates sortBy", () => {
    useProjectsStore.getState().setSortBy("nameAsc");
    expect(useProjectsStore.getState().sortBy).toBe("nameAsc");
  });

  it("setPage() updates page", () => {
    useProjectsStore.getState().setPage(5);
    expect(useProjectsStore.getState().page).toBe(5);
  });

  it("setPageSize() updates pageSize and resets page to 1", () => {
    useProjectsStore.getState().setPage(3);
    useProjectsStore.getState().setPageSize(25);
    const state = useProjectsStore.getState();
    expect(state.pageSize).toBe(25);
    expect(state.page).toBe(1);
  });

  it("setActiveTab() updates activeTab", () => {
    useProjectsStore.getState().setActiveTab("pipelines");
    expect(useProjectsStore.getState().activeTab).toBe("pipelines");
  });

  it("openDrawer() sets drawerItem", () => {
    const item = { type: "agent" as const, id: "a1", name: "Test Agent", data: {} };
    useProjectsStore.getState().openDrawer(item);
    expect(useProjectsStore.getState().drawerItem).toEqual(item);
  });

  it("closeDrawer() clears drawerItem", () => {
    const item = { type: "agent" as const, id: "a1", name: "Test Agent", data: {} };
    useProjectsStore.getState().openDrawer(item);
    useProjectsStore.getState().closeDrawer();
    expect(useProjectsStore.getState().drawerItem).toBeNull();
  });

  it("setSelected() updates selectedItem", () => {
    const project = useProjectsStore.getState().data[0];
    useProjectsStore.getState().setSelected(project);
    expect(useProjectsStore.getState().selectedItem).toEqual(project);
  });

  it("archiveProject() sets project status to Archived", async () => {
    const project = useProjectsStore.getState().data[0];
    await useProjectsStore.getState().archiveProject(project.id);
    const updated = useProjectsStore.getState().data.find((d) => d.id === project.id);
    expect(updated?.status).toBe("Archived");
    expect(useProjectsStore.getState().loading).toBe(false);
  });

  it("remove() removes a project from data", async () => {
    const project = useProjectsStore.getState().data[0];
    const initialLength = useProjectsStore.getState().data.length;
    await useProjectsStore.getState().remove(project.id);
    expect(useProjectsStore.getState().data).toHaveLength(initialLength - 1);
    expect(useProjectsStore.getState().data.find((d) => d.id === project.id)).toBeUndefined();
  });

  it("remove() clears selectedItem if it matches the removed id", async () => {
    const project = useProjectsStore.getState().data[0];
    useProjectsStore.getState().setSelected(project);
    await useProjectsStore.getState().remove(project.id);
    expect(useProjectsStore.getState().selectedItem).toBeNull();
  });

  it("reset() restores initial state", () => {
    useProjectsStore.getState().setFilter("status", "Active");
    useProjectsStore.getState().setSearchQuery("test");
    useProjectsStore.getState().setSortBy("nameAsc");
    useProjectsStore.getState().setPage(3);
    useProjectsStore.getState().setActiveTab("settings");

    useProjectsStore.getState().reset();

    const state = useProjectsStore.getState();
    expect(state.filters).toEqual({ status: "all", owner: "all", environment: "all" });
    expect(state.searchQuery).toBe("");
    expect(state.sortBy).toBe("lastUpdated");
    expect(state.page).toBe(1);
    expect(state.activeTab).toBe("overview");
    expect(state.data).toHaveLength(seedProjects.length);
  });
});
