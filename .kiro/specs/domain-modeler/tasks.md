# Implementation Plan: Domain Modeler

## Overview

Implement the Domain Modeler module in phases: data layer (types, mock data, schemas), state management (Zustand store), UI components (cards, builders, tabs), page routes, and integration wiring (navigation, data-service, generator exports). Each task builds incrementally so the module compiles and functions at every step.

## Tasks

- [x] 1. Create TypeScript types and mock data generator
  - [x] 1.1 Create mock data generator with all types at `frontend/lib/mock/generators/domain-models.ts`
    - Define all exported types: `IndustryCategory`, `EventClassification`, `SemanticModelType`, `ConditionOperator`, `LogicalOperator`, `ActionType`, `DatabaseType`, `Condition`, `ConditionGroup`, `SourceTable`, `SemanticModel`, `Entity`, `DataSelectionRow`, `DomainEvent`, `EventAction`, `RuleDependency`, `DomainRule`, `VersionEntry`, `DomainModel`
    - Generate 8 domain models (Healthcare, Insurance, Manufacturing, Retail, Finance, Logistics, Energy, Telecommunications)
    - Each model: 5-8 entities with 2-4 source tables, 3-5 events with trigger logic, 3-5 rules with conditions and execution params, 2-4 semantic models (CORE/EVENT), 3-5 version history entries
    - Use `mockId()`, `daysAgo()`, `pick()` from `helpers.ts`
    - Export `domainModels` array and all types
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7_

  - [x] 1.2 Export domain model types and data from `frontend/lib/mock/generators/index.ts`
    - Add export statement for `domainModels` and all types from `./domain-models`
    - _Requirements: 9.8_

  - [x] 1.3 Register domain model routes in `frontend/lib/mock/data-service.ts`
    - Add `/api/v1/models/domain-models` route with paginate
    - Add `/api/v1/models/domain-models/:id` route with findById
    - Note: These routes exist for API consistency only; the Zustand store (Task 3.1) is the primary data source — all UI components read/write through the store, not through mockClient
    - _Requirements: 9.8_

- [x] 2. Create Zod validation schemas
  - [x] 2.1 Create validation schemas at `frontend/lib/schemas/domain-model.ts`
    - Implement `eventSchema`: name (non-empty, max 200), classification (enum), description (max 1000, optional)
    - Implement `conditionSchema`: field (non-empty), operator (enum of valid operators), value (non-empty)
    - Implement `conditionGroupSchema`: logicalOperator (AND/OR), conditions array (min 1)
    - Implement `ruleSchema`: name (non-empty, max 200), description (max 1000, optional), failureMessage (non-empty), priority (int 1-10), timeoutSeconds (positive)
    - Export `EventInput`, `ConditionInput`, `ConditionGroupInput`, `RuleInput` types
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7_

- [x] 3. Create Zustand store (primary data source — all mock data lives here)
  - [x] 3.1 Create domain modeler store at `frontend/stores/domain-modeler-store.ts`
    - Extend `BaseStoreState<DomainModel>` and `BaseStoreActions<DomainModel>`
    - Seed `data` directly from `domainModels` array imported from `@/lib/mock/generators` (the store is the single source of truth — no mockClient.get for initial load)
    - All CRUD operations (`create`, `update`, `remove`) operate directly on the store's `data` array (no API round-trip)
    - `fetch` action: reads from the store's own seeded data with optional client-side pagination/filtering, does NOT call mockClient
    - `setSelected` finds by ID from the store's `data` array
    - Add UI state: `activeTab`, `eventBuilderStep`, `editingEvent`, `triggerViewMode`, `dataSelectionMode`, `editingRule`, `ruleJsonViewOpen`, `actionSequence`
    - Implement `setActiveTab`, `setEventBuilderStep`, `setEditingEvent`, `setTriggerViewMode`, `setDataSelectionMode`
    - Implement `setEditingRule`, `toggleRuleJsonView`
    - Implement `addAction` (append with auto-incremented order), `removeAction` (filter + renumber), `reorderAction` (move + renumber), `setActionSequence`
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7_

- [x] 4. Implement shared and reusable components
  - [x] 4.1 Create condition row component at `frontend/components/domain-modeler/condition-row.tsx`
    - Render field dropdown, operator dropdown, value input, remove (×) button
    - Accept `condition`, `onChange`, `onRemove` props
    - Use design system tokens: `bg-surface-container-low`, `font-label`, `text-label-sm`
    - _Requirements: 5.7, 7.3, 7.4, 11.10, 12.1_

  - [x] 4.2 Create condition group component at `frontend/components/domain-modeler/condition-group.tsx`
    - Render "WHEN" label with AND/OR dropdown, list of ConditionRow components
    - Support nested condition groups with left blue border (`border-l-4 border-primary`)
    - "+ ADD CONDITION" button at bottom
    - Accept `conditionGroup`, `onChange` props
    - _Requirements: 5.7, 7.4, 11.10, 12.1_

  - [x] 4.3 Create stats card component at `frontend/components/domain-modeler/stats-card.tsx`
    - Render label, large numeric value, colored delta indicator
    - Use `bg-surface-container-lowest`, `shadow-brutalist`, `p-5`
    - Accept `label`, `value`, `delta`, `deltaColor` props
    - _Requirements: 3.3, 11.5, 12.1_

  - [x] 4.4 Create domain model card component at `frontend/components/domain-modeler/domain-model-card.tsx`
    - Render blue square icon, model name, description (2-line clamp), version/entity count footer, "OPEN MODEL" button
    - Use `bg-surface-container-lowest`, `shadow-brutalist`, `p-5`
    - Accept `model` and `onOpen` props
    - _Requirements: 2.2, 11.2, 12.1, 12.2_

- [x] 5. Implement detail page header and tab components
  - [x] 5.1 Create domain model header component at `frontend/components/domain-modeler/domain-model-header.tsx`
    - Render tags (e.g., "HLS-CORE", "■ ACTIVE MODEL"), model name as headline-lg, description
    - Use design system tokens for tag badges
    - _Requirements: 3.1, 11.4, 12.1_

  - [x] 5.2 Create version history sidebar at `frontend/components/domain-modeler/version-history-sidebar.tsx`
    - Render "Version History" header with "VIEW ALL" link
    - Vertical timeline with blue dots, version number, date, description, author
    - "COMPARE VERSIONS" button at bottom
    - Use `bg-surface-container-lowest`, `shadow-brutalist`
    - _Requirements: 3.4, 11.6, 12.1_

  - [x] 5.3 Create overview tab component at `frontend/components/domain-modeler/overview-tab.tsx`
    - Render 2×2 stats card grid on left, version history sidebar on right
    - Compute stats from selected domain model data (entities.length, events.length, etc.)
    - _Requirements: 3.3, 3.4, 3.5, 11.5, 11.6_

  - [x] 5.4 Create source table card at `frontend/components/domain-modeler/source-table-card.tsx`
    - Render card with left blue border, table icon, name, database type badge, column count, delete button
    - Use `border-l-4 border-primary`, `shadow-brutalist`
    - _Requirements: 4.1, 11.7, 12.1_

  - [x] 5.5 Create semantic model card at `frontend/components/domain-modeler/semantic-model-card.tsx`
    - Render type badge (CORE/EVENT), model name, description
    - Use `bg-surface-container-lowest`, `shadow-brutalist`
    - _Requirements: 4.2, 11.7, 12.1_

  - [x] 5.6 Create entity map tab at `frontend/components/domain-modeler/entity-map-tab.tsx`
    - Render source tables on left with "+ ADD TABLE" button, semantic models on right with "🔗 LINK" button
    - Link indicators in center
    - Use SourceTableCard and SemanticModelCard components
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 11.7_

- [x] 6. Implement event builder components
  - [x] 6.1 Create event definition form at `frontend/components/domain-modeler/event-definition-form.tsx`
    - Render form fields: event name (text), classification (select dropdown), description (textarea)
    - Integrate with Zod `eventSchema` via React Hook Form for validation
    - Display inline validation errors
    - _Requirements: 5.3, 5.8, 5.9, 10.1, 10.2, 10.3_

  - [x] 6.2 Create data selection builder at `frontend/components/domain-modeler/data-selection-builder.tsx`
    - Render mode tabs (Query Builder, SQL, AI)
    - Render data selection rows with drag handle, source entity dropdown, attribute dropdown, alias input
    - "+ ADD ATTRIBUTE" and "≡ ADD FILTER" links
    - _Requirements: 5.4, 5.5, 11.9_

  - [x] 6.3 Create trigger logic builder at `frontend/components/domain-modeler/trigger-logic-builder.tsx`
    - Render "Trigger Logic" header with "VISUAL BUILDER" / "JSON VIEW" toggle
    - Visual mode: render ConditionGroup component
    - JSON mode: render JSON representation (read-only or Monaco editor)
    - _Requirements: 5.6, 5.7, 11.10_

  - [x] 6.4 Create action sequence item at `frontend/components/domain-modeler/action-sequence-item.tsx`
    - Render ordinal badge, action type icon, action label, drag handle, remove button
    - Use `bg-surface-container-low`, `shadow-brutalist`
    - _Requirements: 6.1, 6.6, 11.11_

  - [x] 6.5 Create action library panel at `frontend/components/domain-modeler/action-library-panel.tsx`
    - Render "Action Library" header, search input, list of available action types
    - Action types: Apply Rule, Update Query, Trigger Event, Execute Python, Call Webhook
    - Each item clickable to add to execution sequence
    - _Requirements: 6.2, 6.3, 11.11_

  - [x] 6.6 Create action builder at `frontend/components/domain-modeler/action-builder.tsx`
    - Render execution sequence panel (left) using ActionSequenceItem components
    - Render action library panel (right) using ActionLibraryPanel
    - Wire add, remove, reorder actions to store
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 11.11_

  - [x] 6.7 Create event builder at `frontend/components/domain-modeler/event-builder.tsx`
    - Two-step wizard with step indicator ("1 Event Definition → 2 Action Mapping")
    - Step 1: EventDefinitionForm + DataSelectionBuilder + TriggerLogicBuilder + "NEXT: ACTIONS →" button
    - Step 2: ActionBuilder + "← BACK" and "SAVE" buttons
    - Wire wizard step state to store
    - _Requirements: 5.2, 5.3, 5.4, 5.5, 5.6, 6.1, 11.8, 11.11_

- [x] 7. Implement events tab and rules tab
  - [x] 7.1 Create events tab at `frontend/components/domain-modeler/events-tab.tsx`
    - Left sidebar: list of events with name, version badge, description; selected event highlighted with left blue border
    - "+ NEW EVENT" button at top
    - Right panel: EventBuilder for selected/new event
    - _Requirements: 5.1, 5.2, 11.8_

  - [x] 7.2 Create rule builder at `frontend/components/domain-modeler/rule-builder.tsx`
    - Render model breadcrumb + version badge, rule name, description
    - "TEST RULE" outlined button and "SAVE & DEPLOY" primary button
    - Query builder section using ConditionGroup with "View JSON" toggle
    - Execution parameters: failure message, priority dropdown, timeout input
    - Rule dependencies panel on right
    - Integrate with Zod `ruleSchema` via React Hook Form for validation
    - _Requirements: 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 7.10, 10.4, 10.5, 10.6, 11.12_

  - [x] 7.3 Create rules tab at `frontend/components/domain-modeler/rules-tab.tsx`
    - Left sidebar: list of rules with name and description; selected rule highlighted
    - "+ NEW RULE" button at top
    - Right panel: RuleBuilder for selected/new rule
    - _Requirements: 7.1, 7.2, 11.12_

- [x] 8. Create page routes and navigation integration
  - [x] 8.1 Create listing page at `frontend/app/(authenticated)/models/domain-models/page.tsx`
    - BreadcrumbNav, page header with "Industry Domain Models" title, accent bar, subtitle, "+ NEW MODEL" button
    - SearchInput, industry SelectFilter, sort SelectFilter
    - Card grid (1/2/3 cols responsive) using DomainModelCard
    - Pagination using `useUrlState` with Zod schema for page, pageSize, search, category, sort
    - All data read from the Zustand store (domain-modeler-store) — client-side filtering and sorting from store's `data` array
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 11.1, 11.2, 11.3, 13.1, 13.2, 13.3, 13.4_

  - [x] 8.2 Create detail page at `frontend/app/(authenticated)/models/domain-models/[id]/page.tsx`
    - BreadcrumbNav, DomainModelHeader
    - Tab bar: Overview, Entities & Models, Events, Rules
    - Render active tab content: OverviewTab, EntityMapTab, EventsTab, RulesTab
    - Load selected model from Zustand store by route param `id` (use store's `setSelected` to find from `data` array)
    - _Requirements: 3.1, 3.2, 4.1, 5.1, 7.1, 11.4, 13.1, 13.6_

  - [x] 8.3 Add "Domain Models" to navigation config in `frontend/lib/navigation.ts`
    - Add child entry `{ label: "Domain Models", href: "/models/domain-models", resource: "models.domain-models" }` under the Models section
    - _Requirements: 1.1, 1.2_

## Notes

- Each task references specific requirements for traceability
- All components follow the Stitch Brutalist Design System: 0px border-radius, CSS variable tokens, brutalist shadows
- Reuse existing shared components: BreadcrumbNav, Pagination, Icon, SearchInput, SelectFilter, StatusBadge, LoadingSkeleton
- UI must match the provided screenshots exactly (Requirement 11)
- **Architecture: Store-first data model** — The Zustand store (`domain-modeler-store.ts`) is the single source of truth for all domain model data. It seeds directly from the mock generator array on initialization. All UI components read/write through the store. The data-service routes exist only for API consistency and are not used by the UI.
