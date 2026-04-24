# Implementation Plan: Semantic Architect

## Overview

Build the Semantic Architect module — a two-view feature (Dashboard + 6-step Model Builder Wizard) for managing enterprise data schemas. Implementation follows a bottom-up approach: types → mock data → Zustand store → shared components → page routes → step-specific components → navigation wiring. All data is mock-driven with frontend-only state management using the existing Stitch Brutalist Design System, RBAC, and AppShell layout.

## Tasks

- [x] 1. Define TypeScript types and interfaces
  - [x] 1.1 Create `frontend/lib/semantic-architect/types.ts` with all type definitions
    - Define `ModelStatus`, `DataModel`, `ActivityEntry`, `DataSourceConnection`, `SchemaTable`, `SchemaColumn`, `RawSchemaTable`, `GovernanceTagType`, `MappedEntity`, `Cardinality`, `JoinType`, `Relationship`, `RuleStatus`, `ValidationRule`, `AggregationType`, `MetricDataType`, `MetricPreviewRow`, `Metric`, `RlsRule`, `RoleAssignment`, `MaskingPattern`, `ColumnMasking`, `WizardStep`, and `WIZARD_STEPS` constant
    - All types as specified in the design document Data Models section
    - _Requirements: 12.2, 17.4_

- [x] 2. Create mock data files
  - [x] 2.1 Create `frontend/lib/semantic-architect/mock-data/dashboard.ts`
    - Export `featuredModel` (Core Patient Schema, V2.4.1, ACTIVE, Clinical Data Team, 42 entities)
    - Export `models` array with 3 grid models: Global Invoice (V1.1.0, DRAFT), Inventory Ledger (V3.0.2, ACTIVE), Legacy Auth Mapping (V0.9.0, DEPRECATED)
    - Export `activityFeed` array with 4 timestamped commit-style entries in reverse chronological order
    - _Requirements: 3.4, 3.8, 4.2, 13.1, 13.3_
  - [x] 2.2 Create `frontend/lib/semantic-architect/mock-data/step-1-tables.ts`
    - Export `connections` array: Healthcare_DB (active), Patient_Analytics, Legacy_Records, + Add Connection
    - Export `tables` array with table cards including name, column count, row count, selected state
    - _Requirements: 6.2, 13.4, 13.5_
  - [x] 2.3 Create `frontend/lib/semantic-architect/mock-data/step-2-mapping.ts`
    - Export `rawSchemaTables` with FACT_SALES and DIM_CUSTOMERS tables and their typed columns
    - Export `mappedEntities` array with pre-mapped business entities including governance tags
    - _Requirements: 7.1, 13.4, 13.5_
  - [x] 2.4 Create `frontend/lib/semantic-architect/mock-data/step-3-relations.ts`
    - Export `relationships` array with relationship definitions including cardinality, keys, join types, aliases
    - _Requirements: 8.1, 13.4, 13.5_
  - [x] 2.5 Create `frontend/lib/semantic-architect/mock-data/step-4-rules.ts`
    - Export `rules` array with validation rules including status (active/failing), conditions, SQL expressions
    - _Requirements: 9.1, 13.4, 13.5_
  - [x] 2.6 Create `frontend/lib/semantic-architect/mock-data/step-5-metrics.ts`
    - Export `metrics` array with metric definitions including aggregation, data type, expression, preview data
    - _Requirements: 10.1, 13.4, 13.5_
  - [x] 2.7 Create `frontend/lib/semantic-architect/mock-data/step-6-security.ts`
    - Export `rlsRules`, `roleAssignments`, and `columnMaskings` arrays
    - _Requirements: 11.2, 11.3, 11.5, 13.4, 13.5_
  - [x] 2.8 Create `frontend/lib/semantic-architect/mock-data/index.ts` barrel file
    - Re-export all mock data from domain-specific files
    - _Requirements: 13.6_

- [x] 3. Implement Zustand store
  - [x] 3.1 Create `frontend/lib/semantic-architect/store.ts` following workspace-store pattern
    - Implement `SemanticArchitectState` and `SemanticArchitectActions` interfaces as defined in design
    - Initialize all state slices from mock data imports
    - Implement wizard navigation: `setStep` (clamp 1–6), `nextStep` (min+1, 6), `prevStep` (max-1, 1)
    - Implement Step 1 actions: `setActiveConnection`, `toggleTableSelection`
    - Implement Step 2 actions: `setSchemaSearchQuery`, `setMappingActiveTab`, `toggleGovernanceTag`
    - Implement Step 3 actions: `selectRelationship`, `updateRelationshipJoinType`
    - Implement Step 4 actions: `selectRule`, `setRuleActiveTab`
    - Implement Step 5 actions: `selectMetric`, `setMetricFilterQuery`, `toggleMetricPreview`
    - Implement Step 6 actions: `toggleRoleEntityAccess`, `updateColumnMasking`
    - _Requirements: 12.1, 12.2, 12.3, 12.4_

  - [x] 3.2 Write property test: Activity feed reverse chronological order
    - **Property 1: Activity feed entries are in reverse chronological order**
    - **Validates: Requirements 4.3**

  - [x] 3.3 Write property test: Step navigator classifies steps
    - **Property 2: Step navigator correctly classifies steps based on current step**
    - **Validates: Requirements 5.2, 5.3**

  - [x] 3.4 Write property test: Step navigation boundaries
    - **Property 3: Step navigation respects boundaries**
    - **Validates: Requirements 5.5**

  - [x] 3.5 Write property test: Table selection toggle inverse
    - **Property 4: Table selection toggle is its own inverse**
    - **Validates: Requirements 6.4**

  - [x] 3.6 Write property test: Selected table count
    - **Property 5: Selected table count equals the number of selected tables**
    - **Validates: Requirements 6.5**

  - [x] 3.7 Write property test: Schema search filtering
    - **Property 6: Schema browser search returns only matching columns**
    - **Validates: Requirements 7.2**

  - [x] 3.8 Write property test: Governance tag toggle inverse
    - **Property 7: Governance tag toggle is its own inverse**
    - **Validates: Requirements 7.4**

  - [x] 3.9 Write property test: Join type mutual exclusion
    - **Property 8: Join type toggle enforces mutual exclusion**
    - **Validates: Requirements 8.6, 8.7**

  - [x] 3.10 Write property test: Metric preview toggle
    - **Property 9: Metric preview toggle flips visibility**
    - **Validates: Requirements 10.5**

  - [x] 3.11 Write property test: Role entity access toggle inverse
    - **Property 10: Role entity access toggle is its own inverse**
    - **Validates: Requirements 11.4**

  - [x] 3.12 Write property test: Column masking update
    - **Property 11: Column masking update sets the correct pattern**
    - **Validates: Requirements 11.6**

- [x] 4. Checkpoint — Verify types, mock data, and store
  - Ensure all tests pass, ask the user if questions arise.

- [x] 5. Build shared components
  - [x] 5.1 Create `frontend/components/semantic-architect/sql-display.tsx`
    - Read-only styled div with line numbers and syntax highlighting
    - Use `font-mono` for code text, `bg-surface-container-low` background
    - No external editor library — pure HTML/CSS with Tailwind tokens
    - Support dark mode via existing `.dark` class overrides
    - _Requirements: 7.8, 16.3, 14.1, 14.2_
  - [x] 5.2 Create `frontend/components/semantic-architect/governance-tag.tsx`
    - Toggleable pill component for governance classifications (PII, PHI, Confidential, Public, Internal)
    - Active/inactive visual states using design system tokens
    - Keyboard accessible with `button` element and `aria-pressed`
    - _Requirements: 7.4, 14.3, 15.1_
  - [x] 5.3 Create `frontend/components/semantic-architect/cardinality-badge.tsx`
    - Visual badge displaying relationship type (1:1, 1:N, N:1, N:M)
    - Styled with design system tokens, zero border-radius
    - _Requirements: 8.1, 8.3, 14.1, 14.3_
  - [x] 5.4 Create `frontend/components/semantic-architect/join-type-toggle.tsx`
    - Mutually exclusive 3-button group: Left, Inner, Right
    - Only one option active at a time, uses `button` elements with `aria-pressed`
    - Keyboard navigable
    - _Requirements: 8.6, 8.7, 15.1_
  - [x] 5.5 Create `frontend/components/semantic-architect/step-navigator.tsx`
    - Horizontal 6-step indicator with labels "01 Tables" through "06 Security"
    - Visual distinction for active (primary color), completed, and upcoming steps
    - Clickable step labels that call `setStep` on the store
    - Keyboard accessible with `button` elements
    - _Requirements: 5.1, 5.2, 5.3, 15.1, 15.2_

- [x] 6. Build Dashboard components and page
  - [x] 6.1 Create `frontend/components/semantic-architect/featured-model-card.tsx`
    - Full-width card with left accent border (primary color)
    - Display model name, version, status, team, last activity, entity count, description
    - EDIT and DEPLOY buttons, schema diagram placeholder area
    - Zero border-radius, `shadow-brutalist`, design system tokens
    - _Requirements: 3.3, 3.4, 3.5, 3.6, 14.1, 14.3_
  - [x] 6.2 Create `frontend/components/semantic-architect/model-card.tsx`
    - Card showing model name, version, status badge, team, and action button
    - Status badge using existing `StatusBadge` pattern or inline styled badge
    - _Requirements: 3.7, 3.8, 14.1, 14.3_
  - [x] 6.3 Create `frontend/components/semantic-architect/model-card-grid.tsx`
    - 3-column responsive grid of `ModelCard` components
    - _Requirements: 3.7_
  - [x] 6.4 Create `frontend/components/semantic-architect/activity-feed.tsx`
    - Reverse-chronological list of timestamped commit-style entries
    - Display user, action, model, detail, and relative timestamp
    - _Requirements: 4.1, 4.2, 4.3_
  - [x] 6.5 Replace `frontend/app/(authenticated)/models/semantic/page.tsx` with Semantic Architect Dashboard
    - Wrap content in `PermissionGate` with resource `models.semantic` and action `view`
    - Render page title "Data Model Management" and subtitle "Manage and deploy enterprise data schemas"
    - Render "Create New Model" button gated by `PermissionGate` for `models.semantic:create`, routes to `/models/semantic/builder`
    - Render `FeaturedModelCard`, `ModelCardGrid`, and `ActivityFeed`
    - Import all data from store (initialized from mock data)
    - _Requirements: 2.1, 2.3, 3.1, 3.2, 3.3, 3.7, 4.1, 17.1_

- [x] 7. Build Step 1 — Tables Selection
  - [x] 7.1 Create `frontend/components/semantic-architect/table-card.tsx`
    - Selectable card with checkbox, table name, column count, row count
    - Border highlight on selection using `border-primary`
    - Toggle selection via `toggleTableSelection` store action
    - Keyboard accessible
    - _Requirements: 6.4, 14.3, 15.1_
  - [x] 7.2 Create `frontend/components/semantic-architect/step-tables.tsx`
    - Left panel listing data source connections with active indicator
    - Main area with 2-column grid of `TableCard` components
    - Bottom bar showing selected table count (reactive) and navigation buttons
    - _Requirements: 6.1, 6.2, 6.3, 6.5, 6.6_

- [x] 8. Build Step 2 — Business Mapping
  - [x] 8.1 Create `frontend/components/semantic-architect/schema-browser.tsx`
    - Searchable left-panel tree listing raw schema tables and typed columns
    - Search input filters columns by case-insensitive substring match
    - _Requirements: 7.1, 7.2_
  - [x] 8.2 Create `frontend/components/semantic-architect/business-mapping-form.tsx`
    - Form with Business Name text input, Data Type select, SQL Display, Governance Tags, Retention Policy select, Access Level select
    - Three tabs: "Custom Calculation", "Properties", "Governance"
    - Tab switching via store action `setMappingActiveTab`
    - _Requirements: 7.3, 7.4, 7.5, 7.6_
  - [x] 8.3 Create `frontend/components/semantic-architect/step-mapping.tsx`
    - Compose `SchemaBrowser` (left panel) + `BusinessMappingForm` (main area)
    - Render "Mapped Business Entities" list below the form
    - _Requirements: 7.1, 7.7_

- [x] 9. Build Step 3 — Relations Configuration
  - [x] 9.1 Create `frontend/components/semantic-architect/relation-configurator.tsx`
    - Two entity cards connected by `CardinalityBadge`
    - Key Mapping: primary key and foreign key select dropdowns
    - Cardinality: source and target select dropdowns
    - `JoinTypeToggle` component for Left/Inner/Right
    - Alias Generator text input
    - Footer: "Remove Link" danger button, "Cancel" button, "Confirm Relation" primary button
    - _Requirements: 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.9_
  - [x] 9.2 Create `frontend/components/semantic-architect/step-relations.tsx`
    - Left panel listing active relationships with `CardinalityBadge` indicators
    - Clicking a relationship updates `RelationConfigurator` via `selectRelationship` store action
    - _Requirements: 8.1, 8.2_

- [x] 10. Build Step 4 — Rules Engine
  - [x] 10.1 Create `frontend/components/semantic-architect/rule-builder.tsx`
    - Three tabs: "Visual Picker", "SQL Editor", "AI Assistant"
    - Visual Picker: Target Entity select, IF condition chips, THEN "RAISE VIOLATION" action
    - SQL Editor: `SqlDisplay` component showing rule as SQL expression
    - AI Assistant: Placeholder interface
    - _Requirements: 9.3, 9.4, 9.5, 9.6, 9.7_
  - [x] 10.2 Create `frontend/components/semantic-architect/step-rules.tsx`
    - Left panel listing rules with status badges and colored left borders (green active, red failing)
    - Clicking a rule updates `RuleBuilder` via `selectRule` store action
    - _Requirements: 9.1, 9.2_

- [x] 11. Build Step 5 — Metrics Engine
  - [x] 11.1 Create `frontend/components/semantic-architect/metric-editor.tsx`
    - Entity tag display, aggregation type select, data type select, SQL expression via `SqlDisplay`
    - Collapsible "Data Preview" table with green-highlighted computed values
    - Toggle preview via `toggleMetricPreview` store action
    - _Requirements: 10.3, 10.4, 10.5_
  - [x] 11.2 Create `frontend/components/semantic-architect/step-metrics.tsx`
    - Left panel listing metrics with filter input
    - Clicking a metric updates `MetricEditor` via `selectMetric` store action
    - Filter input updates via `setMetricFilterQuery` store action
    - _Requirements: 10.1, 10.2_

- [x] 12. Build Step 6 — Security Definitions
  - [x] 12.1 Create `frontend/components/semantic-architect/step-security.tsx`
    - Full-width layout (no left panel)
    - "Row-Level Security" section with RLS rule cards
    - "Role Assignments" section with entity access toggles per role via `toggleRoleEntityAccess`
    - "Column-Level Masking" section as a table with masking pattern dropdown selectors via `updateColumnMasking`
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6_

- [x] 13. Checkpoint — Verify all step components render correctly
  - Ensure all tests pass, ask the user if questions arise.

- [x] 14. Build Builder page and wire wizard
  - [x] 14.1 Create `frontend/app/(authenticated)/models/semantic/builder/page.tsx`
    - Wrap content in `PermissionGate` with resource `models.semantic` and action `view`
    - Render `StepNavigator` at top
    - Render active step content based on `currentStep` from store (StepTables, StepMapping, StepRelations, StepRules, StepMetrics, StepSecurity)
    - Render persistent "Save Draft" and "Deploy Model" buttons
    - "Deploy Model" gated by `PermissionGate` for `models.semantic:execute`
    - Previous/Next navigation buttons calling `prevStep`/`nextStep` store actions
    - Use `sonner` toast for Save Draft and Deploy Model feedback
    - _Requirements: 2.2, 2.4, 5.1, 5.4, 5.5, 17.1_

- [x] 15. Navigation — SKIPPED (Semantic Architect lives under existing Models > Semantic nav item, no changes needed)
  - [x] 15.1 No changes needed — existing "Semantic" nav item under Models already points to `/models/semantic`

- [x] 16. Final checkpoint — Verify full integration
  - Ensure all tests pass, ask the user if questions arise.
  - Verify navigation entry appears in SideNav
  - Verify Dashboard and Builder pages render with correct RBAC gating
  - Verify all 6 wizard steps are navigable and display correct content
  - Verify dark mode support across all components
  - Verify keyboard navigation and focus indicators on all interactive elements

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document (Properties 1–11)
- Unit tests validate specific rendering and interaction examples
- All mock data lives exclusively in `frontend/lib/semantic-architect/mock-data/` — never inline in pages or components
- SQL displays are read-only styled divs, NOT `@monaco-editor/react`
- No new dependencies — only existing project packages
