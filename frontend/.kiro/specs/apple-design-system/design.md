# Apple Design System Migration — Design

## Architecture Overview

The migration is purely a token-level change. The existing architecture remains:

```
globals.css (tokens) → tailwind.config.ts (maps tokens to utilities) → components (use utilities)
```

No component file needs hardcoded values. All visual changes propagate through the token layer.

---

## Token Mapping: Current → Apple

### Font Stack

```css
/* Current */
--font-headline: 'Space Grotesk', sans-serif;
--font-body: 'Manrope', sans-serif;
--font-label: 'Manrope', sans-serif;
--font-mono: 'JetBrains Mono', monospace;

/* Apple */
--font-headline: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
--font-body: -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
--font-label: -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
--font-mono: 'SF Mono', 'JetBrains Mono', 'Fira Code', monospace;
```

### Color Palette (Light)

| Token | Current | Apple | Rationale |
|-------|---------|-------|-----------|
| surface | #F8F9FA | #ffffff | Apple uses pure white as base |
| surface-container-low | #F3F4F5 | #f5f5f7 | Apple's signature gray |
| surface-container | #EDEEEF | #f5f5f7 | Flatter hierarchy |
| surface-container-high | #E7E8E9 | #e8e8ed | Slightly darker for emphasis |
| surface-container-highest | #E1E3E4 | #d2d2d7 | Borders/dividers |
| surface-container-lowest | #FFFFFF | #ffffff | Same |
| primary | #0038D1 | #0071e3 | Apple's link/action blue |
| on-surface | #191C1D | #1d1d1f | Apple's text black |
| on-surface-variant | #444655 | #6e6e73 | Apple's secondary text |
| outline | #747687 | #d2d2d7 | Apple uses very light borders |
| outline-variant | #C4C5D8 | #e8e8ed | Even lighter |
| error | #BA1A1A | #de071c | Apple's red |
| tertiary | #8B2D00 | #bf4800 | Apple's orange (badges) |

### Color Palette (Dark)

| Token | Current | Apple |
|-------|---------|-------|
| surface | #131316 | #000000 |
| surface-container-low | #1B1B1E | #1c1c1e |
| surface-container | #1F1F22 | #2c2c2e |
| surface-container-high | #2A2A2D | #3a3a3c |
| on-surface | #E4E1E6 | #f5f5f7 |
| primary | #C0C1FF | #2997ff |

### Border Radius

```css
/* Current: All 0px (brutalist) */
/* Apple: Generous rounding */
DEFAULT: 12px
sm: 8px
md: 12px
lg: 18px
xl: 22px
full: 9999px
```

### Shadows

```css
/* Current: Hard offset brutalist */
/* Apple: Subtle diffused or none */
--shadow-brutalist: 0 4px 24px rgba(0, 0, 0, 0.04);
--shadow-card: 0 4px 24px rgba(0, 0, 0, 0.06);
--shadow-ambient: none;
```

---

## Component Pattern Changes

### Navigation (Side Nav)
- Remove: `border-l-4 border-primary` active indicator
- Add: `text-primary font-semibold` for active state
- Remove: `uppercase tracking-widest` from nav labels
- Add: Sentence case, normal tracking, `font-medium`

### Cards
- Remove: `border border-outline-variant` pattern
- Keep: Background color differentiation (`bg-surface-container-low` on `bg-surface`)
- Add: `rounded-lg` (18px) via token
- Shadow: Use `shadow-card` (very subtle) or none

### Buttons
- Primary: `bg-primary text-on-primary rounded-full px-6 py-3 font-medium`
- Secondary: `text-primary font-medium` (link-style, no border)
- Destructive: `bg-error text-on-error rounded-full`

### Tables
- Headers: Sentence case, `text-on-surface-variant`, `font-medium` (not bold uppercase)
- Rows: No visible borders between rows, use subtle `border-b border-outline-variant/30`
- Hover: `bg-surface-container-low` (very subtle)

### Badges/Labels
- Remove: `uppercase tracking-widest font-black text-[10px]`
- Add: `text-xs font-medium rounded-full px-3 py-1`
- Use background tints: `bg-primary/10 text-primary`

### Top Bar
- Frosted glass: `bg-surface/72 backdrop-blur-[20px] backdrop-saturate-[180%]`
- Slim height: `3rem`
- No bottom border (or very subtle `border-b border-outline-variant/20`)

---

## Files to Modify

### Token Layer (2 files)
1. `frontend/app/globals.css` — All CSS custom properties
2. `frontend/tailwind.config.ts` — Border radius values

### Font Layer (1 file)
3. `frontend/app/layout.tsx` — Remove Google Font imports, use system fonts

### Component Layer (pattern updates across ~150 files)
Components that use these patterns need updating:
- `uppercase tracking-widest` → sentence case, normal tracking
- `border-l-4 border-primary` → `text-primary font-semibold`
- `font-black` → `font-semibold`
- `border border-outline-variant` on cards → remove border, rely on bg contrast
- `shadow-brutalist` → `shadow-card` or remove

### Key component files requiring pattern changes:
- `components/layout/side-nav.tsx`
- `components/layout/top-bar.tsx`
- `components/layout/app-shell.tsx`
- `components/ui/metric-card.tsx`
- `components/ui/status-badge.tsx`
- `components/ui/data-table.tsx`
- All `*-card.tsx` components (agent-card, pipeline-card, etc.)
- All `*-sidebar.tsx` components
- All page headers across 46+ pages

---

## Migration Strategy

**Phase 1: Token swap** (globals.css + tailwind.config.ts + layout.tsx)
- Instant visual transformation for ~70% of the UI
- All components automatically pick up new colors, fonts, shadows, radii

**Phase 2: Component pattern cleanup**
- Remove brutalist patterns (uppercase, tracking, border-left, hard borders)
- Update to Apple patterns (sentence case, rounded pills, link buttons)

**Phase 3: Verification**
- Check all 46+ pages render correctly
- Verify dark mode
- Verify WCAG AA contrast ratios
- Verify no hardcoded values leaked in

---

## Accessibility Considerations

| Check | Apple Value | WCAG AA Requirement | Pass? |
|-------|------------|---------------------|-------|
| Body text (#1d1d1f on #ffffff) | 16.75:1 | 4.5:1 | ✅ |
| Secondary text (#6e6e73 on #ffffff) | 4.56:1 | 4.5:1 | ✅ (borderline) |
| Primary blue (#0071e3 on #ffffff) | 4.5:1 | 3:1 (large text/UI) | ✅ |
| Dark: body (#f5f5f7 on #000000) | 19.4:1 | 4.5:1 | ✅ |
| Dark: primary (#2997ff on #000000) | 6.5:1 | 3:1 | ✅ |
