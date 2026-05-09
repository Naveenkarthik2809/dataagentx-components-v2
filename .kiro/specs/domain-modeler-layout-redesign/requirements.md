# Requirements Document

## Introduction

Redesign the Domain Modeler creation wizard to match the Semantic Model stepper layout pattern. The current 3-step wizard (Entities → Events → Actions) will be consolidated into a 2-step wizard (Entities → Events & Actions). Each step will adopt a left-sidebar / right-content split layout inspired by the Semantic Architect's `StepRelations` component. The sidebar will display completed wizard steps, the layout will be compact with tighter spacing, and all wizard state will be fully managed through Zustand stores.

## Glossary

- **Creation_Wizard**: The multi-step flow used to create or edit a Domain Model, accessed via `/models/domain-models/entities?mode=new` or `?mode=edit`
- **Stepper_Bar**: The horizontal bar at the top of the wizard that displays step indicators, navigation buttons, and deploy/save actions (component: `CreationStepper`)
- **Domain_Modeler_Sidebar**: The fixed left sidebar navigation component (`DomainModelerSidebar`) that shows branding, model links, and wizard step navigation
- **Step_Panel**: The left-side narrow panel within a wizard step page that contains an item list and an add button, modeled after the `StepRelations` nav panel
- **Content_Area**: The right-side main area within a wizard step page where the user configures or edits the selected item
- **Model_Creation_Store**: The Zustand store (`useModelCreationStore`) that holds all creation wizard state including current step, model name, selected tables, events, and actions
- **Domain_Modeler_Store**: The Zustand store (`useDomainModelerStore`) that holds persisted Domain Model CRUD data
- **Completed_Step_Indicator**: A visual element in the Domain_Modeler_Sidebar that shows the name and icon of a wizard step that has been completed
- **Sub_Step**: A nested tab or toggle within a single wizard step that allows switching between related concerns (e.g., Events sub-step and Actions sub-step within Step 2)

## Requirements

### Requirement 1: Two-Step Wizard Structure

**User Story:** As a data engineer, I want the Domain Model creation wizard to have only two steps instead of three, so that the workflow is simpler and events and actions are logically grouped together.

#### Acceptance Criteria

1. THE Creation_Wizard SHALL present exactly two top-level steps: Step 1 labeled "Entities" and Step 2 labeled "Events & Actions"
2. WHEN the user navigates to Step 2, THE Creation_Wizard SHALL display Sub_Step tabs or toggles for "Events" and "Actions" within the same page
3. THE Stepper_Bar SHALL display two step indicators corresponding to "Entities" and "Events & Actions"
4. WHEN the user completes Step 1 and proceeds, THE Creation_Wizard SHALL navigate to the Step 2 page at the route `/models/domain-models/events-actions`
5. THE Creation_Wizard SHALL remove the separate `/models/domain-models/actions` route for wizard mode and consolidate its content into the Step 2 page

### Requirement 2: Left-Sidebar / Right-Content Layout for Step 1 (Entities)

**User Story:** As a data engineer, I want the Entities step to have a left panel listing connections and a right panel for table selection, so that the layout matches the Semantic Model stepper pattern.

#### Acceptance Criteria

1. WHEN the user is on Step 1 in wizard mode, THE Creation_Wizard SHALL display a left Step_Panel with a fixed width of `w-60` containing the list of available connections and an "Add Connection" button
2. WHEN the user selects a connection in the Step_Panel, THE Content_Area SHALL display the tables available from that connection for selection
3. THE Step_Panel SHALL display each connection as a selectable list item showing the connection name and connector type
4. WHEN a connection is selected, THE Step_Panel SHALL visually highlight the active connection with a left border accent and background change
5. THE Content_Area SHALL occupy the remaining horizontal space to the right of the Step_Panel
6. THE Step 1 page SHALL retain mock connection and table data for demonstration purposes

### Requirement 3: Left-Sidebar / Right-Content Layout for Step 2 (Events & Actions)

**User Story:** As a data engineer, I want the combined Events & Actions step to have a left panel listing events or actions and a right panel for editing, so that the layout is consistent with Step 1 and the Semantic Model pattern.

#### Acceptance Criteria

1. WHEN the user is on Step 2 in wizard mode, THE Creation_Wizard SHALL display a left Step_Panel with a fixed width of `w-60` containing a list of defined events or actions depending on the active Sub_Step
2. WHEN the "Events" Sub_Step is active, THE Step_Panel SHALL list all defined events and provide an "Add Event" button
3. WHEN the "Actions" Sub_Step is active, THE Step_Panel SHALL list all defined action steps and provide an "Add Action" button
4. WHEN the user selects an event from the Step_Panel, THE Content_Area SHALL display the event editor form with name, classification, description, and trigger conditions
5. WHEN the user selects an action from the Step_Panel, THE Content_Area SHALL display the action configuration form corresponding to the action type
6. THE Step 2 page SHALL NOT contain hardcoded mock data; all items SHALL be created by the user through the interface

### Requirement 4: Completed Step Display in Sidebar

**User Story:** As a data engineer, I want to see which wizard steps I have completed in the left sidebar, so that I can track my progress through the creation flow.

#### Acceptance Criteria

1. WHEN a wizard step is completed, THE Domain_Modeler_Sidebar SHALL display a Completed_Step_Indicator showing the step name and an icon
2. THE Completed_Step_Indicator SHALL use the icon "database" for the Entities step and "bolt" for the Events & Actions step
3. WHILE the Creation_Wizard is active, THE Domain_Modeler_Sidebar SHALL display the list of Completed_Step_Indicators below the model name section
4. WHEN the user is on Step 2, THE Domain_Modeler_Sidebar SHALL show Step 1 "Entities" as a Completed_Step_Indicator
5. THE Completed_Step_Indicator for the currently active step SHALL be visually distinguished with a primary color highlight and left border accent

### Requirement 5: Zustand State Management for All Wizard State

**User Story:** As a data engineer, I want all wizard interactions to be stored in Zustand so that the pages are fully functional and state persists across step navigation.

#### Acceptance Criteria

1. THE Model_Creation_Store SHALL manage the current step number, model name, selected connection ID, selected table IDs, events list, selected event ID, actions list, and active Sub_Step identifier
2. WHEN the user switches between Sub_Steps in Step 2, THE Model_Creation_Store SHALL persist the active Sub_Step so that returning to Step 2 restores the last viewed Sub_Step
3. WHEN the user navigates between steps, THE Model_Creation_Store SHALL retain all previously entered data without loss
4. THE Model_Creation_Store SHALL expose a `completedSteps` set that tracks which steps have been completed
5. WHEN the user proceeds from Step 1 to Step 2, THE Model_Creation_Store SHALL add Step 1 to the `completedSteps` set
6. THE Model_Creation_Store SHALL expose validation for the updated two-step structure: Step 1 validates model name and table selection, Step 2 validates at least one event and one action exist

### Requirement 6: Compact Layout with Reduced Spacing

**User Story:** As a data engineer, I want the Domain Modeler wizard pages to be compact with tighter spacing, so that more content is visible without scrolling.

#### Acceptance Criteria

1. THE Creation_Wizard pages SHALL use padding of `p-3` or `p-4` instead of `p-6` or `p-8` for panel containers and form sections
2. THE Step_Panel items SHALL use vertical padding of `py-2` and horizontal padding of `px-3` for list items
3. THE Stepper_Bar SHALL use compact padding of `px-3 py-1.5` matching the Semantic Model stepper dimensions
4. THE Content_Area form fields SHALL use spacing gaps of `gap-3` or `gap-4` instead of `gap-6` or `gap-8`
5. THE Creation_Wizard header sections SHALL use bottom margin of `mb-4` instead of `mb-8`
6. THE Step_Panel SHALL have no excess whitespace between the item list and the add button

### Requirement 7: Stepper Bar Navigation Update

**User Story:** As a data engineer, I want the stepper bar to reflect the new two-step structure with correct navigation, so that I can move between steps accurately.

#### Acceptance Criteria

1. THE Stepper_Bar SHALL display exactly two step indicators: Step 1 "Entities" and Step 2 "Events & Actions"
2. WHEN the user clicks the "Next" button on Step 1, THE Stepper_Bar SHALL validate Step 1 and navigate to Step 2
3. WHEN the user clicks the "Back" button on Step 2, THE Stepper_Bar SHALL navigate back to Step 1
4. WHEN the user is on Step 2, THE Stepper_Bar SHALL display a "Deploy Model" (or "Save Model" in edit mode) button instead of "Next"
5. WHEN the user clicks "Deploy Model", THE Stepper_Bar SHALL validate both steps and push the model to the Domain_Modeler_Store
6. THE Stepper_Bar SHALL display the last auto-saved timestamp from the Model_Creation_Store

### Requirement 8: Route Consolidation

**User Story:** As a data engineer, I want the wizard routes to reflect the new two-step structure, so that URLs are clean and consistent.

#### Acceptance Criteria

1. THE Creation_Wizard SHALL use the route `/models/domain-models/entities?mode=new` for Step 1
2. THE Creation_Wizard SHALL use the route `/models/domain-models/events-actions?mode=new` for Step 2
3. WHEN the user navigates to `/models/domain-models/actions?mode=new`, THE Creation_Wizard SHALL redirect to `/models/domain-models/events-actions?mode=new`
4. THE Domain_Modeler_Sidebar navigation items in wizard mode SHALL link to the two consolidated routes
5. IF the user navigates to the old `/models/domain-models/events?mode=new` route, THEN THE Creation_Wizard SHALL redirect to `/models/domain-models/events-actions?mode=new`
