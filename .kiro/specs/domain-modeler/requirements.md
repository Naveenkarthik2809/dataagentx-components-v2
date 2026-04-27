# Requirements Document

## Introduction

The Domain Modeler is a new module within the DataAgentX frontend application, accessible as a "Domain Models" submenu item under the existing Models navigation section. It provides a comprehensive interface for browsing industry-standard domain models (Healthcare, Insurance, Manufacturing, Retail, Finance, Logistics, etc.), inspecting their entities, events, and conformance rules, and building/editing events, actions, and rules through visual builders. All data is mock-driven, following the existing `lib/mock/generators/` pattern. The module uses Zustand for state management, Zod for validation, and adheres strictly to the Stitch Brutalist Design System.

## Glossary

- **Domain_Model**: An industry-specific data model containing entities, events, semantic models, and conformance rules (e.g., Healthcare, Insurance, Retail).
- **Domain_Model_Listing_Page**: The grid page displaying all available Domain_Models as cards with search, filter, sort, and pagination.
- **Domain_Model_Detail_Page**: The detail view for a single Domain_Model, containing Overview, Entities & Models, Events, and Rules tabs.
- **Entity**: A data object within a Domain_Model representing a business concept (e.g., Patient, Claim, Order).
- **Source_Table**: A database table linked to an Entity, showing name, database type, and column count.
- **Semantic_Model**: A logical model derived from Source_Tables, classified as CORE or EVENT type.
- **Entity_Map_Page**: The page displaying Source_Tables linked to Semantic_Models for a given Domain_Model.
- **Event**: A domain event registered within a Domain_Model, with a name, classification, description, and data selection configuration.
- **Event_Builder**: A two-step wizard for defining events (Step 1: Event Definition with trigger logic) and configuring actions (Step 2: Action Builder).
- **Trigger_Logic**: A set of conditions (AND/OR groups with field, operator, value rows) that determine when an Event fires.
- **Action**: A step in an Event's execution sequence, drawn from an Action_Library (Apply Rule, Update Query, Trigger Event, Execute Python, Call Webhook).
- **Action_Library**: The catalog of available action types that can be added to an Event's execution sequence.
- **Rule**: A conformance or validation rule with visual condition rows, JSON view, execution parameters, and dependency tracking.
- **Rule_Builder**: The full editor for creating and editing Rules, including a query builder, JSON toggle, execution parameters, and dependency panel.
- **Condition_Group**: A logical grouping of conditions using AND/OR operators within Trigger_Logic or Rule_Builder query builders.
- **Domain_Modeler_Store**: The Zustand store managing all Domain Modeler state, following the BaseStoreState/BaseStoreActions pattern.
- **Version_History**: A sidebar panel on the Domain_Model_Detail_Page showing past versions of the Domain_Model.

## Requirements

### Requirement 1: Domain Models Navigation Integration

**User Story:** As a user, I want to access Domain Models from the Models navigation menu, so that I can find the feature within the existing application structure.

#### Acceptance Criteria

1. THE Navigation_Config SHALL include a "Domain Models" child entry under the Models section with href `/models/domain-models` and resource `models.domain-models`.
2. WHEN a user navigates to any route under `/models/domain-models/`, THE App_Router SHALL render the Domain Modeler module pages.
3. THE BreadcrumbNav SHALL display the correct breadcrumb trail for all Domain Modeler pages (e.g., Models > Domain Models > Healthcare).

### Requirement 2: Domain Model Listing Page

**User Story:** As a user, I want to browse all available industry domain models in a card grid, so that I can discover and open the model relevant to my work.

#### Acceptance Criteria

1. WHEN the user navigates to `/models/domain-models`, THE Domain_Model_Listing_Page SHALL display Domain_Models as a grid of cards.
2. THE Domain_Model_Listing_Page SHALL display each card with the Domain_Model icon, name, description, version, entity count, and an "Open Model" button.
3. THE Domain_Model_Listing_Page SHALL provide a SearchInput that filters Domain_Models by name and description.
4. THE Domain_Model_Listing_Page SHALL provide a SelectFilter for filtering Domain_Models by industry category.
5. THE Domain_Model_Listing_Page SHALL provide sort controls to order Domain_Models by name, version, or entity count.
6. THE Domain_Model_Listing_Page SHALL provide Pagination using the useUrlState hook with page and pageSize parameters.
7. WHEN the user clicks "Open Model" on a card, THE Domain_Model_Listing_Page SHALL navigate to `/models/domain-models/[id]`.

### Requirement 3: Domain Model Detail Page — Overview Tab

**User Story:** As a user, I want to see a summary of a domain model's key metrics and version history, so that I can understand the model's scope and track changes.

#### Acceptance Criteria

1. WHEN the user navigates to `/models/domain-models/[id]`, THE Domain_Model_Detail_Page SHALL display the Domain_Model name, description, and tags (e.g., HLS-CORE, ACTIVE MODEL) in a header.
2. THE Domain_Model_Detail_Page SHALL display four tabs: Overview, Entities & Models, Events, and Rules.
3. WHEN the Overview tab is active, THE Domain_Model_Detail_Page SHALL display stats cards for Total Entities, Active Events, Semantic Models, and Conformance Rules.
4. WHEN the Overview tab is active, THE Domain_Model_Detail_Page SHALL display a Version_History sidebar listing past versions with version number, date, and change summary.
5. THE Domain_Model_Detail_Page SHALL render each stats card value from the Domain_Modeler_Store data for the selected Domain_Model.

### Requirement 4: Domain Model Detail Page — Entities & Models Tab

**User Story:** As a user, I want to view and manage the entity map for a domain model, so that I can see how source tables connect to semantic models.

#### Acceptance Criteria

1. WHEN the Entities & Models tab is active, THE Entity_Map_Page SHALL display a list of Source_Tables on the left side with name, database type, and column count for each.
2. THE Entity_Map_Page SHALL display a list of Semantic_Models on the right side with type badge (CORE or EVENT), name, and description for each.
3. THE Entity_Map_Page SHALL visually link Source_Tables to their associated Semantic_Models.
4. THE Entity_Map_Page SHALL provide controls to add a new Source_Table to the map.
5. THE Entity_Map_Page SHALL provide controls to remove an existing Source_Table from the map.

### Requirement 5: Domain Model Detail Page — Events Tab and Event Builder

**User Story:** As a user, I want to define domain events with data selection and trigger logic, so that I can model business events within the domain.

#### Acceptance Criteria

1. WHEN the Events tab is active, THE Domain_Model_Detail_Page SHALL display a list of registered Events for the Domain_Model.
2. WHEN the user selects an Event or creates a new Event, THE Event_Builder SHALL open as a two-step wizard.
3. WHEN Step 1 (Event Definition) is active, THE Event_Builder SHALL display a form with fields for event name, classification dropdown, and description.
4. WHEN Step 1 is active, THE Event_Builder SHALL display a data selection section with three mode tabs: Query Builder, SQL, and AI.
5. WHEN the Query Builder mode is active, THE Event_Builder SHALL display rows of source entity, attribute, and alias fields for data selection.
6. WHEN Step 1 is active, THE Event_Builder SHALL display a Trigger_Logic section with a visual builder and JSON view toggle.
7. THE Trigger_Logic visual builder SHALL support Condition_Groups with AND/OR operators, where each condition has a field, operator, and value.
8. IF the user provides an invalid event name (empty string), THEN THE Event_Builder SHALL display a validation error message on the event name field.
9. IF the user provides an invalid classification (empty selection), THEN THE Event_Builder SHALL display a validation error message on the classification field.

### Requirement 6: Action Builder (Event Builder Step 2)

**User Story:** As a user, I want to define an ordered sequence of actions for an event, so that I can specify what happens when the event fires.

#### Acceptance Criteria

1. WHEN Step 2 (Action Builder) is active, THE Event_Builder SHALL display an execution sequence panel on the left showing ordered action steps with action type icons.
2. WHEN Step 2 is active, THE Event_Builder SHALL display an Action_Library panel on the right with available action types: Apply Rule, Update Query, Trigger Event, Execute Python, and Call Webhook.
3. THE Action_Builder SHALL allow the user to add an action from the Action_Library to the execution sequence.
4. THE Action_Builder SHALL allow the user to reorder actions within the execution sequence.
5. THE Action_Builder SHALL allow the user to remove an action from the execution sequence.
6. THE Action_Builder SHALL display each action in the execution sequence with its ordinal position and action type icon.

### Requirement 7: Rule Builder

**User Story:** As a user, I want to create and edit conformance rules with a visual query builder, so that I can define validation logic for the domain model.

#### Acceptance Criteria

1. WHEN the Rules tab is active, THE Domain_Model_Detail_Page SHALL display a list of Rules for the Domain_Model.
2. WHEN the user selects a Rule or creates a new Rule, THE Rule_Builder SHALL open with a visual query builder.
3. THE Rule_Builder query builder SHALL display condition rows with field, operator, and value inputs.
4. THE Rule_Builder query builder SHALL support Condition_Groups with AND/OR logical operators.
5. THE Rule_Builder SHALL provide a "View JSON" toggle that switches between the visual builder and a JSON representation of the rule conditions.
6. THE Rule_Builder SHALL display execution parameter fields for failure message, priority level, and timeout.
7. THE Rule_Builder SHALL display a rule dependencies panel showing linked rules and triggers.
8. THE Rule_Builder SHALL provide a "Test Rule" button and a "Save & Deploy" button.
9. IF the user provides an empty failure message, THEN THE Rule_Builder SHALL display a validation error on the failure message field.
10. IF the user provides a timeout value less than or equal to zero, THEN THE Rule_Builder SHALL display a validation error on the timeout field.

### Requirement 8: Domain Modeler Zustand Store

**User Story:** As a developer, I want a Zustand store following the BaseStoreState/BaseStoreActions pattern, so that Domain Modeler state management is consistent with the rest of the application.

#### Acceptance Criteria

1. THE Domain_Modeler_Store SHALL extend BaseStoreState and BaseStoreActions with the Domain_Model type.
2. THE Domain_Modeler_Store SHALL initialize its data from mock generators in `lib/mock/generators/domain-models.ts`.
3. THE Domain_Modeler_Store SHALL provide fetch, create, update, remove, setSelected, and reset actions.
4. THE Domain_Modeler_Store SHALL manage the active tab state for the Domain_Model_Detail_Page.
5. THE Domain_Modeler_Store SHALL manage the list of Events, Rules, Source_Tables, and Semantic_Models for the selected Domain_Model.
6. THE Domain_Modeler_Store SHALL manage Event_Builder wizard step state (step 1 or step 2).
7. THE Domain_Modeler_Store SHALL manage the execution sequence of Actions for the currently edited Event.

### Requirement 9: Mock Data Generation

**User Story:** As a developer, I want mock data for domain models, entities, events, and rules, so that the UI can be developed and tested without a backend.

#### Acceptance Criteria

1. THE Mock_Generator SHALL produce at least 8 Domain_Models representing distinct industries (Healthcare, Insurance, Manufacturing, Retail, Finance, Logistics, Energy, Telecommunications).
2. THE Mock_Generator SHALL produce at least 5 Entities per Domain_Model, each with a name, description, and list of Source_Tables.
3. THE Mock_Generator SHALL produce at least 3 Events per Domain_Model, each with a name, classification, description, and Trigger_Logic conditions.
4. THE Mock_Generator SHALL produce at least 3 Rules per Domain_Model, each with condition rows, execution parameters, and dependency references.
5. THE Mock_Generator SHALL produce at least 2 Semantic_Models per Domain_Model, each with a type (CORE or EVENT), name, and description.
6. THE Mock_Generator SHALL produce Version_History entries for each Domain_Model with version number, date, and change summary.
7. THE Mock_Generator SHALL use the existing `mockId`, `daysAgo`, and `pick` helper functions from `lib/mock/generators/helpers.ts`.
8. THE Mock_Generator SHALL be exported from `lib/mock/generators/index.ts`.

### Requirement 10: Zod Validation Schemas

**User Story:** As a developer, I want Zod schemas for all Domain Modeler forms, so that user input is validated consistently before state updates.

#### Acceptance Criteria

1. THE Event_Schema SHALL validate that event name is a non-empty string with a maximum length of 200 characters.
2. THE Event_Schema SHALL validate that classification is one of a defined set of values (e.g., "business", "system", "integration", "compliance").
3. THE Event_Schema SHALL validate that description is a string with a maximum length of 1000 characters.
4. THE Rule_Schema SHALL validate that failure message is a non-empty string.
5. THE Rule_Schema SHALL validate that priority level is a positive integer between 1 and 10.
6. THE Rule_Schema SHALL validate that timeout is a positive number greater than zero.
7. THE Condition_Schema SHALL validate that each condition row has a non-empty field, a valid operator, and a non-empty value.

### Requirement 11: Screenshot-Accurate UI Layout Fidelity

**User Story:** As a user, I want the Domain Modeler UI to match the provided design screenshots exactly, so that the implementation is visually identical to the approved designs.

#### Acceptance Criteria

1. THE Domain_Model_Listing_Page SHALL render a 3-column card grid (responsive: 1 col mobile, 2 col tablet, 3 col desktop) matching the screenshot layout exactly.
2. EACH Domain_Model card SHALL display a blue square icon at top-left, model name as a bold headline, a multi-line description paragraph, and a footer row with "V{version} • {count} ENTITIES" on the left and an "OPEN MODEL" outlined button on the right — matching the screenshot card layout exactly.
3. THE Domain_Model_Listing_Page header SHALL display "Industry Domain Models" as a display-lg headline with a left blue border accent bar and subtitle text "Explore curated, production-ready data architectures and rule sets tailored for specific vertical markets."
4. THE Domain_Model_Detail_Page header SHALL display tags (e.g., "HLS-CORE", "■ ACTIVE MODEL") above the model name, the model name as a headline-lg, and a multi-line description below — matching the screenshot layout exactly.
5. THE Overview tab stats cards SHALL render in a 2×2 grid on the left with each card showing a label, large numeric value, and a colored delta indicator (e.g., "+24 this week", "Streaming", "100% Mapped", "3 Failing") — matching the screenshot layout exactly.
6. THE Version_History sidebar SHALL render on the right side of the Overview tab as a card with "Version History" header, "VIEW ALL" link, a vertical timeline of version entries (blue dot, version number, date, description, author avatar), and a "COMPARE VERSIONS" button at the bottom — matching the screenshot layout exactly.
7. THE Entity_Map_Page SHALL render with "Source Tables" section on the left (with "+ ADD TABLE" primary button) and "Semantic Models" section on the right (with "🔗 LINK" button), each source table as a card with left blue border, icon, name, database type badge, and column count, and a delete icon — matching the screenshot layout exactly.
8. THE Events tab SHALL render a left sidebar list of registered events (each showing name, version badge, and description) with the selected event highlighted by a left blue border, and the right panel showing the "Edit Event Definition" form — matching the screenshot layout exactly.
9. THE Event_Builder data selection section SHALL render rows with drag handle, source entity dropdown, attribute dropdown, and alias/transformation text input, with "+ ADD ATTRIBUTE" and "≡ ADD FILTER" links below — matching the screenshot layout exactly.
10. THE Event Trigger Logic section SHALL render with "VISUAL BUILDER" and "JSON VIEW" toggle buttons, a "WHEN" label with AND/OR dropdown, and condition rows with field dropdown, operator dropdown, value input, and remove (×) button — matching the screenshot layout exactly.
11. THE Action_Builder SHALL render with "WORKFLOW SETUP" label, "Event Builder" title with step indicator (1 Event Definition → 2 Action Mapping), execution sequence on the left with numbered steps and action type icons, and Action Library on the right with search filter and draggable action items — matching the screenshot layout exactly.
12. THE Rule_Builder SHALL render with model breadcrumb and version badge at top, rule name as headline, description text, "TEST RULE" outlined button and "SAVE & DEPLOY" primary button in the header, "Query Builder" section with left blue border on condition groups, "View JSON" link, condition rows with AND badge between them, execution parameters section (failure message, priority dropdown, timeout input) on the left, and rule dependencies panel on the right — matching the screenshot layout exactly.

### Requirement 12: Theme Support and Design System Compliance

**User Story:** As a user, I want the Domain Modeler to match the application's visual design in both light and dark themes, so that the experience is consistent.

#### Acceptance Criteria

1. THE Domain_Modeler module SHALL use CSS variable design tokens from the Stitch Brutalist Design System for all colors, shadows, and typography.
2. THE Domain_Modeler module SHALL render with 0px border-radius on all rectangular elements, consistent with the brutalist design system.
3. THE Domain_Modeler module SHALL use Space Grotesk for headlines and Manrope for body and label text.
4. THE Domain_Modeler module SHALL use Material Symbols icons via the existing Icon component.
5. THE Domain_Modeler module SHALL render correctly in both Alabaster (light) and Obsidian (dark) themes without hardcoded color values.
6. THE Domain_Modeler module SHALL use the existing shadow-brutalist token for card and panel elevation.

### Requirement 13: Reuse of Existing UI Components

**User Story:** As a developer, I want the Domain Modeler to reuse existing shared components, so that the codebase remains DRY and consistent.

#### Acceptance Criteria

1. THE Domain_Modeler module SHALL use the existing BreadcrumbNav component for page breadcrumbs.
2. THE Domain_Modeler module SHALL use the existing Pagination component for paginated lists.
3. THE Domain_Modeler module SHALL use the existing Icon component for all iconography.
4. THE Domain_Modeler module SHALL use the existing SearchInput and SelectFilter components for search and filter controls.
5. THE Domain_Modeler module SHALL use the existing StatusBadge component for status indicators where applicable.
6. THE Domain_Modeler module SHALL use the existing LoadingSkeleton component for loading states.
7. WHERE the Rule_Builder or Event_Builder requires a code editor, THE Domain_Modeler module SHALL use the Monaco Editor integration already available in the application.
