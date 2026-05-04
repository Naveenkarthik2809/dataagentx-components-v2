import { describe, it, expect, beforeEach } from "vitest";
import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";
import type { MappedEntity } from "@/lib/semantic-architect/types";

// Reset store before each test
beforeEach(() => {
  useSemanticArchitectStore.setState(useSemanticArchitectStore.getInitialState());
});

describe("addMappedEntity", () => {
  /**
   * Validates: Requirements 4.5
   */
  it("defaults enabled to true when not provided", () => {
    const newEntity: Omit<MappedEntity, "id"> = {
      businessName: "Test Entity",
      dataType: "string",
      entityType: "dimension",
      sqlExpression: "",
      governanceTags: [],
      retentionPolicy: "",
      accessLevel: "",
      sourceColumns: [],
      enabled: true,
    };

    // Remove `enabled` to simulate caller not providing it
    const { enabled: _, ...entityWithoutEnabled } = newEntity;
    useSemanticArchitectStore.getState().addMappedEntity(entityWithoutEnabled as Omit<MappedEntity, "id">);

    const entities = useSemanticArchitectStore.getState().mappedEntities;
    const added = entities[entities.length - 1];

    expect(added.enabled).toBe(true);
    expect(added.businessName).toBe("Test Entity");
  });

  it("preserves an explicit enabled value of false", () => {
    const newEntity: Omit<MappedEntity, "id"> = {
      businessName: "Disabled Entity",
      dataType: "integer",
      entityType: "measure",
      sqlExpression: "SELECT 1",
      governanceTags: [],
      retentionPolicy: "",
      accessLevel: "",
      sourceColumns: [],
      enabled: false,
    };

    useSemanticArchitectStore.getState().addMappedEntity(newEntity);

    const entities = useSemanticArchitectStore.getState().mappedEntities;
    const added = entities[entities.length - 1];

    expect(added.enabled).toBe(false);
  });
});

describe("toggleMappedEntityEnabled", () => {
  /**
   * Validates: Requirements 4.6
   */
  it("flips enabled from true to false", () => {
    // Get an entity from the initial mock data (all should have enabled: true)
    const entities = useSemanticArchitectStore.getState().mappedEntities;
    const entity = entities[0];
    expect(entity.enabled).toBe(true);

    useSemanticArchitectStore.getState().toggleMappedEntityEnabled(entity.id);

    const updated = useSemanticArchitectStore
      .getState()
      .mappedEntities.find((e) => e.id === entity.id)!;
    expect(updated.enabled).toBe(false);
  });

  it("flips enabled from false back to true", () => {
    const entities = useSemanticArchitectStore.getState().mappedEntities;
    const entity = entities[0];

    // Toggle to false first
    useSemanticArchitectStore.getState().toggleMappedEntityEnabled(entity.id);
    expect(
      useSemanticArchitectStore.getState().mappedEntities.find((e) => e.id === entity.id)!.enabled,
    ).toBe(false);

    // Toggle back to true
    useSemanticArchitectStore.getState().toggleMappedEntityEnabled(entity.id);
    expect(
      useSemanticArchitectStore.getState().mappedEntities.find((e) => e.id === entity.id)!.enabled,
    ).toBe(true);
  });

  it("does not affect other entities when toggling", () => {
    const entities = useSemanticArchitectStore.getState().mappedEntities;
    expect(entities.length).toBeGreaterThan(1);

    const targetEntity = entities[0];
    const otherEntity = entities[1];
    const otherEnabledBefore = otherEntity.enabled;

    useSemanticArchitectStore.getState().toggleMappedEntityEnabled(targetEntity.id);

    const otherAfter = useSemanticArchitectStore
      .getState()
      .mappedEntities.find((e) => e.id === otherEntity.id)!;
    expect(otherAfter.enabled).toBe(otherEnabledBefore);
  });
});
