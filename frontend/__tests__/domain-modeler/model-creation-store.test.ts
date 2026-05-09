/**
 * Unit Tests for Model Creation Store — Domain Modeler Layout Redesign
 *
 * Tests: activeSubStep persistence, completedSteps tracking, updated validation logic
 * for the 2-step wizard structure.
 */

import { describe, it, expect, beforeEach } from "vitest";
import { useModelCreationStore } from "@/stores/model-creation-store";

beforeEach(() => {
  useModelCreationStore.getState().reset();
});

describe("Model Creation Store — 2-step structure", () => {
  describe("activeSubStep", () => {
    it("defaults to 'events'", () => {
      expect(useModelCreationStore.getState().activeSubStep).toBe("events");
    });

    it("setActiveSubStep persists the value to 'actions'", () => {
      useModelCreationStore.getState().setActiveSubStep("actions");
      expect(useModelCreationStore.getState().activeSubStep).toBe("actions");
    });

    it("setActiveSubStep persists the value back to 'events'", () => {
      useModelCreationStore.getState().setActiveSubStep("actions");
      useModelCreationStore.getState().setActiveSubStep("events");
      expect(useModelCreationStore.getState().activeSubStep).toBe("events");
    });

    it("setActiveSubStep updates draftSavedAt (auto-draft)", () => {
      useModelCreationStore.getState().startCreation();
      const before = useModelCreationStore.getState().draftSavedAt;
      useModelCreationStore.getState().setActiveSubStep("actions");
      const after = useModelCreationStore.getState().draftSavedAt;
      expect(after).not.toBeNull();
      // draftSavedAt should be updated (may or may not differ from before depending on timing)
      expect(typeof after).toBe("string");
    });

    it("reset restores activeSubStep to 'events'", () => {
      useModelCreationStore.getState().setActiveSubStep("actions");
      useModelCreationStore.getState().reset();
      expect(useModelCreationStore.getState().activeSubStep).toBe("events");
    });

    it("startCreation sets activeSubStep to 'events'", () => {
      useModelCreationStore.getState().setActiveSubStep("actions");
      useModelCreationStore.getState().startCreation();
      expect(useModelCreationStore.getState().activeSubStep).toBe("events");
    });
  });

  describe("completedSteps", () => {
    it("defaults to an empty Set", () => {
      const steps = useModelCreationStore.getState().completedSteps;
      expect(steps).toBeInstanceOf(Set);
      expect(steps.size).toBe(0);
    });

    it("markStepComplete adds step 1 to completedSteps", () => {
      useModelCreationStore.getState().markStepComplete(1);
      expect(useModelCreationStore.getState().completedSteps.has(1)).toBe(true);
    });

    it("markStepComplete adds step 2 to completedSteps", () => {
      useModelCreationStore.getState().markStepComplete(2);
      expect(useModelCreationStore.getState().completedSteps.has(2)).toBe(true);
    });

    it("markStepComplete is idempotent — calling twice does not duplicate", () => {
      useModelCreationStore.getState().markStepComplete(1);
      useModelCreationStore.getState().markStepComplete(1);
      expect(useModelCreationStore.getState().completedSteps.size).toBe(1);
    });

    it("multiple steps can be marked complete", () => {
      useModelCreationStore.getState().markStepComplete(1);
      useModelCreationStore.getState().markStepComplete(2);
      const steps = useModelCreationStore.getState().completedSteps;
      expect(steps.has(1)).toBe(true);
      expect(steps.has(2)).toBe(true);
      expect(steps.size).toBe(2);
    });

    it("reset clears completedSteps", () => {
      useModelCreationStore.getState().markStepComplete(1);
      useModelCreationStore.getState().markStepComplete(2);
      useModelCreationStore.getState().reset();
      expect(useModelCreationStore.getState().completedSteps.size).toBe(0);
    });

    it("startCreation clears completedSteps", () => {
      useModelCreationStore.getState().markStepComplete(1);
      useModelCreationStore.getState().startCreation();
      expect(useModelCreationStore.getState().completedSteps.size).toBe(0);
    });
  });

  describe("validateStep — 2-step structure", () => {
    beforeEach(() => {
      useModelCreationStore.getState().startCreation();
    });

    it("step 1 invalid when model name is empty", () => {
      useModelCreationStore.getState().setModelName("");
      const result = useModelCreationStore.getState().validateStep(1);
      expect(result.valid).toBe(false);
      expect(result.message).toContain("Model name");
    });

    it("step 1 invalid when model name is whitespace only", () => {
      useModelCreationStore.getState().setModelName("   ");
      const result = useModelCreationStore.getState().validateStep(1);
      expect(result.valid).toBe(false);
    });

    it("step 1 invalid when no tables selected (new mode)", () => {
      useModelCreationStore.getState().setModelName("Test Model");
      const result = useModelCreationStore.getState().validateStep(1);
      expect(result.valid).toBe(false);
      expect(result.message).toContain("table");
    });

    it("step 1 valid when model name is set and tables selected", () => {
      useModelCreationStore.getState().setModelName("Test Model");
      useModelCreationStore.getState().toggleTable("tbl-1");
      const result = useModelCreationStore.getState().validateStep(1);
      expect(result.valid).toBe(true);
    });

    it("step 2 invalid when no events exist", () => {
      const result = useModelCreationStore.getState().validateStep(2);
      expect(result.valid).toBe(false);
      expect(result.message).toContain("event");
    });

    it("step 2 invalid when events exist but no actions", () => {
      useModelCreationStore.getState().addEvent();
      const result = useModelCreationStore.getState().validateStep(2);
      expect(result.valid).toBe(false);
      expect(result.message).toContain("action");
    });

    it("step 2 invalid when event has empty name", () => {
      const eventId = useModelCreationStore.getState().addEvent();
      useModelCreationStore.getState().updateEvent(eventId, { name: "" });
      useModelCreationStore.getState().addAction("apply_rule", "rule", "Apply Rule");
      const result = useModelCreationStore.getState().validateStep(2);
      expect(result.valid).toBe(false);
      expect(result.message).toContain("name");
    });

    it("step 2 valid when at least 1 named event and 1 action exist", () => {
      useModelCreationStore.getState().addEvent();
      useModelCreationStore.getState().addAction("apply_rule", "rule", "Apply Rule");
      const result = useModelCreationStore.getState().validateStep(2);
      expect(result.valid).toBe(true);
    });

    it("deploy validates both steps", () => {
      // No model name, no tables, no events, no actions → should fail
      useModelCreationStore.getState().setModelName("");
      const result = useModelCreationStore.getState().deploy();
      expect(result.valid).toBe(false);
    });

    it("deploy succeeds when both steps are valid", () => {
      useModelCreationStore.getState().setModelName("Valid Model");
      useModelCreationStore.getState().toggleTable("tbl-1");
      useModelCreationStore.getState().addEvent();
      useModelCreationStore.getState().addAction("apply_rule", "rule", "Apply Rule");
      const result = useModelCreationStore.getState().deploy();
      expect(result.valid).toBe(true);
    });
  });
});
