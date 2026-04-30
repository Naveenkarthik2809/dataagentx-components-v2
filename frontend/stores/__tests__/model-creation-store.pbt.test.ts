/**
 * Property-Based Tests for Model Creation Store
 *
 * Feature: domain-modeler-layout-redesign
 * Tests the two correctness properties from the design document:
 *   Property 1: Step navigation preserves all wizard data
 *   Property 2: Two-step validation correctness
 */

import { describe, it, expect, beforeEach } from "vitest";
import * as fc from "fast-check";
import { useModelCreationStore } from "@/stores/model-creation-store";
import type {
  CreationEvent,
  ActionStep,
  SubStep,
  TriggerRow,
  RuleCondition,
} from "@/stores/model-creation-store";

// ── Arbitraries ─────────────────────────────────────────────────────────────

/** Arbitrary for a trigger row */
const arbTriggerRow: fc.Arbitrary<TriggerRow> = fc.record({
  id: fc.string({ minLength: 1, maxLength: 20 }),
  entity: fc.string({ maxLength: 30 }),
  field: fc.string({ maxLength: 30 }),
  operator: fc.constantFrom("EQUALS", "NOT_EQUALS", "GREATER_THAN", "LESS_THAN", "CONTAINS"),
  value: fc.string({ maxLength: 50 }),
});

/** Arbitrary for a creation event */
const arbCreationEvent: fc.Arbitrary<CreationEvent> = fc.record({
  id: fc.string({ minLength: 1, maxLength: 20 }),
  name: fc.string({ maxLength: 50 }),
  classification: fc.constantFrom("business", "technical", "compliance", "operational"),
  description: fc.string({ maxLength: 100 }),
  triggers: fc.array(arbTriggerRow, { maxLength: 5 }),
});

/** Arbitrary for a rule condition */
const arbRuleCondition: fc.Arbitrary<RuleCondition> = fc.record({
  id: fc.string({ minLength: 1, maxLength: 20 }),
  entity: fc.string({ maxLength: 30 }),
  field: fc.string({ maxLength: 30 }),
  operator: fc.constantFrom("EQUALS", "NOT_EQUALS", "GREATER_THAN", "LESS_THAN"),
  value: fc.string({ maxLength: 50 }),
});

/** Arbitrary for an action step */
const arbActionStep: fc.Arbitrary<ActionStep> = fc.record({
  id: fc.string({ minLength: 1, maxLength: 20 }),
  type: fc.constantFrom("apply_rule", "update_query", "trigger_event", "execute_python", "call_webhook"),
  icon: fc.constantFrom("rule", "database", "notifications_active", "code", "webhook"),
  label: fc.string({ maxLength: 50 }),
  ruleName: fc.option(fc.string({ maxLength: 30 }), { nil: undefined }),
  ruleConditions: fc.option(fc.array(arbRuleCondition, { maxLength: 3 }), { nil: undefined }),
  query: fc.option(fc.string({ maxLength: 100 }), { nil: undefined }),
  eventName: fc.option(fc.string({ maxLength: 30 }), { nil: undefined }),
  pythonCode: fc.option(fc.string({ maxLength: 100 }), { nil: undefined }),
  webhookUrl: fc.option(fc.string({ maxLength: 50 }), { nil: undefined }),
  webhookMethod: fc.option(fc.constantFrom("GET", "POST", "PUT", "DELETE"), { nil: undefined }),
  webhookAuthType: fc.option(fc.constantFrom("none" as const, "bearer" as const, "basic" as const, "api_key" as const), { nil: undefined }),
  webhookAuthValue: fc.option(fc.string({ maxLength: 30 }), { nil: undefined }),
  webhookHeaders: fc.option(
    fc.array(fc.record({ key: fc.string({ maxLength: 20 }), value: fc.string({ maxLength: 30 }) }), { maxLength: 3 }),
    { nil: undefined },
  ),
  webhookBody: fc.option(fc.string({ maxLength: 100 }), { nil: undefined }),
  webhookTimeout: fc.option(fc.nat({ max: 60000 }), { nil: undefined }),
  webhookRetries: fc.option(fc.nat({ max: 5 }), { nil: undefined }),
});

/** Arbitrary for a sub-step value */
const arbSubStep: fc.Arbitrary<SubStep> = fc.constantFrom("events", "actions");

/** Arbitrary for a set of table IDs */
const arbTableIds: fc.Arbitrary<string[]> = fc.array(
  fc.string({ minLength: 1, maxLength: 20 }),
  { maxLength: 10 },
);

/** Arbitrary for a model name (any string including empty and whitespace) */
const arbModelName: fc.Arbitrary<string> = fc.oneof(
  fc.constant(""),
  fc.constant("   "),
  fc.constant("\t\n"),
  fc.string({ maxLength: 50 }),
);

// ── Helpers ─────────────────────────────────────────────────────────────────

function resetStore() {
  useModelCreationStore.getState().reset();
}

// ── Tests ───────────────────────────────────────────────────────────────────

beforeEach(() => {
  resetStore();
});

describe("Feature: domain-modeler-layout-redesign, Property 1: Step navigation preserves all wizard data", () => {
  /**
   * **Validates: Requirements 5.3**
   *
   * For any model name, set of selected table IDs, list of events, list of actions,
   * and active sub-step value, navigating from Step 1 to Step 2 and back to Step 1
   * SHALL preserve all data fields without loss or mutation.
   */
  it("navigating Step 1 → Step 2 → Step 1 preserves all wizard data", () => {
    fc.assert(
      fc.property(
        arbModelName,
        arbTableIds,
        fc.array(arbCreationEvent, { maxLength: 5 }),
        fc.array(arbActionStep, { maxLength: 5 }),
        arbSubStep,
        (modelName, tableIds, events, actions, subStep) => {
          // Reset store to clean state
          resetStore();
          useModelCreationStore.getState().startCreation();

          const store = useModelCreationStore;

          // Populate store with generated data
          store.getState().setModelName(modelName);

          // Set selected tables
          const uniqueTableIds = [...new Set(tableIds)];
          for (const tid of uniqueTableIds) {
            store.getState().toggleTable(tid);
          }

          // Set events directly via setState (since addEvent generates IDs)
          store.setState({ events });

          // Set actions directly via setState
          store.setState({ actions });

          // Set active sub-step
          store.getState().setActiveSubStep(subStep);

          // Snapshot the state before navigation
          const stateBefore = store.getState();
          const snapshotModelName = stateBefore.modelName;
          const snapshotTableIds = new Set(stateBefore.selectedTableIds);
          const snapshotEvents = JSON.parse(JSON.stringify(stateBefore.events));
          const snapshotActions = JSON.parse(JSON.stringify(stateBefore.actions));
          const snapshotSubStep = stateBefore.activeSubStep;

          // Simulate step navigation: Step 1 → Step 2 → Step 1
          store.getState().setStep(2);
          store.getState().setStep(1);

          // Assert all data is preserved
          const stateAfter = store.getState();

          expect(stateAfter.modelName).toBe(snapshotModelName);
          expect(stateAfter.selectedTableIds).toEqual(snapshotTableIds);
          expect(JSON.parse(JSON.stringify(stateAfter.events))).toEqual(snapshotEvents);
          expect(JSON.parse(JSON.stringify(stateAfter.actions))).toEqual(snapshotActions);
          expect(stateAfter.activeSubStep).toBe(snapshotSubStep);
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe("Feature: domain-modeler-layout-redesign, Property 2: Two-step validation correctness", () => {
  /**
   * **Validates: Requirements 5.6**
   *
   * For any model name string, any set of selected table IDs, any list of events,
   * and any list of actions:
   *   - validateStep(1) returns valid: true iff modelName.trim() is non-empty AND
   *     at least one table is selected (in new mode)
   *   - validateStep(2) returns valid: true iff at least one event exists with a
   *     non-empty name AND at least one action exists
   */
  it("validateStep(1) returns valid iff model name is non-empty (trimmed) and at least one table selected", () => {
    fc.assert(
      fc.property(
        arbModelName,
        arbTableIds,
        (modelName, tableIds) => {
          // Reset and start fresh creation (new mode)
          resetStore();
          useModelCreationStore.getState().startCreation();

          const store = useModelCreationStore;

          // Set model name
          store.getState().setModelName(modelName);

          // Set selected tables
          const uniqueTableIds = [...new Set(tableIds)];
          for (const tid of uniqueTableIds) {
            store.getState().toggleTable(tid);
          }

          const result = store.getState().validateStep(1);

          const hasValidName = modelName.trim().length > 0;
          const hasSelectedTables = uniqueTableIds.length > 0;
          const expectedValid = hasValidName && hasSelectedTables;

          expect(result.valid).toBe(expectedValid);
        },
      ),
      { numRuns: 100 },
    );
  });

  it("validateStep(2) returns valid iff at least one event with non-empty name and at least one action", () => {
    fc.assert(
      fc.property(
        fc.array(arbCreationEvent, { maxLength: 5 }),
        fc.array(arbActionStep, { maxLength: 5 }),
        (events, actions) => {
          // Reset and start fresh creation
          resetStore();
          useModelCreationStore.getState().startCreation();

          const store = useModelCreationStore;

          // Set events and actions directly
          store.setState({ events, actions });

          const result = store.getState().validateStep(2);

          const hasEvents = events.length > 0;
          const allEventsHaveNames = events.every((e) => e.name.trim().length > 0);
          const hasActions = actions.length > 0;
          const expectedValid = hasEvents && allEventsHaveNames && hasActions;

          expect(result.valid).toBe(expectedValid);
        },
      ),
      { numRuns: 100 },
    );
  });
});
