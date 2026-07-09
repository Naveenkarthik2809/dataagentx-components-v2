# Implementation Plan

## Overview
Migrate the frontend design system from Alabaster/Brutalist to Apple's design language. This involves updating CSS tokens, Tailwind config, fonts, and all component styling patterns across the codebase.

## Tasks

- [x] 1. Update globals.css — Light Theme Color Tokens
  - [x] 1.1. Replace all `--color-*` values in `:root` with Apple equivalents (--color-surface: #ffffff, --color-surface-container-low: #f5f5f7, --color-surface-container: #f5f5f7, --color-surface-container-high: #e8e8ed, --color-surface-container-highest: #d2d2d7, --color-surface-container-lowest: #ffffff, --color-surface-dim: #e8e8ed, --color-surface-bright: #ffffff, --color-surface-variant: #f5f5f7, --color-surface-tint: #0071e3, --color-primary: #0071e3, --color-primary-container: #147ce5, --color-on-primary: #ffffff, --color-on-primary-container: #ffffff, --color-on-surface: #1d1d1f, --color-on-surface-variant: #6e6e73, --color-on-background: #1d1d1f, --color-outline: #d2d2d7, --color-outline-variant: #e8e8ed, --color-error: #de071c, --color-error-container: #fef0f0, --color-on-error: #ffffff, --color-on-error-container: #de071c, --color-secondary: #1d1d1f, --color-secondary-container: #f5f5f7, --color-on-secondary-container: #1d1d1f, --color-tertiary: #bf4800, --color-tertiary-container: #fff4ed, --color-on-tertiary-container: #bf4800, --color-inverse-surface: #1d1d1f, --color-inverse-on-surface: #f5f5f7, --color-inverse-primary: #2997ff)
  - [x] 1.2. Verify no hardcoded colors remain in the `:root` block that don't match Apple palette

- [x] 2. Update globals.css — Dark Theme Color Tokens
  - [x] 2.1. Update `.dark` block with Apple dark mode values (--color-surface: #000000, --color-surface-container-low: #1c1c1e, --color-surface-container: #2c2c2e, --color-surface-container-high: #3a3a3c, --color-surface-container-highest: #48484a, --color-surface-container-lowest: #000000, --color-surface-dim: #1c1c1e, --color-surface-bright: #2c2c2e, --color-surface-variant: #2c2c2e, --color-on-surface: #f5f5f7, --color-on-background: #f5f5f7, --color-primary: #2997ff, --color-primary-container: #0071e3, --color-outline-variant: #3a3a3c)
  - [x] 2.2. Update dark shadow tokens (--shadow-brutalist: 0 4px 24px rgba(0,0,0,0.3), --shadow-brutalist-soft: 0 2px 12px rgba(0,0,0,0.2), --shadow-brutalist-left: 0 2px 12px rgba(0,0,0,0.2), --shadow-card: 0 4px 24px rgba(0,0,0,0.3), --shadow-ambient: none, --shadow-error: 0 4px 16px rgba(222,7,28,0.2))

- [x] 3. Update globals.css — Shadow, Glass & Typography Tokens
  - [x] 3.1. Update shadow tokens in `:root` (--shadow-brutalist: 0 4px 24px rgba(0,0,0,0.04), --shadow-brutalist-soft: 0 2px 12px rgba(0,0,0,0.03), --shadow-brutalist-left: 0 2px 12px rgba(0,0,0,0.03), --shadow-card: 0 4px 24px rgba(0,0,0,0.06), --shadow-ambient: none, --shadow-error: 0 4px 16px rgba(222,7,28,0.1))
  - [x] 3.2. Update glass tokens (--glass-bg-opacity: 0.72, --glass-blur: 20px)
  - [x] 3.3. Update font tokens (--font-headline: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; --font-body: -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; --font-label: same as body; --font-mono: 'SF Mono', 'JetBrains Mono', 'Fira Code', monospace)
  - [x] 3.4. Update typography scale (--text-display-lg: 4rem, --text-headline-lg: 3rem, --text-headline-md: 1.75rem, --text-title-md: 1.3125rem, --text-body-lg: 1.1875rem, --text-body-md: 1.0625rem, --text-label-md: 0.75rem, --text-label-sm: 0.6875rem)
  - [x] 3.5. Update layout tokens (--content-padding: 24px, --topbar-height: 3rem), change h1 font-weight from 900 to 600, update ::selection to background-color: rgba(0,113,227,0.2) color: inherit

- [x] 4. Update tailwind.config.ts — Border Radius
  - [x] 4.1. Update borderRadius in tailwind config (DEFAULT: 12px, sm: 8px, md: 12px, lg: 18px, xl: 22px, full: 9999px)
  - [x] 4.2. Verify the config compiles without errors

- [x] 5. Update layout.tsx — Remove Google Fonts, Use System Fonts
  - [x] 5.1. Remove Space_Grotesk and Manrope imports and configuration from layout.tsx
  - [x] 5.2. Keep JetBrains_Mono for monospace, remove spaceGrotesk.variable and manrope.variable from html className, keep jetbrainsMono.variable

- [ ] 6. Update Side Navigation Component
  - [x] 6.1. In side-nav.tsx and all sidebar components (operations-sidebar, admin-sidebar, agent-sidebar, ai-models-sidebar, pipeline-sidebar), replace active state from `border-l-4 border-primary bg-surface-container-low` to `text-primary font-semibold`
  - [x] 6.2. Replace inactive state from `uppercase tracking-widest font-bold text-[length:var(--text-label-sm)]` to `text-on-surface-variant font-medium text-sm`, remove uppercase and tracking-widest from all nav labels
  - [x] 6.3. Update hover state to `hover:text-on-surface`, remove hard shadow from sidebar, use subtle border-r border-outline-variant/30 or none

- [ ] 7. Update Top Bar Component
  - [x] 7.1. Update top-bar.tsx background to `bg-[rgba(255,255,255,0.72)] backdrop-blur-[20px] backdrop-saturate-[180%]`, reduce height to h-[var(--topbar-height)], lighten bottom border to border-b border-outline-variant/20
  - [x] 7.2. Update search input with rounded-lg, remove brutalist styling, add dark mode variant dark:bg-[rgba(0,0,0,0.72)]

- [ ] 8. Update Card Components
  - [x] 8.1. In all card components (metric-card, agent-card, agent-run-card, prompt-card, rag-card, tool-card, pipeline-card, pipeline-project-card, schedule-card, alert-card, health-card, audit-card, billing-card, user-card, workspace-card, ai-model-card, benchmark-card, model-card, project-card, workspace-card), replace `border border-outline-variant` with no border or border-transparent
  - [x] 8.2. Add rounded-lg (18px via token), use shadow-card for subtle elevation, update hover to hover:shadow-lg or hover:scale-[1.01], remove shadow-brutalist references

- [ ] 9. Update Button Patterns Across Components
  - [x] 9.1. Primary buttons: add rounded-full (pill shape), remove uppercase tracking-widest. Secondary buttons: remove border, use text-primary font-medium. Destructive: bg-error text-on-error rounded-full. Ghost: hover:bg-surface-container-low rounded-lg
  - [x] 9.2. Remove font-black and font-extrabold from buttons, use font-medium or font-semibold. Remove text-[10px] sizing, use text-sm for buttons

- [ ] 10. Update Badge & Label Patterns
  - [x] 10.1. In status-badge.tsx and all components using inline badges, remove `uppercase tracking-widest font-black text-[10px]` or text-[9px], add `text-xs font-medium rounded-full px-3 py-1`
  - [x] 10.2. Use tinted backgrounds: bg-primary/10 text-primary for info, bg-error/10 text-error for errors, bg-[#34c759]/10 text-[#34c759] for success, bg-surface-container-low text-on-surface-variant for neutral

- [ ] 11. Update Data Table Component
  - [x] 11.1. In data-table.tsx, remove `uppercase tracking-widest font-black text-[10px]` from headers, add `text-xs font-medium text-on-surface-variant`
  - [x] 11.2. Update row borders to border-b border-outline-variant/30, row hover to hover:bg-surface-container-low, remove header row background or use bg-surface-container-low/50, increase cell padding

- [ ] 12. Update Page Headers Across All Pages
  - [x] 12.1. In all page.tsx files in app/(authenticated)/, change page titles from font-black uppercase to font-semibold, remove tracking-tighter from headlines
  - [x] 12.2. Update subtitles to text-on-surface-variant font-normal text-lg, replace section labels from `uppercase tracking-[0.2em] text-primary font-bold text-xs` to `text-on-surface-variant font-medium text-sm`, apply rounded pill style to action buttons

- [ ] 13. Update Form Components
  - [x] 13.1. In all form components (agent-builder-form, new-run-form, new-tool-form, new-model-form, new-benchmark-form, connection-wizard-panel, workspace-setup-form, workspace-services), update input fields to rounded-lg border border-outline-variant bg-surface px-4 py-3
  - [x] 13.2. Update focus state to focus:border-primary focus:ring-2 focus:ring-primary/20, labels to text-sm font-medium text-on-surface mb-1.5 (not uppercase), remove border-b-2 underline patterns, select dropdowns same as inputs

- [ ] 14. Update Semantic Architect & Domain Modeler Components
  - [x] 14.1. In all semantic-architect/*.tsx (27 files) and domain-modeler/*.tsx (23 files), add rounded-lg to canvas nodes, remove hard borders, use rounded pills for step indicators with Apple blue for active
  - [x] 14.2. Remove borders from sidebar panels (use background differentiation), rounded pill style for active tabs (no uppercase), toolbar buttons rounded-lg hover:bg-surface-container-low, remove all uppercase tracking-widest from step labels and section headers

- [ ] 15. Update Pipeline Workspace Components
  - [x] 15.1. In pipeline-workspace/*.tsx (44+ files), config-fields/*.tsx (8 files), flow-nodes/*.tsx (13 files), add rounded-lg to flow nodes, soften borders to border-outline-variant/50, remove uppercase from node headers use font-medium text-sm
  - [x] 15.2. Remove hard borders from config panels (use bg-surface-container-low background), rounded corners and subtle shadow for inspector panel, rounded buttons no uppercase labels for toolbar

- [ ] 16. Verification & Cleanup
  - [ ] 16.1. Search codebase for remaining `uppercase tracking-widest` patterns and remove, search for remaining `font-black` and replace with font-semibold, search for remaining `border-l-4` patterns and remove
  - [ ] 16.2. Search for hardcoded color values (hex codes in component files) and replace with tokens, run the build (next build) to ensure no compilation errors

## Task Dependency Graph
```
1 --> 2
1 --> 3
3 --> 4
3 --> 5
4, 5 --> 6
4, 5 --> 7
4, 5 --> 8
4, 5 --> 9
4, 5 --> 10
4, 5 --> 11
4, 5 --> 12
4, 5 --> 13
4, 5 --> 14
4, 5 --> 15
6, 7, 8, 9, 10, 11, 12, 13, 14, 15 --> 16
```

## Notes
- File paths are relative to the `frontend/` directory
- All color values specified are from Apple's official design system
- The migration preserves existing CSS variable naming conventions while changing values
- Tasks 6-15 can be executed in parallel once Tasks 4 and 5 are complete
