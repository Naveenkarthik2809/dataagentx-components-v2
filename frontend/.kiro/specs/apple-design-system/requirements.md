# Apple Design System Migration — Requirements

## Overview

Migrate the DataAgentX frontend from the current "Stitch Brutalist" design system to an Apple-inspired design system. All visual changes must flow through CSS custom property (theme token) variables — no hardcoded colors, fonts, or spacing values in components. The goal is to achieve the clean, minimal, whitespace-heavy, rounded aesthetic of apple.com while preserving the existing token architecture and dark mode support.

---

## Requirement 1: Font System Replacement

### Description
Replace Space Grotesk + Manrope with SF Pro (system font stack) as the primary typeface. Use system font fallbacks since SF Pro is not available via Google Fonts.

### Acceptance Criteria
- [ ] `--font-headline` token updated to use SF Pro Display / system font stack
- [ ] `--font-body` token updated to use SF Pro Text / system font stack
- [ ] `--font-label` token updated to use SF Pro Text / system font stack
- [ ] `--font-mono` token remains JetBrains Mono (no change)
- [ ] Google Font imports (Space Grotesk, Manrope) removed from `layout.tsx`
- [ ] All components render correctly with the new font stack (no broken layouts)
- [ ] Headline weight reduced from 900 (black) to 600 (semibold) as default

---

## Requirement 2: Color Token Overhaul (Light Theme)

### Description
Replace all Alabaster color tokens with Apple's color palette. The surface hierarchy shifts from warm grays to pure white + cool gray (`#f5f5f7`).

### Acceptance Criteria
- [ ] `--color-surface` updated to `#ffffff`
- [ ] `--color-surface-container-low` updated to `#f5f5f7`
- [ ] `--color-surface-container` updated to `#f5f5f7`
- [ ] `--color-surface-container-high` updated to `#e8e8ed`
- [ ] `--color-surface-container-highest` updated to `#d2d2d7`
- [ ] `--color-surface-container-lowest` updated to `#ffffff`
- [ ] `--color-surface-dim` updated to `#e8e8ed`
- [ ] `--color-surface-bright` updated to `#ffffff`
- [ ] `--color-surface-variant` updated to `#f5f5f7`
- [ ] `--color-surface-tint` updated to `#0071e3`
- [ ] `--color-primary` updated to `#0071e3` (Apple blue)
- [ ] `--color-primary-container` updated to `#147ce5`
- [ ] `--color-on-primary` remains `#ffffff`
- [ ] `--color-on-primary-container` updated to `#ffffff`
- [ ] `--color-on-surface` updated to `#1d1d1f`
- [ ] `--color-on-surface-variant` updated to `#6e6e73`
- [ ] `--color-on-background` updated to `#1d1d1f`
- [ ] `--color-outline` updated to `#d2d2d7`
- [ ] `--color-outline-variant` updated to `#e8e8ed`
- [ ] `--color-error` updated to `#de071c` (Apple red)
- [ ] `--color-error-container` updated to `#fef0f0`
- [ ] `--color-on-error` remains `#ffffff`
- [ ] `--color-on-error-container` updated to `#de071c`
- [ ] `--color-secondary` updated to `#1d1d1f`
- [ ] `--color-secondary-container` updated to `#f5f5f7`
- [ ] `--color-on-secondary-container` updated to `#1d1d1f`
- [ ] `--color-tertiary` updated to `#bf4800` (Apple orange for badges/NEW)
- [ ] `--color-tertiary-container` updated to `#fff4ed`
- [ ] `--color-on-tertiary-container` updated to `#bf4800`
- [ ] `--color-inverse-surface` updated to `#1d1d1f`
- [ ] `--color-inverse-on-surface` updated to `#f5f5f7`
- [ ] `--color-inverse-primary` updated to `#2997ff`

---

## Requirement 3: Color Token Overhaul (Dark Theme)

### Description
Update the Obsidian dark theme tokens to match Apple's dark mode aesthetic (deep blacks, subtle grays, vibrant blue accent).

### Acceptance Criteria
- [ ] `--color-surface` (dark) updated to `#000000`
- [ ] `--color-surface-container-low` (dark) updated to `#1c1c1e`
- [ ] `--color-surface-container` (dark) updated to `#2c2c2e`
- [ ] `--color-surface-container-high` (dark) updated to `#3a3a3c`
- [ ] `--color-surface-container-highest` (dark) updated to `#48484a`
- [ ] `--color-surface-container-lowest` (dark) updated to `#000000`
- [ ] `--color-surface-dim` (dark) updated to `#1c1c1e`
- [ ] `--color-surface-bright` (dark) updated to `#2c2c2e`
- [ ] `--color-surface-variant` (dark) updated to `#2c2c2e`
- [ ] `--color-on-surface` (dark) updated to `#f5f5f7`
- [ ] `--color-on-background` (dark) updated to `#f5f5f7`
- [ ] `--color-primary` (dark) updated to `#2997ff` (Apple blue for dark)
- [ ] `--color-primary-container` (dark) updated to `#0071e3`
- [ ] `--color-outline-variant` (dark) updated to `#3a3a3c`

---

## Requirement 4: Border Radius Token Update

### Description
Replace the brutalist 0px border radius with Apple's rounded aesthetic. Apple uses generous rounding (12–20px on cards, 8px on inputs, 980px on pills).

### Acceptance Criteria
- [ ] Tailwind `borderRadius.DEFAULT` updated to `12px`
- [ ] Tailwind `borderRadius.sm` updated to `8px`
- [ ] Tailwind `borderRadius.md` updated to `12px`
- [ ] Tailwind `borderRadius.lg` updated to `18px`
- [ ] Tailwind `borderRadius.xl` updated to `22px`
- [ ] Tailwind `borderRadius.full` remains `9999px`
- [ ] All cards, panels, and containers render with rounded corners
- [ ] Input fields and buttons render with appropriate rounding

---

## Requirement 5: Shadow Token Update

### Description
Replace brutalist offset shadows with Apple's subtle, diffused elevation shadows. Apple uses very light, large-radius shadows or no shadows at all.

### Acceptance Criteria
- [ ] `--shadow-brutalist` updated to `0 4px 24px rgba(0, 0, 0, 0.04)`
- [ ] `--shadow-brutalist-soft` updated to `0 2px 12px rgba(0, 0, 0, 0.03)`
- [ ] `--shadow-brutalist-left` updated to `0 2px 12px rgba(0, 0, 0, 0.03)`
- [ ] `--shadow-card` updated to `0 4px 24px rgba(0, 0, 0, 0.06)`
- [ ] `--shadow-ambient` updated to `none`
- [ ] `--shadow-error` updated to `0 4px 16px rgba(222, 7, 28, 0.1)`
- [ ] Dark theme shadows updated to use `rgba(0, 0, 0, 0.3)` variants
- [ ] No hard-offset shadows remain anywhere in the app

---

## Requirement 6: Typography Scale & Weight Update

### Description
Adjust the typography scale to match Apple's sizing and weight conventions. Apple uses larger display text, lighter body weights, and tighter line heights.

### Acceptance Criteria
- [ ] `--text-display-lg` updated to `4rem` (64px)
- [ ] `--text-headline-lg` updated to `3rem` (48px)
- [ ] `--text-headline-md` updated to `1.75rem` (28px)
- [ ] `--text-title-md` updated to `1.3125rem` (21px)
- [ ] `--text-body-lg` updated to `1.1875rem` (19px)
- [ ] `--text-body-md` updated to `1.0625rem` (17px)
- [ ] `--text-label-md` updated to `0.75rem` (12px)
- [ ] `--text-label-sm` updated to `0.6875rem` (11px)
- [ ] Default `h1` font-weight changed from `900` to `600`
- [ ] Body font-weight default is `400` (regular)

---

## Requirement 7: Spacing & Layout Token Update

### Description
Increase whitespace and padding to match Apple's generous spacing. Update layout tokens for a more open, breathable feel.

### Acceptance Criteria
- [ ] `--content-padding` updated from `15px` to `24px`
- [ ] `--topbar-height` updated from `4rem` to `3rem` (Apple uses a slimmer nav)
- [ ] Navigation bar uses frosted glass effect (`backdrop-filter: saturate(180%) blur(20px)`)
- [ ] Glass tokens updated: `--glass-bg-opacity: 0.72`, `--glass-blur: 20px`

---

## Requirement 8: Component Visual Pattern Updates

### Description
Update component-level visual patterns to match Apple's approach: no visible borders on cards (use background contrast), minimal use of uppercase text, link-style secondary buttons, and subtle hover states.

### Acceptance Criteria
- [ ] Cards use background color differentiation instead of borders (remove `border-outline-variant` pattern)
- [ ] Buttons use `border-radius` matching the new token (rounded pill for primary CTAs)
- [ ] Primary buttons: `bg-primary text-on-primary` with rounded corners, no uppercase
- [ ] Secondary/text buttons: transparent bg, `text-primary` color, no border
- [ ] Navigation links: `text-on-surface-variant` default, `text-on-surface` on hover
- [ ] Active nav items: `text-primary` with no background highlight or border-left
- [ ] Labels/badges: sentence case (not uppercase), lighter weight
- [ ] Table headers: sentence case, `text-on-surface-variant`, regular weight
- [ ] Remove all `tracking-widest` / `tracking-[0.2em]` from labels (Apple uses normal tracking)
- [ ] Hover states: subtle opacity change or color shift, no background color swap

---

## Requirement 9: Selection & Focus Styles

### Description
Update selection highlight and focus indicators to match Apple's blue accent.

### Acceptance Criteria
- [ ] `::selection` background updated to use `--color-primary` at 20% opacity
- [ ] `::selection` color remains `--color-on-surface`
- [ ] `:focus-visible` outline uses `--color-primary` (Apple blue)
- [ ] Focus ring is `3px` with `offset: 2px` and rounded

---

## Requirement 10: Scrollbar & Utility Updates

### Description
Update scrollbar styling and remove brutalist-specific utilities.

### Acceptance Criteria
- [ ] Custom scrollbar styling: thin (6px), `--color-outline` thumb on transparent track
- [ ] `.canvas-dot-grid` utility removed or updated to a subtle grid pattern
- [ ] `.scrollbar-none` utility preserved (still needed for some panels)
- [ ] Remove any remaining brutalist-specific class names from globals.css

---

## Constraints

- All color, font, shadow, and radius changes MUST go through CSS custom properties (tokens) only
- No hardcoded hex values in component files — everything references tokens via Tailwind utilities
- Dark mode must remain functional with updated Obsidian tokens
- Material Symbols Outlined icon font is retained (no icon library change)
- Existing component structure and file organization is preserved
- No functional/behavioral changes — this is purely visual
- Accessibility: contrast ratios must meet WCAG AA (4.5:1 for body text, 3:1 for large text)
