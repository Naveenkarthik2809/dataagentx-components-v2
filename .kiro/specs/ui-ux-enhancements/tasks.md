# Implementation Plan: UI/UX Enhancements

## Overview

This plan implements eight UI/UX enhancements for the DataAgentX Next.js frontend. Tasks are ordered to build foundational changes first (CSS tokens, store modifications, navigation config), then layer on new components and modifications incrementally. Each task references specific requirements and builds on previous steps.

## Tasks

- [x] 1. Add soft shadow CSS token and update grid card shadows
  - [x] 1.1 Add `--shadow-brutalist-soft` CSS custom property to `app/globals.css`
    - Add Alabaster value: `4px 4px 0px 0px rgba(196, 197, 216, 0.25)` under `:root`
    - Add Obsidian value: `0px 0px 20px 0px rgba(228, 225, 230, 0.02)` under `.dark`
    - _Requirements: 2.2, 2.3_

  - [x] 1.2 Replace `shadow-brutalist` with soft shadow on all grid card components
    - Update `components/workspaces/workspace-card.tsx`: replace `shadow-brutalist` class with `shadow-[var(--shadow-brutalist-soft)]` on the article element; keep hover translate transform
    - Update `components/agents/agent-card.tsx`: same shadow replacement on the article element
    - Update `components/ai-models/ai-model-card.tsx`: same shadow replacement on the article element
    - Update `components/pipelines/pipeline-card.tsx`: same shadow replacement on the article element
    - _Requirements: 2.2, 2.3_

- [x] 2. Apply text overflow handling to all grid card components
  - [x] 2.1 Add `line-clamp-2` to card titles and descriptions across all card components
    - `workspace-card.tsx`: Add `line-clamp-2` to the `<h3>` title element (already has `break-words`)
    - `agent-card.tsx`: Add `line-clamp-2` to the `<h3>` title; add `line-clamp-2` to the `<p>` description
    - `ai-model-card.tsx`: Add `line-clamp-2` to the `<h3>` title
    - `pipeline-card.tsx`: Add `line-clamp-2` to the `<h3>` title; add `line-clamp-2` to the `<p>` description
    - _Requirements: 3.1, 3.2_

  - [x] 2.2 Add `truncate` to badge and metadata text in all card components
    - `workspace-card.tsx`: Add `truncate` to the region badge `<span>` and source storage `<span>`
    - `agent-card.tsx`: Add `truncate` to the status badge `<span>` and model name `<span>`
    - `ai-model-card.tsx`: Add `truncate` to the provider and type badge `<span>` elements
    - `pipeline-card.tsx`: Add `truncate` to the status badge `<span>` and stats `<span>`
    - Ensure all card containers have `overflow-hidden` (already present on all)
    - _Requirements: 3.3, 3.4_

- [x] 3. Extend WorkspaceStore with active workspace support
  - [x] 3.1 Add `activeWorkspaceId` state and `setActiveWorkspace` action to `stores/workspace-store.ts`
    - Add `activeWorkspaceId: string | null` to `WorkspaceState` interface, defaulting to `null`
    - Add `setActiveWorkspace: (id: string) => void` to `WorkspaceActions` interface
    - Implement `setActiveWorkspace` in the store creator
    - Update the `partialize` config to include `activeWorkspaceId` for persistence
    - Update the `migrate` function to include `activeWorkspaceId: null` in the return
    - _Requirements: 4.4, 4.7, 6.1_

- [x] 4. Create SearchBar component and WorkspaceSwitcher component
  - [x] 4.1 Create `components/layout/search-bar.tsx`
    - Implement a controlled text input with leading search `Icon` and "Search…" placeholder
    - Apply `hidden lg:block` for responsive visibility (hidden at ≤1024px)
    - Apply `min-w-[320px] max-w-[480px] w-full` for sizing
    - Focus state: change bottom border to `border-primary`
    - Accept optional `className` prop
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_

  - [x] 4.2 Create `components/layout/workspace-switcher.tsx`
    - Read `workspaces` and `activeWorkspaceId` from `useWorkspaceSetupStore`
    - Display active workspace name (or first workspace if none set) when dropdown is closed
    - On click, show dropdown listing all workspaces by name
    - On selection, call `setActiveWorkspace(id)` on the store
    - Use `useState` toggle with backdrop overlay for closing (same pattern as existing user menu in `top-bar.tsx`)
    - Accept optional `className` prop
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6_

- [x] 5. Modify TopBar to integrate SearchBar, WorkspaceSwitcher, and remove relocated actions
  - [x] 5.1 Update `components/layout/top-bar.tsx`
    - Remove: theme toggle button, notifications button, help button, user avatar dropdown, and all related state/imports (`useTheme`, `userMenuOpen`, `logout`, initials computation)
    - Add: Import and render `WorkspaceSwitcher` to the left of center
    - Add: Import and render `SearchBar` centered in the header
    - Restructure layout to three sections: `[Section Label + WorkspaceSwitcher] [SearchBar (centered)] [empty/minimal right]`
    - Remove unused imports (`useTheme`, `useAuth`, `useState`, `Link`)
    - _Requirements: 1.1, 4.1, 5.1_

- [x] 6. Modify SideNav profile area and create Profile page
  - [x] 6.1 Update `components/layout/side-nav.tsx` profile area
    - Make the avatar initials block a clickable `Link` to `/profile`
    - When collapsed, show only the avatar as a clickable icon linking to `/profile`
    - Remove any inline action buttons from the profile area
    - _Requirements: 5.2, 5.3, 5.6_

  - [x] 6.2 Create `app/(authenticated)/profile/page.tsx`
    - Display a list of items: Theme Switch (functional toggle using `useTheme()` from `next-themes`), Notifications (placeholder), Help (placeholder), Profile Settings (link to `/admin/users`), Logout (button calling `logout()` from `useAuth()`)
    - Each item rendered as a list row with an icon, label, and action element
    - _Requirements: 5.3, 5.4, 5.5_

- [x] 7. Add active workspace highlighting to workspace listing page
  - [x] 7.1 Add `isActive` prop to `components/workspaces/workspace-card.tsx`
    - Add `isActive?: boolean` to `WorkspaceCardProps`
    - When `isActive` is true: apply `border-2 border-primary` to the card container (replacing default border); render an "Active" label badge in the top-right area with `absolute top-3 right-3 z-20` positioning
    - When `isActive` is false or undefined: render default border without label
    - _Requirements: 6.1, 6.2_

  - [x] 7.2 Update `app/(authenticated)/projects/page.tsx` to pass `isActive` prop
    - Read `activeWorkspaceId` from `useWorkspaceSetupStore`
    - Pass `isActive={ws.id === activeWorkspaceId}` to each `WorkspaceCard`
    - _Requirements: 6.3, 6.4_

- [x] 8. Rebrand AI Copilot Drawer and add Model Selector
  - [x] 8.1 Create `components/layout/model-selector.tsx`
    - Accept `selectedModelId: string | null` and `onSelect: (modelId: string) => void` props
    - Read `data` from `useAiModelsStore`
    - Display each model's `name` and `provider` in the dropdown list
    - Show selected model name when closed
    - Show "No models available" in disabled state when store has no models
    - Use same dropdown pattern (useState toggle + backdrop overlay)
    - _Requirements: 7.3, 7.4, 7.5, 7.6, 7.7_

  - [x] 8.2 Update `components/layout/ai-copilot-drawer.tsx` with rebranding and ModelSelector
    - Change header title from "AI Copilot" to "DataAgentX AI"
    - Change collapsed button aria-label from "Open AI Copilot" to "Open DataAgentX AI"
    - Change close button aria-label from "Close AI Copilot" to "Close DataAgentX AI"
    - Change chat input placeholder from "Ask AI Copilot…" to "Ask DataAgentX AI…"
    - Add `selectedModelId` local state (initialized to first model ID or null)
    - Import and render `ModelSelector` adjacent to the chat input in the footer area
    - _Requirements: 7.1, 7.2, 7.3, 7.6_

- [x] 9. Restructure AI Models navigation and create AI Models Sidebar
  - [x] 9.1 Update `lib/navigation.ts` to add "AI Models" nav item
    - Add a new `NavItem` for "AI Models" with icon `model_training`, href `/ai-models/registry`, section `ai-models`, resource `ai-models.*` in the system section (between "Operations" and "Admin")
    - Add children: "Registry" → `/ai-models/registry` and "Evaluation" → `/ai-models/evaluation`
    - Update `SYSTEM_DIVIDER_INDEX` if needed (currently 8, stays 8 since AI Models is added in the system section)
    - _Requirements: 8.1, 8.2_

  - [x] 9.2 Remove AI Registry and AI Evaluation from `components/agents/agent-sidebar.tsx`
    - Remove `"AI Registry"` and `"AI Evaluation"` entries from the `navItems` array
    - Remove their corresponding entries from the `createActions` map (`/ai-models/registry` and `/ai-models/evaluation`)
    - _Requirements: 8.3_

  - [x] 9.3 Create `components/ai-models/ai-models-sidebar.tsx`
    - Follow the `DomainModelerSidebar` pattern from `components/domain-modeler/domain-modeler-sidebar.tsx`
    - Include: brand header (DataAgentX logo + name), back button (navigates to `/overview/dashboard`), branding block ("AI" icon block, "AI Models" title, version label)
    - Contextual action button: "New Model" on `/ai-models/registry`, "New Benchmark" on `/ai-models/evaluation`
    - Nav items: "Registry" → `/ai-models/registry`, "Evaluation" → `/ai-models/evaluation`
    - Use `usePathname()` to determine active route and contextual button
    - _Requirements: 8.4, 8.5, 8.6_

  - [x] 9.4 Update `app/(authenticated)/ai-models/layout.tsx` to use AIModelsSidebar
    - Replace `AgentSidebar` import with `AIModelsSidebar` from `components/ai-models/ai-models-sidebar`
    - Render `AIModelsSidebar` instead of `AgentSidebar`
    - _Requirements: 8.4_

- [x] 10. Fix Model Selector text overflow and convert chat input to multi-line textarea
  - [x] 10.1 Update `components/layout/model-selector.tsx` to truncate long model names
    - Add `max-w-[150px]` to the ModelSelector button container so it has a fixed maximum width
    - Add `truncate` and `max-w-[120px]` to the model name label inside the button so long names are truncated with ellipsis
    - Ensure the button never overlaps the chat textarea or send button
    - _Requirements: 8.1, 8.2_

  - [x] 10.2 Update `components/layout/ai-copilot-drawer.tsx` to use a `<textarea>` for chat input
    - Replace the `<input>` element with a `<textarea>` element
    - Set `rows={1}` for initial single-line height
    - Add `resize-none` class to prevent manual resizing
    - Add auto-expand logic via `onInput` handler: reset height to `auto`, then set height to `scrollHeight`
    - Set `max-h-[120px]` (approximately 5 lines) and `overflow-y-auto` so it scrolls after reaching max height
    - Update the footer layout to use `flex items-end gap-2` so the send button stays bottom-aligned as the textarea grows
    - Ensure the send button remains visible and non-overlapping at all times
    - _Requirements: 8.3, 8.4, 8.5, 8.6_

## Notes

- Each task references specific requirements for traceability
- The project uses TypeScript with Next.js 16 (App Router), Zustand for state, and Tailwind CSS v4
