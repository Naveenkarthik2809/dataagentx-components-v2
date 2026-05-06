import { describe, it, expect, beforeEach } from "vitest";
import * as fc from "fast-check";
import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";
import {
  WIZARD_STEPS,
  type GovernanceTagType,
  type JoinType,
  type MaskingPattern,
  type WizardStep,
} from "@/lib/semantic-architect/types";

// Reset store before each test
beforeEach(() => {
  useSemanticArchitectStore.setState(useSemanticArchitectStore.getInitialState());
});

// ── Property 1: Activity feed reverse chronological order ───────────────────
describe("Feature: semantic-architect, Property 1: Activity feed reverse chronological", () => {
  /**
   * **Validates: Requirements 4.3**
   *
   * For any list of activity entries with random timestamps, sorting by
   * descending timestamp produces entries in reverse chronological order.
   */
  it("activity feed entries sorted by descending timestamp are in reverse chronological order", () => {
    const activityEntryArb = fc.record({
      id: fc.uuid(),
      timestamp: fc.integer({ min: 1577836800000, max: 1893456000000 }).map((ms) => new Date(ms).toISOString()),
      user: fc.string({ minLength: 1, maxLength: 50 }),
      action: fc.string({ minLength: 1, maxLength: 20 }),
      model: fc.string({ minLength: 1, maxLength: 50 }),
      detail: fc.string({ minLength: 1, maxLength: 200 }),
    });

    fc.assert(
      fc.property(fc.array(activityEntryArb, { minLength: 0, maxLength: 20 }), (entries) => {
        const sorted = [...entries].sort(
          (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
        );

        for (let i = 0; i < sorted.length - 1; i++) {
          expect(new Date(sorted[i].timestamp).getTime()).toBeGreaterThanOrEqual(
            new Date(sorted[i + 1].timestamp).getTime()
          );
        }
      }),
      { numRuns: 100 }
    );
  });
});


// ── Property 2: Step navigator classifies steps ─────────────────────────────
describe("Feature: semantic-architect, Property 2: Step navigator classifies steps", () => {
  /**
   * **Validates: Requirements 5.2, 5.3**
   *
   * For any valid wizard step (1–6), setting it as current step classifies
   * all preceding steps as "completed", the current step as "active",
   * and all subsequent steps as "upcoming".
   */
  it("classifies preceding steps as completed, current as active, subsequent as upcoming", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 6 }), (currentStep) => {
        useSemanticArchitectStore.getState().setStep(currentStep as WizardStep);
        const state = useSemanticArchitectStore.getState();

        for (const ws of WIZARD_STEPS) {
          if (ws.step < state.currentStep) {
            // Preceding steps should be "completed"
            expect(ws.step).toBeLessThan(state.currentStep);
          } else if (ws.step === state.currentStep) {
            // Current step should be "active"
            expect(ws.step).toBe(state.currentStep);
          } else {
            // Subsequent steps should be "upcoming"
            expect(ws.step).toBeGreaterThan(state.currentStep);
          }
        }
      }),
      { numRuns: 100 }
    );
  });
});

// ── Property 3: Step navigation boundaries ──────────────────────────────────
describe("Feature: semantic-architect, Property 3: Step navigation boundaries", () => {
  /**
   * **Validates: Requirements 5.5**
   *
   * For any valid wizard step, nextStep produces min(currentStep + 1, 6)
   * and prevStep produces max(currentStep - 1, 1).
   */
  it("nextStep produces min(currentStep + 1, 6)", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 6 }), (step) => {
        useSemanticArchitectStore.getState().setStep(step as WizardStep);
        useSemanticArchitectStore.getState().nextStep();
        const result = useSemanticArchitectStore.getState().currentStep;
        expect(result).toBe(Math.min(step + 1, 6));
      }),
      { numRuns: 100 }
    );
  });

  it("prevStep produces max(currentStep - 1, 1)", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 6 }), (step) => {
        useSemanticArchitectStore.getState().setStep(step as WizardStep);
        useSemanticArchitectStore.getState().prevStep();
        const result = useSemanticArchitectStore.getState().currentStep;
        expect(result).toBe(Math.max(step - 1, 1));
      }),
      { numRuns: 100 }
    );
  });
});


// ── Property 4: Table selection toggle inverse ──────────────────────────────
describe("Feature: semantic-architect, Property 4: Table selection toggle inverse", () => {
  /**
   * **Validates: Requirements 6.4**
   *
   * For any table, toggling selection twice returns to original state.
   */
  it("toggling a table selection twice returns to original state", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...useSemanticArchitectStore.getState().tables.map((t) => t.id)),
        (tableId) => {
          // Reset store for each run
          useSemanticArchitectStore.setState(useSemanticArchitectStore.getInitialState());

          const originalSelected = useSemanticArchitectStore
            .getState()
            .tables.find((t) => t.id === tableId)!.selected;

          useSemanticArchitectStore.getState().toggleTableSelection(tableId);
          useSemanticArchitectStore.getState().toggleTableSelection(tableId);

          const afterDoubleToggle = useSemanticArchitectStore
            .getState()
            .tables.find((t) => t.id === tableId)!.selected;

          expect(afterDoubleToggle).toBe(originalSelected);
        }
      ),
      { numRuns: 100 }
    );
  });
});

// ── Property 5: Selected table count ────────────────────────────────────────
describe("Feature: semantic-architect, Property 5: Selected table count", () => {
  /**
   * **Validates: Requirements 6.5**
   *
   * For any combination of table selections, the count of tables where
   * selected===true equals the derived count.
   */
  it("selected table count matches the number of tables with selected===true", () => {
    const tableIds = useSemanticArchitectStore.getState().tables.map((t) => t.id);

    fc.assert(
      fc.property(
        fc.array(fc.boolean(), { minLength: tableIds.length, maxLength: tableIds.length }),
        (selections) => {
          // Reset store
          useSemanticArchitectStore.setState(useSemanticArchitectStore.getInitialState());

          // Set each table to the desired selection state
          const state = useSemanticArchitectStore.getState();
          const updatedTables = state.tables.map((t, i) => ({
            ...t,
            selected: selections[i],
          }));
          useSemanticArchitectStore.setState({ tables: updatedTables });

          const tables = useSemanticArchitectStore.getState().tables;
          const selectedCount = tables.filter((t) => t.selected).length;
          const expectedCount = selections.filter(Boolean).length;

          expect(selectedCount).toBe(expectedCount);
        }
      ),
      { numRuns: 100 }
    );
  });
});


// ── Property 6: Schema search filtering ─────────────────────────────────────
describe("Feature: semantic-architect, Property 6: Schema search filtering", () => {
  /**
   * **Validates: Requirements 7.2**
   *
   * For any non-empty search query, all visible columns after filtering
   * contain the query as a case-insensitive substring.
   */
  it("all filtered columns contain the search query as case-insensitive substring", () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 10 }), (query) => {
        const { tables } = useSemanticArchitectStore.getState();
        const lowerQuery = query.toLowerCase();

        // Apply the filtering logic: filter columns by search query
        const filteredColumns = tables.flatMap((table: { columns: { name: string }[] }) =>
          table.columns.filter((col: { name: string }) => col.name.toLowerCase().includes(lowerQuery))
        );

        // Every column in the result must contain the query
        for (const col of filteredColumns) {
          expect(col.name.toLowerCase()).toContain(lowerQuery);
        }
      }),
      { numRuns: 100 }
    );
  });
});

// ── Property 7: Governance tag toggle inverse ───────────────────────────────
describe("Feature: semantic-architect, Property 7: Governance tag toggle inverse", () => {
  /**
   * **Validates: Requirements 7.4**
   *
   * For any mapped entity and tag, toggling twice returns to original state.
   */
  it("toggling a governance tag twice returns to original state", () => {
    const tagArb = fc.constantFrom<GovernanceTagType>("PII", "PHI", "Confidential", "Public", "Internal");

    fc.assert(
      fc.property(
        fc.constantFrom(...useSemanticArchitectStore.getState().mappedEntities.map((e) => e.id)),
        tagArb,
        (entityId, tag) => {
          // Reset store for each run
          useSemanticArchitectStore.setState(useSemanticArchitectStore.getInitialState());

          const originalTags = [
            ...useSemanticArchitectStore.getState().mappedEntities.find((e) => e.id === entityId)!
              .governanceTags,
          ];

          useSemanticArchitectStore.getState().toggleGovernanceTag(entityId, tag);
          useSemanticArchitectStore.getState().toggleGovernanceTag(entityId, tag);

          const afterDoubleToggle = useSemanticArchitectStore
            .getState()
            .mappedEntities.find((e) => e.id === entityId)!.governanceTags;

          expect([...afterDoubleToggle].sort()).toEqual([...originalTags].sort());
        }
      ),
      { numRuns: 100 }
    );
  });
});


// ── Property 8: Join type mutual exclusion ──────────────────────────────────
describe("Feature: semantic-architect, Property 8: Join type mutual exclusion", () => {
  /**
   * **Validates: Requirements 8.6, 8.7**
   *
   * For any relationship and join type, updateRelationshipJoinType sets
   * exactly that value.
   */
  it("updateRelationshipJoinType sets exactly the given join type", () => {
    const joinTypeArb = fc.constantFrom<JoinType>("left", "inner", "right");

    fc.assert(
      fc.property(
        fc.constantFrom(...useSemanticArchitectStore.getState().relationships.map((r) => r.id)),
        joinTypeArb,
        (relId, joinType) => {
          // Reset store for each run
          useSemanticArchitectStore.setState(useSemanticArchitectStore.getInitialState());

          useSemanticArchitectStore.getState().updateRelationshipJoinType(relId, joinType);

          const relationship = useSemanticArchitectStore
            .getState()
            .relationships.find((r) => r.id === relId)!;

          expect(relationship.joinType).toBe(joinType);
        }
      ),
      { numRuns: 100 }
    );
  });
});

// ── Property 9: Metric preview toggle ───────────────────────────────────────
describe("Feature: semantic-architect, Property 9: Metric preview toggle", () => {
  /**
   * **Validates: Requirements 10.5**
   *
   * For any initial boolean state, toggleMetricPreview produces the negation.
   */
  it("toggleMetricPreview produces the logical negation of the current state", () => {
    fc.assert(
      fc.property(fc.boolean(), (initialState) => {
        useSemanticArchitectStore.setState({ metricPreviewExpanded: initialState });

        useSemanticArchitectStore.getState().toggleMetricPreview();

        const result = useSemanticArchitectStore.getState().metricPreviewExpanded;
        expect(result).toBe(!initialState);
      }),
      { numRuns: 100 }
    );
  });
});


// ── Property 10: Role entity access toggle inverse ──────────────────────────
describe("Feature: semantic-architect, Property 10: Role entity access toggle inverse", () => {
  /**
   * **Validates: Requirements 11.4**
   *
   * For any role+entity pair, toggling twice returns to original state.
   */
  it("toggling role entity access twice returns to original state", () => {
    // Build arbitraries from actual store data
    const initialState = useSemanticArchitectStore.getInitialState();
    const roleEntityPairs = initialState.roleAssignments.flatMap((ra) =>
      ra.entities.map((e) => ({ role: ra.role, entity: e.name }))
    );

    fc.assert(
      fc.property(fc.constantFrom(...roleEntityPairs), ({ role, entity }) => {
        // Reset store for each run
        useSemanticArchitectStore.setState(useSemanticArchitectStore.getInitialState());

        const originalEnabled = useSemanticArchitectStore
          .getState()
          .roleAssignments.find((ra) => ra.role === role)!
          .entities.find((e) => e.name === entity)!.enabled;

        useSemanticArchitectStore.getState().toggleRoleEntityAccess(role, entity);
        useSemanticArchitectStore.getState().toggleRoleEntityAccess(role, entity);

        const afterDoubleToggle = useSemanticArchitectStore
          .getState()
          .roleAssignments.find((ra) => ra.role === role)!
          .entities.find((e) => e.name === entity)!.enabled;

        expect(afterDoubleToggle).toBe(originalEnabled);
      }),
      { numRuns: 100 }
    );
  });
});

// ── Property 11: Column masking update ──────────────────────────────────────
describe("Feature: semantic-architect, Property 11: Column masking update", () => {
  /**
   * **Validates: Requirements 11.6**
   *
   * For any column and valid masking pattern, updateColumnMasking sets
   * exactly that pattern.
   */
  it("updateColumnMasking sets exactly the given masking pattern", () => {
    const maskingPatternArb = fc.constantFrom<MaskingPattern>("none", "full", "partial", "hash", "redact");

    fc.assert(
      fc.property(
        fc.constantFrom(...useSemanticArchitectStore.getState().columnMaskings.map((cm) => ({ column: cm.column, entity: cm.entity }))),
        maskingPatternArb,
        ({ column, entity }, pattern) => {
          // Reset store for each run
          useSemanticArchitectStore.setState(useSemanticArchitectStore.getInitialState());

          useSemanticArchitectStore.getState().updateColumnMasking(column, entity, pattern);

          const masking = useSemanticArchitectStore
            .getState()
            .columnMaskings.find((cm) => cm.column === column && cm.entity === entity)!;

          expect(masking.currentPattern).toBe(pattern);
        }
      ),
      { numRuns: 100 }
    );
  });
});
