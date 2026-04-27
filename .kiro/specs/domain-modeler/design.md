# Design Document: Domain Modeler

## Overview

The Domain Modeler is a new module within the DataAgentX frontend that enables users to browse, inspect, and configure industry-standard domain models. It lives under the existing Models navigation section at `/models/domain-models/` and follows all established application patterns: Zustand stores extending `BaseStoreState<T> & BaseStoreActions<T>`, mock data generators in `lib/mock/generators/`, Zod validation schemas in `lib/schemas/`, and the Stitch Brutalist Design System with 0px border-radius, CSS variable tokens, and brutalist shadows.

The module consists of four primary views:
1. **Listing Page** — Card grid of all domain models with search, filter, sort, pagination
2. **Detail Page** — Tabbed view (Overview, Entities & Models, Events, Rules) for a single domain model
3. **Event Builder** — Two-step wizard for defining events with trigger logic and action sequences
4. **Rule Builder** — Visual query builder with JSON toggle, execution parameters, and dependency tracking

All data is mock-driven. No backend integration is required.

## Architecture

```mermaid
graph TD
    subgraph "App Router"
        A["/models/domain-models"] --> B["Listing Page"]
        A --> C["/models/domain-models/[id]"]
        C --> D["Detail Page"]
        D --> D1["Overview Tab"]
        D --> D2["Entities & Models Tab"]
        D --> D3["Events Tab"]
        D --> D4["Rules Tab"]
        D3 --> E["Event Builder"]
        D4 --> F["Rule Builder"]
    end

    subgraph "State Management"
        G["domain-modeler-store.ts"] --> H["BaseStoreState<DomainModel>"]
        G --> I["BaseStoreActions<DomainModel>"]
        G --> J["UI State (activeTab, wizardStep, etc.)"]
    end

    subgraph "Data Layer"
        K["lib/mock/generators/domain-models.ts"] --> L["DomainModel[]"]
        K --> M["Entity[], Event[], Rule[], SemanticModel[]"]
        N["lib/schemas/domain-model.ts"] --> O["eventSchema, ruleSchema, conditionSchema"]
    end

    subgraph "Shared UI"
        P["BreadcrumbNav"]
        Q["Pagination"]
        R["SearchInput / SelectFilter"]
        S["Icon / StatusBadge"]
        T["LoadingSkeleton"]
        U["Monaco Editor"]
    end

    B --> G
    D --> G
    E --> G
    F --> G
    G --> K
    E --> N
    F --> N
```

### Key Design Decisions

1. **Single Zustand store** — All domain modeler state lives in one store (`domain-modeler-store.ts`) following the `BaseStoreState<DomainModel> & BaseStoreActions<DomainModel>` pattern, extended with UI-specific state (active tab, wizard step, action sequence). This mirrors the `semantic-architect` store pattern for complex modules.

2. **Flat mock data with nested references** — Domain models contain inline arrays of entities, events, rules, and semantic models. This avoids join logic in the frontend and keeps the mock generator simple.

3. **URL-driven pagination** — The listing page uses `useUrlState` with a Zod schema for `page`, `pageSize`, `search`, `category`, and `sort` parameters, consistent with the agents library page pattern.

4. **Condition group data structure** — Both trigger logic (events) and rule conditions share the same `ConditionGroup` type, enabling reuse of the visual query builder component.

5. **Component colocation** — All domain modeler components live in `components/domain-modeler/` following the `components/semantic-architect/` pattern.

## Components and Interfaces

### File/Folder Structure

```
frontend/
├── app/(authenticated)/models/domain-models/
│   ├── page.tsx                          # Listing page
│   └── [id]/
│       └── page.tsx                      # Detail page (tabs + builders)
├── components/domain-modeler/
│   ├── domain-model-card.tsx             # Card for listing grid
│   ├── domain-model-header.tsx           # Detail page header (tags, name, description)
│   ├── overview-tab.tsx                  # Overview tab content
│   ├── stats-card.tsx                    # Individual stats card
│   ├── version-history-sidebar.tsx       # Version history timeline
│   ├── entity-map-tab.tsx               # Entities & Models tab
│   ├── source-table-card.tsx            # Source table card with blue left border
│   ├── semantic-model-card.tsx          # Semantic model card with type badge
│   ├── events-tab.tsx                   # Events tab with sidebar list + builder
│   ├── event-builder.tsx                # Two-step event wizard
│   ├── event-definition-form.tsx        # Step 1: event name, classification, description
│   ├── data-selection-builder.tsx       # Data selection rows (entity, attribute, alias)
│   ├── trigger-logic-builder.tsx        # Trigger logic visual builder + JSON toggle
│   ├── condition-group.tsx              # Reusable AND/OR condition group
│   ├── condition-row.tsx                # Single condition (field, operator, value)
│   ├── action-builder.tsx              # Step 2: action sequence + library
│   ├── action-sequence-item.tsx        # Single action in execution sequence
│   ├── action-library-panel.tsx        # Available action types panel
│   ├── rules-tab.tsx                   # Rules tab with list + builder
│   └── rule-builder.tsx                # Rule editor (query builder, JSON, params, deps)
├── lib/mock/generators/
│   └── domain-models.ts                # Mock data generator
├── lib/schemas/
│   └── domain-model.ts                 # Zod validation schemas
└── stores/
    └── domain-modeler-store.ts          # Zustand store
```

### Route Structure

| Route | Page | Description |
|-------|------|-------------|
| `/models/domain-models` | `app/(authenticated)/models/domain-models/page.tsx` | Listing page with card grid |
| `/models/domain-models/[id]` | `app/(authenticated)/models/domain-models/[id]/page.tsx` | Detail page with tabs |

### Navigation Integration

Add to `lib/navigation.ts` under the Models section children:

```typescript
{ label: "Domain Models", href: "/models/domain-models", resource: "models.domain-models" }
```

Update `SYSTEM_DIVIDER_INDEX` if needed (currently 9, should remain 9 since this is a child, not a new top-level section).


### Component Hierarchy Per Page

#### 1. Listing Page (`/models/domain-models`)

```
DomainModelsListingPage
├── BreadcrumbNav
├── PageHeader
│   ├── div.border-l-4.border-primary (accent bar)
│   │   ├── h1.font-headline.text-display-lg "Industry Domain Models"
│   │   └── p.font-body.text-body-md.text-on-surface-variant (subtitle)
│   └── button.bg-primary.text-on-primary.shadow-brutalist "+ NEW MODEL"
├── SearchFilterBar
│   ├── SearchInput (placeholder: "Search domain models…")
│   ├── SelectFilter (label: "Industry", options: all industries)
│   └── SelectFilter (label: "Sort By", options: name/version/entities)
├── div.grid.grid-cols-1.sm:grid-cols-2.lg:grid-cols-3.gap-4
│   └── DomainModelCard[] (one per paginated model)
│       ├── div.bg-surface-container-lowest.shadow-brutalist.p-5
│       │   ├── div.flex.items-start.gap-3
│       │   │   ├── div.w-10.h-10.bg-primary.flex.items-center.justify-center
│       │   │   │   └── Icon(name="account_tree", className="text-on-primary")
│       │   │   └── div.flex-1
│       │   │       ├── span.font-headline.text-title-md (model name)
│       │   │       └── p.font-body.text-body-sm.text-on-surface-variant (description, 2-line clamp)
│       │   └── div.flex.items-center.justify-between.mt-4.pt-3.border-t.border-outline-variant/50
│       │       ├── span.font-label.text-label-sm.uppercase.tracking-widest.text-on-surface-variant
│       │       │   "V{version} • {entityCount} ENTITIES"
│       │       └── button.border-2.border-primary.text-primary.px-3.py-1.font-label.text-label-sm.uppercase.tracking-widest
│       │           "OPEN MODEL"
└── Pagination
```

#### 2. Detail Page — Overview Tab (`/models/domain-models/[id]`)

```
DomainModelDetailPage
├── BreadcrumbNav
├── DomainModelHeader
│   ├── div.flex.items-center.gap-2.mb-2
│   │   ├── span.bg-primary.text-on-primary.px-2.py-0.5.font-label.text-label-sm.uppercase (tag: "HLS-CORE")
│   │   └── span.bg-surface-container-high.text-on-surface-variant.px-2.py-0.5.font-label.text-label-sm.uppercase
│   │       "■ ACTIVE MODEL"
│   ├── h1.font-headline.text-headline-lg.text-on-surface (model name)
│   └── p.font-body.text-body-md.text-on-surface-variant.mt-2 (description)
├── TabBar
│   ├── button[active].border-b-2.border-primary.text-primary "Overview"
│   ├── button.text-on-surface-variant "Entities & Models"
│   ├── button.text-on-surface-variant "Events"
│   └── button.text-on-surface-variant "Rules"
├── OverviewTab (when active)
│   ├── div.flex.gap-6
│   │   ├── div.flex-1 (left: stats grid)
│   │   │   └── div.grid.grid-cols-2.gap-4
│   │   │       ├── StatsCard (label: "Total Entities", value: count, delta: "+24 this week", deltaColor: "text-primary")
│   │   │       ├── StatsCard (label: "Active Events", value: count, delta: "Streaming", deltaColor: "text-tertiary")
│   │   │       ├── StatsCard (label: "Semantic Models", value: count, delta: "100% Mapped", deltaColor: "text-tertiary")
│   │   │       └── StatsCard (label: "Conformance Rules", value: count, delta: "3 Failing", deltaColor: "text-error")
│   │   └── div.w-80 (right: version history)
│   │       └── VersionHistorySidebar
│   │           ├── div.bg-surface-container-lowest.shadow-brutalist.p-5
│   │           │   ├── div.flex.items-center.justify-between.mb-4
│   │           │   │   ├── h3.font-headline.text-title-md "Version History"
│   │           │   │   └── button.font-label.text-label-sm.text-primary.uppercase "VIEW ALL"
│   │           │   ├── div.flex.flex-col.gap-4 (timeline)
│   │           │   │   └── VersionEntry[]
│   │           │   │       ├── div.flex.gap-3
│   │           │   │       │   ├── div.relative (timeline dot + line)
│   │           │   │       │   │   ├── div.w-3.h-3.bg-primary.rounded-full
│   │           │   │       │   │   └── div.absolute.w-0.5.h-full.bg-outline-variant (line)
│   │           │   │       │   └── div.flex-1
│   │           │   │       │       ├── span.font-headline.text-label-md "V{version}"
│   │           │   │       │       ├── span.font-label.text-label-sm.text-on-surface-variant (date)
│   │           │   │       │       ├── p.font-body.text-body-sm (description)
│   │           │   │       │       └── div.flex.items-center.gap-1 (author avatar + name)
│   │           │   └── button.w-full.border-2.border-primary.text-primary.py-2.font-label.text-label-sm.uppercase
│   │           │       "COMPARE VERSIONS"
```

**StatsCard component structure:**
```
StatsCard
├── div.bg-surface-container-lowest.shadow-brutalist.p-5
│   ├── span.font-label.text-label-sm.uppercase.tracking-widest.text-on-surface-variant (label)
│   ├── span.font-headline.text-headline-md.text-on-surface (value)
│   └── span.font-label.text-label-sm.{deltaColor} (delta text)
```

#### 3. Detail Page — Entities & Models Tab

```
EntityMapTab
├── div.flex.gap-6
│   ├── div.flex-1 (left: Source Tables)
│   │   ├── div.flex.items-center.justify-between.mb-4
│   │   │   ├── h3.font-headline.text-title-md "Source Tables"
│   │   │   └── button.bg-primary.text-on-primary.px-3.py-1.5.font-label.text-label-sm.uppercase.shadow-brutalist
│   │   │       Icon(name="add") "+ ADD TABLE"
│   │   └── div.flex.flex-col.gap-3
│   │       └── SourceTableCard[]
│   │           ├── div.bg-surface-container-lowest.shadow-brutalist.border-l-4.border-primary.p-4
│   │           │   ├── div.flex.items-center.gap-3
│   │           │   │   ├── Icon(name="table_chart", className="text-primary")
│   │           │   │   ├── div.flex-1
│   │           │   │   │   ├── span.font-headline.text-body-md (table name)
│   │           │   │   │   └── div.flex.items-center.gap-2
│   │           │   │   │       ├── span.bg-surface-container-high.px-2.py-0.5.font-label.text-label-sm.uppercase (db type)
│   │           │   │   │       └── span.font-label.text-label-sm.text-on-surface-variant "{n} columns"
│   │           │   │   └── button.text-on-surface-variant.hover:text-error
│   │           │   │       Icon(name="delete_outline")
│   ├── div.flex.flex-col.items-center.justify-center.px-4 (center: link indicators)
│   │   └── Icon(name="link") (repeated per link)
│   └── div.flex-1 (right: Semantic Models)
│       ├── div.flex.items-center.justify-between.mb-4
│       │   ├── h3.font-headline.text-title-md "Semantic Models"
│       │   └── button.border-2.border-primary.text-primary.px-3.py-1.5.font-label.text-label-sm.uppercase
│       │       "🔗 LINK"
│       └── div.flex.flex-col.gap-3
│           └── SemanticModelCard[]
│               ├── div.bg-surface-container-lowest.shadow-brutalist.p-4
│               │   ├── div.flex.items-center.gap-2.mb-2
│               │   │   ├── span.bg-primary.text-on-primary.px-2.py-0.5.font-label.text-label-sm.uppercase (type: "CORE" or "EVENT")
│               │   │   └── span.font-headline.text-body-md (model name)
│               │   └── p.font-body.text-body-sm.text-on-surface-variant (description)
```

#### 4. Detail Page — Events Tab + Event Builder

```
EventsTab
├── div.flex.gap-0.h-full
│   ├── div.w-72.border-r.border-outline-variant.overflow-y-auto (left: event sidebar)
│   │   ├── div.p-4
│   │   │   └── button.w-full.bg-primary.text-on-primary.py-2.font-label.text-label-sm.uppercase.shadow-brutalist
│   │   │       "+ NEW EVENT"
│   │   └── div.flex.flex-col
│   │       └── EventListItem[] (one per event)
│   │           ├── div.p-4.border-b.border-outline-variant/50.cursor-pointer
│   │           │   [selected: .border-l-4.border-primary.bg-surface-container-low]
│   │           │   ├── div.flex.items-center.justify-between
│   │           │   │   ├── span.font-headline.text-body-md (event name)
│   │           │   │   └── span.bg-surface-container-high.px-2.py-0.5.font-label.text-label-sm.uppercase (version)
│   │           │   └── p.font-body.text-body-sm.text-on-surface-variant.mt-1 (description, 1-line clamp)
│   └── div.flex-1.overflow-y-auto (right: event builder)
│       └── EventBuilder
│           ├── div.p-6
│           │   ├── div.flex.items-center.gap-2.mb-6 (step indicator)
│           │   │   ├── span.font-label.text-label-sm.uppercase.tracking-widest.text-on-surface-variant "WORKFLOW SETUP"
│           │   │   └── div.flex.items-center.gap-2
│           │   │       ├── span[active].bg-primary.text-on-primary.w-6.h-6.flex.items-center.justify-center.font-label.text-label-sm "1"
│           │   │       ├── span.font-label.text-label-sm "Event Definition"
│           │   │       ├── span.text-on-surface-variant "→"
│           │   │       ├── span[inactive].bg-surface-container-high.text-on-surface-variant.w-6.h-6.flex.items-center.justify-center.font-label.text-label-sm "2"
│           │   │       └── span.font-label.text-label-sm.text-on-surface-variant "Action Mapping"
│           │   ├── h2.font-headline.text-headline-md.mb-6 "Edit Event Definition" / "Action Builder"
│           │   ├── [Step 1] EventDefinitionForm
│           │   │   ├── div.flex.flex-col.gap-4
│           │   │   │   ├── FormField (label: "Event Name", input: text)
│           │   │   │   ├── FormField (label: "Classification", input: select dropdown)
│           │   │   │   └── FormField (label: "Description", input: textarea)
│           │   │   ├── DataSelectionBuilder
│           │   │   │   ├── div.mt-6
│           │   │   │   │   ├── h3.font-headline.text-title-md.mb-4 "Data Selection"
│           │   │   │   │   ├── div.flex.gap-0.mb-4 (mode tabs)
│           │   │   │   │   │   ├── button[active].bg-primary.text-on-primary "Query Builder"
│           │   │   │   │   │   ├── button.bg-surface-container-high.text-on-surface-variant "SQL"
│           │   │   │   │   │   └── button.bg-surface-container-high.text-on-surface-variant "AI"
│           │   │   │   │   ├── div.flex.flex-col.gap-2 (attribute rows)
│           │   │   │   │   │   └── DataSelectionRow[]
│           │   │   │   │   │       ├── div.flex.items-center.gap-2.bg-surface-container-low.p-3
│           │   │   │   │   │       │   ├── Icon(name="drag_indicator", className="text-on-surface-variant cursor-grab")
│           │   │   │   │   │       │   ├── select (Source Entity)
│           │   │   │   │   │       │   ├── select (Attribute)
│           │   │   │   │   │       │   └── input (Alias / Transformation)
│           │   │   │   │   └── div.flex.gap-4.mt-2
│           │   │   │   │       ├── button.text-primary.font-label.text-label-sm.uppercase "+ ADD ATTRIBUTE"
│           │   │   │   │       └── button.text-on-surface-variant.font-label.text-label-sm.uppercase "≡ ADD FILTER"
│           │   │   └── TriggerLogicBuilder
│           │   │       ├── div.mt-6
│           │   │       │   ├── div.flex.items-center.justify-between.mb-4
│           │   │       │   │   ├── h3.font-headline.text-title-md "Trigger Logic"
│           │   │       │   │   └── div.flex.gap-0 (toggle)
│           │   │       │   │       ├── button[active].bg-primary.text-on-primary.px-3.py-1.font-label.text-label-sm.uppercase "VISUAL BUILDER"
│           │   │       │   │       └── button.bg-surface-container-high.text-on-surface-variant.px-3.py-1.font-label.text-label-sm.uppercase "JSON VIEW"
│           │   │       │   └── ConditionGroup (visual mode)
│           │   │       │       ├── div.border-l-4.border-primary.pl-4
│           │   │       │       │   ├── div.flex.items-center.gap-2.mb-3
│           │   │       │       │   │   ├── span.font-label.text-label-sm.uppercase.text-on-surface-variant "WHEN"
│           │   │       │       │   │   └── select.bg-surface-container-high.px-2.py-1.font-label.text-label-sm (AND/OR)
│           │   │       │       │   └── div.flex.flex-col.gap-2
│           │   │       │       │       └── ConditionRow[]
│           │   │       │       │           ├── div.flex.items-center.gap-2
│           │   │       │       │           │   ├── select (field)
│           │   │       │       │           │   ├── select (operator)
│           │   │       │       │           │   ├── input (value)
│           │   │       │       │           │   └── button.text-on-surface-variant.hover:text-error "×"
│           │   │       │       └── button.text-primary.font-label.text-label-sm.uppercase.mt-2 "+ ADD CONDITION"
│           │   └── div.flex.justify-end.gap-3.mt-6
│           │       ├── button.border-2.border-outline.text-on-surface.px-4.py-2.font-label.text-label-sm.uppercase "CANCEL"
│           │       └── button.bg-primary.text-on-primary.px-4.py-2.font-label.text-label-sm.uppercase.shadow-brutalist "NEXT: ACTIONS →"
│           │   ├── [Step 2] ActionBuilder
│           │   │   ├── div.flex.gap-6
│           │   │   │   ├── div.flex-1 (left: execution sequence)
│           │   │   │   │   ├── h3.font-headline.text-title-md.mb-4 "Execution Sequence"
│           │   │   │   │   └── div.flex.flex-col.gap-2
│           │   │   │   │       └── ActionSequenceItem[]
│           │   │   │   │           ├── div.flex.items-center.gap-3.bg-surface-container-low.p-3.shadow-brutalist
│           │   │   │   │           │   ├── span.w-6.h-6.bg-primary.text-on-primary.flex.items-center.justify-center.font-label.text-label-sm (ordinal)
│           │   │   │   │           │   ├── Icon (action type icon)
│           │   │   │   │           │   ├── span.font-body.text-body-md.flex-1 (action label)
│           │   │   │   │           │   ├── Icon(name="drag_indicator", className="text-on-surface-variant cursor-grab")
│           │   │   │   │           │   └── button.text-on-surface-variant.hover:text-error Icon(name="close")
│           │   │   │   └── div.w-72 (right: action library)
│           │   │   │       └── ActionLibraryPanel
│           │   │   │           ├── div.bg-surface-container-lowest.shadow-brutalist.p-4
│           │   │   │           │   ├── h3.font-headline.text-title-md.mb-3 "Action Library"
│           │   │   │           │   ├── SearchInput (placeholder: "Search actions…")
│           │   │   │           │   └── div.flex.flex-col.gap-2.mt-3
│           │   │   │           │       └── ActionLibraryItem[]
│           │   │   │           │           ├── div.flex.items-center.gap-3.p-3.bg-surface-container-low.cursor-pointer.hover:bg-surface-container
│           │   │   │           │           │   ├── Icon (action type icon)
│           │   │   │           │           │   ├── div.flex-1
│           │   │   │           │           │   │   ├── span.font-headline.text-body-md (action name)
│           │   │   │           │           │   │   └── p.font-body.text-body-sm.text-on-surface-variant (description)
│           │   │   │           │           │   └── Icon(name="add_circle_outline", className="text-primary")
```

#### 5. Rules Tab + Rule Builder

```
RulesTab
├── div.flex.gap-0.h-full
│   ├── div.w-72.border-r.border-outline-variant (left: rule list)
│   │   ├── div.p-4
│   │   │   └── button.w-full.bg-primary.text-on-primary.py-2.font-label.text-label-sm.uppercase.shadow-brutalist
│   │   │       "+ NEW RULE"
│   │   └── div.flex.flex-col
│   │       └── RuleListItem[]
│   └── div.flex-1.overflow-y-auto (right: rule builder)
│       └── RuleBuilder
│           ├── div.p-6
│           │   ├── div.flex.items-center.gap-2.mb-2 (breadcrumb + version)
│           │   │   ├── span.font-label.text-label-sm.text-on-surface-variant (model name)
│           │   │   ├── span.text-on-surface-variant "/"
│           │   │   └── span.bg-surface-container-high.px-2.py-0.5.font-label.text-label-sm.uppercase (version)
│           │   ├── div.flex.items-center.justify-between.mb-6
│           │   │   ├── div
│           │   │   │   ├── h2.font-headline.text-headline-md (rule name)
│           │   │   │   └── p.font-body.text-body-sm.text-on-surface-variant.mt-1 (description)
│           │   │   └── div.flex.gap-3
│           │   │       ├── button.border-2.border-primary.text-primary.px-4.py-2.font-label.text-label-sm.uppercase "TEST RULE"
│           │   │       └── button.bg-primary.text-on-primary.px-4.py-2.font-label.text-label-sm.uppercase.shadow-brutalist "SAVE & DEPLOY"
│           │   ├── div.flex.gap-6
│           │   │   ├── div.flex-1 (left: query builder + execution params)
│           │   │   │   ├── div.mb-6
│           │   │   │   │   ├── div.flex.items-center.justify-between.mb-4
│           │   │   │   │   │   ├── h3.font-headline.text-title-md "Query Builder"
│           │   │   │   │   │   └── button.text-primary.font-label.text-label-sm.uppercase "View JSON"
│           │   │   │   │   └── ConditionGroup (same component as trigger logic)
│           │   │   │   └── div
│           │   │   │       ├── h3.font-headline.text-title-md.mb-4 "Execution Parameters"
│           │   │   │       └── div.flex.flex-col.gap-4
│           │   │   │           ├── FormField (label: "Failure Message", input: text)
│           │   │   │           ├── FormField (label: "Priority Level", input: select 1-10)
│           │   │   │           └── FormField (label: "Timeout (seconds)", input: number)
│           │   │   └── div.w-72 (right: dependencies)
│           │   │       └── div.bg-surface-container-lowest.shadow-brutalist.p-4
│           │   │           ├── h3.font-headline.text-title-md.mb-3 "Rule Dependencies"
│           │   │           └── div.flex.flex-col.gap-2
│           │   │               └── DependencyItem[]
│           │   │                   ├── div.flex.items-center.gap-2.p-2.bg-surface-container-low
│           │   │                   │   ├── Icon (type icon)
│           │   │                   │   ├── span.font-body.text-body-sm (dependency name)
│           │   │                   │   └── span.font-label.text-label-sm.text-on-surface-variant (type label)
```


## Data Models

### TypeScript Types (`lib/mock/generators/domain-models.ts`)

```typescript
// ── Core Types ──────────────────────────────────────────────────────────────

export type IndustryCategory =
  | "healthcare"
  | "insurance"
  | "manufacturing"
  | "retail"
  | "finance"
  | "logistics"
  | "energy"
  | "telecommunications";

export type EventClassification = "business" | "system" | "integration" | "compliance";

export type SemanticModelType = "CORE" | "EVENT";

export type ConditionOperator =
  | "equals"
  | "not_equals"
  | "greater_than"
  | "less_than"
  | "contains"
  | "starts_with"
  | "ends_with"
  | "in"
  | "not_in"
  | "is_null"
  | "is_not_null";

export type LogicalOperator = "AND" | "OR";

export type ActionType =
  | "apply_rule"
  | "update_query"
  | "trigger_event"
  | "execute_python"
  | "call_webhook";

export type DatabaseType = "PostgreSQL" | "MySQL" | "Snowflake" | "BigQuery" | "Redshift" | "MongoDB";

// ── Condition Types (shared between events and rules) ───────────────────────

export interface Condition {
  id: string;
  field: string;
  operator: ConditionOperator;
  value: string;
}

export interface ConditionGroup {
  id: string;
  logicalOperator: LogicalOperator;
  conditions: Condition[];
}

// ── Source Table ─────────────────────────────────────────────────────────────

export interface SourceTable {
  id: string;
  name: string;
  databaseType: DatabaseType;
  columnCount: number;
  linkedSemanticModelId: string | null;
}

// ── Semantic Model ──────────────────────────────────────────────────────────

export interface SemanticModel {
  id: string;
  type: SemanticModelType;
  name: string;
  description: string;
}

// ── Entity ──────────────────────────────────────────────────────────────────

export interface Entity {
  id: string;
  name: string;
  description: string;
  sourceTables: SourceTable[];
}

// ── Data Selection Row (Event Builder) ──────────────────────────────────────

export interface DataSelectionRow {
  id: string;
  sourceEntity: string;
  attribute: string;
  alias: string;
}

// ── Event ───────────────────────────────────────────────────────────────────

export interface DomainEvent {
  id: string;
  name: string;
  classification: EventClassification;
  description: string;
  version: string;
  dataSelection: DataSelectionRow[];
  triggerLogic: ConditionGroup;
  actions: EventAction[];
}

// ── Action ──────────────────────────────────────────────────────────────────

export interface EventAction {
  id: string;
  type: ActionType;
  label: string;
  config: Record<string, unknown>;
  order: number;
}

// ── Rule ────────────────────────────────────────────────────────────────────

export interface RuleDependency {
  id: string;
  name: string;
  type: "rule" | "trigger" | "event";
}

export interface DomainRule {
  id: string;
  name: string;
  description: string;
  version: string;
  conditionGroup: ConditionGroup;
  failureMessage: string;
  priority: number;
  timeoutSeconds: number;
  dependencies: RuleDependency[];
}

// ── Version History ─────────────────────────────────────────────────────────

export interface VersionEntry {
  version: string;
  date: string;
  description: string;
  author: string;
}

// ── Domain Model (top-level) ────────────────────────────────────────────────

export interface DomainModel {
  id: string;
  name: string;
  description: string;
  industry: IndustryCategory;
  version: string;
  icon: string;
  tags: string[];
  entities: Entity[];
  events: DomainEvent[];
  rules: DomainRule[];
  semanticModels: SemanticModel[];
  versionHistory: VersionEntry[];
  createdAt: string;
  updatedAt: string;
}
```

### Zustand Store (`stores/domain-modeler-store.ts`)

```typescript
import { create } from "zustand";
import { mockClient } from "@/lib/api/mock-client";
import {
  domainModels as seedModels,
  type DomainModel,
  type DomainEvent,
  type DomainRule,
  type EventAction,
  type ActionType,
  type ConditionGroup,
} from "@/lib/mock/generators";
import type { BaseStoreState, BaseStoreActions } from "./types";

// ── Tab & Wizard Types ──────────────────────────────────────────────────────

export type DetailTab = "overview" | "entities" | "events" | "rules";
export type EventBuilderStep = 1 | 2;
export type TriggerViewMode = "visual" | "json";
export type DataSelectionMode = "query-builder" | "sql" | "ai";

// ── Store Interface ─────────────────────────────────────────────────────────

interface DomainModelerUIState {
  // Detail page
  activeTab: DetailTab;

  // Event builder
  eventBuilderStep: EventBuilderStep;
  editingEvent: DomainEvent | null;
  triggerViewMode: TriggerViewMode;
  dataSelectionMode: DataSelectionMode;

  // Rule builder
  editingRule: DomainRule | null;
  ruleJsonViewOpen: boolean;

  // Action sequence (for event builder step 2)
  actionSequence: EventAction[];
}

interface DomainModelerUIActions {
  // Tab navigation
  setActiveTab: (tab: DetailTab) => void;

  // Event builder
  setEventBuilderStep: (step: EventBuilderStep) => void;
  setEditingEvent: (event: DomainEvent | null) => void;
  setTriggerViewMode: (mode: TriggerViewMode) => void;
  setDataSelectionMode: (mode: DataSelectionMode) => void;

  // Rule builder
  setEditingRule: (rule: DomainRule | null) => void;
  toggleRuleJsonView: () => void;

  // Action sequence management
  addAction: (type: ActionType, label: string) => void;
  removeAction: (id: string) => void;
  reorderAction: (fromIndex: number, toIndex: number) => void;
  setActionSequence: (actions: EventAction[]) => void;
}

type DomainModelerStore =
  BaseStoreState<DomainModel> &
  BaseStoreActions<DomainModel> &
  DomainModelerUIState &
  DomainModelerUIActions;
```

**State shape:**

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `data` | `DomainModel[]` | `[...seedModels]` | All domain models |
| `loading` | `boolean` | `false` | Loading state |
| `error` | `string \| null` | `null` | Error message |
| `selectedItem` | `DomainModel \| null` | `null` | Currently viewed model |
| `meta` | `PaginationMeta \| null` | `null` | Pagination metadata |
| `activeTab` | `DetailTab` | `"overview"` | Active detail page tab |
| `eventBuilderStep` | `EventBuilderStep` | `1` | Current wizard step |
| `editingEvent` | `DomainEvent \| null` | `null` | Event being edited |
| `triggerViewMode` | `TriggerViewMode` | `"visual"` | Trigger logic view mode |
| `dataSelectionMode` | `DataSelectionMode` | `"query-builder"` | Data selection mode |
| `editingRule` | `DomainRule \| null` | `null` | Rule being edited |
| `ruleJsonViewOpen` | `boolean` | `false` | JSON view toggle |
| `actionSequence` | `EventAction[]` | `[]` | Current action sequence |

**Key actions:**

- `fetch(params?)` — Resolves from mock client, sets `data` and `meta`
- `create(item)` — Adds a new domain model to `data`
- `update(id, item)` — Merges partial updates into the matching model
- `remove(id)` — Filters out the model by ID
- `setSelected(item)` — Sets `selectedItem`, resets `activeTab` to `"overview"`
- `reset()` — Restores initial state
- `addAction(type, label)` — Appends a new `EventAction` to `actionSequence` with auto-incremented order
- `removeAction(id)` — Filters out the action and re-numbers remaining actions
- `reorderAction(fromIndex, toIndex)` — Moves action from one position to another, re-numbers all

### Zod Validation Schemas (`lib/schemas/domain-model.ts`)

```typescript
import { z } from "zod";

// ── Event Schema ────────────────────────────────────────────────────────────

export const eventSchema = z.object({
  name: z.string().min(1, "Event name is required").max(200, "Max 200 characters"),
  classification: z.enum(["business", "system", "integration", "compliance"], {
    required_error: "Classification is required",
  }),
  description: z.string().max(1000, "Max 1000 characters").optional().default(""),
});

export type EventInput = z.infer<typeof eventSchema>;

// ── Condition Schema ────────────────────────────────────────────────────────

export const conditionSchema = z.object({
  field: z.string().min(1, "Field is required"),
  operator: z.enum([
    "equals", "not_equals", "greater_than", "less_than",
    "contains", "starts_with", "ends_with", "in", "not_in",
    "is_null", "is_not_null",
  ]),
  value: z.string().min(1, "Value is required"),
});

export type ConditionInput = z.infer<typeof conditionSchema>;

// ── Condition Group Schema ──────────────────────────────────────────────────

export const conditionGroupSchema = z.object({
  logicalOperator: z.enum(["AND", "OR"]),
  conditions: z.array(conditionSchema).min(1, "At least one condition is required"),
});

export type ConditionGroupInput = z.infer<typeof conditionGroupSchema>;

// ── Rule Schema ─────────────────────────────────────────────────────────────

export const ruleSchema = z.object({
  name: z.string().min(1, "Rule name is required").max(200, "Max 200 characters"),
  description: z.string().max(1000, "Max 1000 characters").optional().default(""),
  failureMessage: z.string().min(1, "Failure message is required"),
  priority: z.number().int().min(1, "Min priority is 1").max(10, "Max priority is 10"),
  timeoutSeconds: z.number().positive("Timeout must be greater than zero"),
});

export type RuleInput = z.infer<typeof ruleSchema>;
```

### Mock Data Generator (`lib/mock/generators/domain-models.ts`)

The generator produces 8 domain models, one per industry. Each model contains:
- 5-8 entities with 2-4 source tables each
- 3-5 events with trigger logic conditions
- 3-5 rules with condition groups and execution parameters
- 2-4 semantic models (mix of CORE and EVENT types)
- 3-5 version history entries

Uses `mockId()`, `daysAgo()`, and `pick()` from `helpers.ts`.

**Industry configurations:**

| Industry | Model Name | Example Entities |
|----------|-----------|-----------------|
| Healthcare | Healthcare Data Model | Patient, Encounter, Claim, Provider, Medication |
| Insurance | Insurance Claims Model | Policy, Claim, Adjuster, Coverage, Premium |
| Manufacturing | Manufacturing Ops Model | WorkOrder, Equipment, Inventory, QualityCheck, Supplier |
| Retail | Retail Commerce Model | Product, Order, Customer, Store, Promotion |
| Finance | Financial Services Model | Account, Transaction, Portfolio, Risk, Compliance |
| Logistics | Supply Chain Model | Shipment, Warehouse, Route, Carrier, Inventory |
| Energy | Energy Grid Model | Asset, Meter, Consumption, Outage, Maintenance |
| Telecommunications | Telecom Network Model | Subscriber, Network, Usage, Billing, Incident |

**Export from `lib/mock/generators/index.ts`:**

```typescript
export {
  domainModels,
  type DomainModel, type Entity, type SourceTable, type SemanticModel,
  type DomainEvent, type DomainRule, type EventAction, type ConditionGroup,
  type Condition, type VersionEntry, type DataSelectionRow, type RuleDependency,
  type IndustryCategory, type EventClassification, type SemanticModelType,
  type ConditionOperator, type LogicalOperator, type ActionType, type DatabaseType,
} from "./domain-models";
```

**Register in `lib/mock/data-service.ts`:**

```typescript
// Domain Models section
"/api/v1/models/domain-models": (p) => paginate(gen.domainModels, p),
"/api/v1/models/domain-models/:id": (p) => findById(gen.domainModels, p),
```


## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Search filtering returns only matching models

*For any* search query string and list of domain models, filtering the list by that query should return only models whose name or description contains the query as a case-insensitive substring. If the query is empty, all models should be returned.

**Validates: Requirements 2.3, 2.4**

### Property 2: Sorting produces correctly ordered results

*For any* list of domain models and sort field (name, version, or entity count), sorting the list should produce results in the correct ascending or descending order according to the chosen field.

**Validates: Requirements 2.5**

### Property 3: Stats card values match computed model data

*For any* valid domain model, the stats card values (total entities, active events, semantic models, conformance rules) should equal the lengths of the corresponding arrays in the model data (entities.length, events.length, semanticModels.length, rules.length).

**Validates: Requirements 3.3, 3.5**

### Property 4: Condition group JSON round-trip

*For any* valid condition group (with a logical operator and one or more conditions each having a non-empty field, valid operator, and non-empty value), serializing the condition group to JSON and parsing it back should produce an equivalent condition group.

**Validates: Requirements 5.7, 7.4, 7.5**

### Property 5: Action sequence add/remove invariants

*For any* action sequence and valid action type, adding an action should increase the sequence length by exactly 1 and the new action should appear at the end with the correct ordinal. Removing any action by ID should decrease the sequence length by exactly 1 and the removed action should no longer be present. After any add or remove, all remaining actions should have consecutive ordinal positions starting from 1.

**Validates: Requirements 6.3, 6.4, 6.5**

### Property 6: Action sequence reorder preserves contents

*For any* action sequence of length N >= 2 and any valid pair of indices (fromIndex, toIndex) where both are in [0, N-1], reordering should produce a sequence of the same length containing exactly the same action IDs, with the moved action at the target position and all ordinals renumbered consecutively from 1.

**Validates: Requirements 6.4**

### Property 7: Event schema validation correctness

*For any* string, the event name field should pass validation if and only if the string is non-empty and has length <= 200. The classification field should pass validation if and only if the value is one of "business", "system", "integration", "compliance". The description field should pass validation if and only if the string has length <= 1000.

**Validates: Requirements 10.1, 10.2, 10.3**

### Property 8: Rule schema validation correctness

*For any* string, the failure message field should pass validation if and only if the string is non-empty. *For any* number, the priority field should pass validation if and only if it is an integer in [1, 10]. The timeout field should pass validation if and only if it is a positive number greater than zero.

**Validates: Requirements 10.4, 10.5, 10.6**

### Property 9: Condition schema validation correctness

*For any* condition object with field, operator, and value properties, the condition should pass validation if and only if field is a non-empty string, operator is one of the defined valid operators, and value is a non-empty string.

**Validates: Requirements 10.7**

### Property 10: Mock data completeness invariants

*For any* generated domain model in the mock data set, the model should have at least 5 entities, at least 3 events, at least 3 rules, at least 2 semantic models, and at least 1 version history entry. The total number of domain models should be at least 8.

**Validates: Requirements 9.1, 9.2, 9.3, 9.4, 9.5, 9.6**

### Property 11: Store CRUD round-trip

*For any* valid domain model, creating it in the store and then fetching the store data should include that model. Updating a model's name should be reflected when reading the model back. Removing a model by ID should result in the model no longer being present in the store data.

**Validates: Requirements 8.1, 8.2, 8.3**

## Error Handling

### Form Validation Errors

- **Event name empty/too long** — Zod schema rejects, React Hook Form displays inline error below the field with `text-error` color
- **Classification not selected** — Zod enum rejects empty value, inline error displayed
- **Rule failure message empty** — Zod schema rejects, inline error displayed
- **Rule priority out of range** — Zod schema rejects values outside [1, 10], inline error displayed
- **Rule timeout <= 0** — Zod schema rejects, inline error displayed
- **Condition row incomplete** — Zod condition schema rejects empty field/value, inline error on the specific row

### Store Error States

- **Fetch failure** — `error` state set with message, UI shows error banner with `text-error` and retry button
- **Create/Update failure** — Toast notification via Sonner with error message
- **Loading states** — `LoadingSkeleton` component with `variant="card"` for listing page, `variant="text"` for detail sections

### Navigation Edge Cases

- **Invalid model ID** — Detail page checks if `selectedItem` is null after fetch, shows "Model not found" empty state with link back to listing
- **Direct URL access** — `useUrlState` gracefully falls back to defaults for missing/invalid params

## Testing Strategy

### Property-Based Tests (fast-check)

Each correctness property maps to a property-based test with minimum 100 iterations. Tests use the `fast-check` library already in `devDependencies`.

| Property | Test File | Min Iterations |
|----------|-----------|---------------|
| Property 1: Search filtering | `lib/mock/generators/__tests__/domain-models.property.test.ts` | 100 |
| Property 2: Sorting | `lib/mock/generators/__tests__/domain-models.property.test.ts` | 100 |
| Property 3: Stats computation | `stores/__tests__/domain-modeler-store.property.test.ts` | 100 |
| Property 4: Condition group round-trip | `lib/schemas/__tests__/domain-model.property.test.ts` | 100 |
| Property 5: Action add/remove | `stores/__tests__/domain-modeler-store.property.test.ts` | 100 |
| Property 6: Action reorder | `stores/__tests__/domain-modeler-store.property.test.ts` | 100 |
| Property 7: Event schema validation | `lib/schemas/__tests__/domain-model.property.test.ts` | 100 |
| Property 8: Rule schema validation | `lib/schemas/__tests__/domain-model.property.test.ts` | 100 |
| Property 9: Condition schema validation | `lib/schemas/__tests__/domain-model.property.test.ts` | 100 |
| Property 10: Mock data completeness | `lib/mock/generators/__tests__/domain-models.property.test.ts` | 100 |
| Property 11: Store CRUD round-trip | `stores/__tests__/domain-modeler-store.property.test.ts` | 100 |

Each test is tagged with: `Feature: domain-modeler, Property {N}: {title}`

### Unit Tests (example-based)

- Listing page renders card grid with correct structure
- Detail page renders all four tabs
- Event builder step navigation (1 → 2, 2 → 1)
- Rule builder JSON toggle switches views
- BreadcrumbNav shows correct trail for domain model routes
- Navigation config includes Domain Models entry

### Integration Tests

- Full flow: listing → click card → detail page → select event → event builder
- Full flow: detail page → rules tab → select rule → rule builder → save
