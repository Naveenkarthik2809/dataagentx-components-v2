# Implementation Plan: Frontend POC (DataAgentX)

## Overview

Incremental implementation of the Next.js frontend POC with the Stitch Brutalist design system. Tasks are ordered foundation-first: project scaffolding → design system tokens → auth infrastructure → mock data layer → app shell & layout → shared UI components → section pages (10 sections, 65 pages) → Docker containerization. Each task builds on the previous and references specific requirements.

## Tasks

- [ ] 1. Scaffold Next.js project and install dependencies
  - [ ] 1.1 Initialize Next.js 16 project with App Router and TypeScript 5.9
    - Run `npx create-next-app@latest` with `--app`, `--typescript`, `--tailwind`, `--src-dir=false`, `--turbopack`
    - Create `frontend/package.json`, `frontend/tsconfig.json`, `frontend/next.config.ts`
    - _Requirements: Introduction (tech stack)_
  - [ ] 1.2 Install all runtime and dev dependencies
    - Runtime: `zustand`, `@tanstack/react-table`, `react-hook-form`, `@hookform/resolvers`, `zod`, `next-themes`, `sonner`, `@monaco-editor/react`, `jose` (JWT decode)
    - Dev: `@types/node`, `@types/react`, `tailwindcss`, `postcss`, `autoprefixer`
    - _Requirements: Introduction (tech stack)_
  - [ ] 1.3 Create the base directory structure
    - Create directories: `app/`, `app/(auth)/`, `app/(authenticated)/`, `components/layout/`, `components/providers/`, `components/ui/`, `hooks/`, `lib/api/`, `lib/auth/`, `lib/mock/`, `lib/mock/generators/`, `lib/rbac/`, `lib/schemas/`, `stores/`
    - _Requirements: Design (Project Structure)_
  - [ ] 1.4 Create `.env.local` and `.env.example` with Keycloak environment variables
    - Define: `NEXT_PUBLIC_KEYCLOAK_URL`, `NEXT_PUBLIC_KEYCLOAK_REALM`, `NEXT_PUBLIC_KEYCLOAK_CLIENT_ID`, `NEXT_PUBLIC_APP_URL`
    - _Requirements: 25.3, 25.5, 25.6_

- [ ] 2. Implement design system tokens and Tailwind configuration
  - [ ] 2.1 Create `app/globals.css` with all CSS custom properties
    - Define `:root` block with all Alabaster color tokens, layout tokens (`--sidenav-width`, `--topbar-height`, `--copilot-width`, etc.), shadow tokens (`--shadow-brutalist`, `--shadow-brutalist-left`, `--shadow-error`), glassmorphism tokens (`--glass-bg-opacity`, `--glass-blur`), font tokens (`--font-headline`, `--font-body`, `--font-label`, `--font-mono`), and typography scale tokens (`--text-display-lg` through `--text-label-sm`)
    - Define `.dark` block with all Obsidian color token overrides and Obsidian shadow/glassmorphism overrides
    - Define `.canvas-dot-grid` utility class using `outline-variant` token color
    - Define Material Symbols Outlined font-variation-settings base style
    - Set body defaults: `font-body`, selection colors using `primary-container`/`on-primary` tokens
    - Values extracted from Stitch HTML `tailwind.config` objects and DESIGN.md files
    - _Requirements: 1.1, 1.2, 1.7, 1.8, 1.9, 1.10, 1.12_
  - [ ] 2.2 Create `tailwind.config.ts` with token-based theme extensions
    - Set `darkMode: "class"`
    - Extend `colors` mapping every token name to `var(--color-*)` CSS custom properties
    - Extend `fontFamily` with `headline`, `body`, `label`, `mono` referencing `var(--font-*)` tokens
    - Set `borderRadius` to `0px` for all sizes except `full: "9999px"`
    - Extend `boxShadow` with `brutalist`, `brutalist-left`, `ambient`, `brutalist-error` referencing `var(--shadow-*)` tokens
    - Extend `spacing` with `sidenav`, `sidenav-collapsed`, `topbar`, `copilot` referencing layout tokens
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.6, 1.7, 1.8_
  - [ ] 2.3 Configure font loading via `next/font` or Google Fonts link
    - Load Space Grotesk (300-900), Manrope (200-800), JetBrains Mono (400-500)
    - Load Material Symbols Outlined with variable font settings
    - _Requirements: 1.4, 1.5, 1.11_
  - [ ] 2.4 Create `components/ui/icon.tsx` — Material Symbols Outlined wrapper
    - Render `<span className="material-symbols-outlined">` with configurable `aria-hidden` for decorative icons
    - Support filled variant via `font-variation-settings: 'FILL' 1`
    - _Requirements: 1.11, 21.6_

- [ ] 3. Implement authentication infrastructure
  - [ ] 3.1 Create `lib/auth/types.ts` with UserContext, AuthState, Action, Resource types
    - `UserContext`: userId, email, name, roles (from `realm_access.roles`), permissions (from `resource_access.{clientId}.roles`), workspaceId
    - `AuthState`: user, isAuthenticated, isLoading
    - `Action`: "view" | "create" | "edit" | "delete" | "execute" | "export"
    - _Requirements: 2.2, 2.3, 3.2_
  - [ ] 3.2 Create `lib/auth/keycloak-config.ts` with Keycloak environment config
    - Export `keycloakConfig` object reading from `NEXT_PUBLIC_KEYCLOAK_*` env vars
    - _Requirements: 25.3, 25.6_
  - [ ] 3.3 Create `lib/rbac/check-permission.ts` with permission utilities
    - Implement `checkPermission(permissions, resource, action)` — matches exact, section wildcard (`data.*:view`), and superadmin (`*:*`). Deny-by-default
    - Implement `hasSectionAccess(permissions, section)` — checks if any `view` permission exists for the section
    - Implement `getResourceFromPath(pathname)` — resolves URL path to `{section}.{page}` resource identifier
    - No hardcoded permission matrix — pure string matching against JWT permissions array
    - _Requirements: 3.1, 3.5, 3.6, 3.16_
  - [ ] 3.4 Create `components/providers/auth-provider.tsx` with Keycloak OIDC context
    - On mount: check for existing session via `access_token` cookie
    - Expose via `useAuth()`: user, isAuthenticated, isLoading, login(), logout(), hasRole(), hasPermission()
    - `hasPermission()` delegates to `checkPermission()` using `user.permissions` from JWT
    - Token refresh: attempt refresh_token exchange before redirecting to login
    - Re-evaluate permissions on token refresh
    - Logout: call Keycloak `end_session_endpoint`, clear cookies, redirect to `/login`
    - _Requirements: 2.1, 2.2, 2.4, 2.5, 2.6, 3.2, 3.4, 3.5, 3.15_
  - [ ] 3.5 Create `app/(auth)/login/page.tsx` — Keycloak login redirect page
    - Read `returnUrl` from query params, redirect to Keycloak authorize endpoint
    - _Requirements: 2.1_
  - [ ] 3.6 Create `app/(auth)/callback/page.tsx` — OIDC callback handler
    - Exchange authorization code for tokens via Keycloak token endpoint
    - Store tokens in httpOnly cookies via server action
    - Extract UserContext from JWT claims including `resource_access.{clientId}.roles` for permissions
    - Redirect to `returnUrl` or `/overview/dashboard`
    - _Requirements: 2.2, 3.2_
  - [ ] 3.7 Create `middleware.ts` — Auth + granular RBAC middleware
    - Allow public paths: `/login`, `/callback`, `/_next`, `/favicon.ico`
    - Redirect to `/login?returnUrl={path}` if no `access_token` cookie
    - Decode JWT, extract permissions from `resource_access.{clientId}.roles`
    - Resolve resource from path via `getResourceFromPath()`, check `{resource}:view` permission
    - Redirect to `/overview/dashboard` if permission denied
    - Inject `x-user-id`, `x-user-roles`, `x-user-permissions` headers
    - _Requirements: 2.1, 2.3, 2.7, 3.6_
  - [ ] 3.8 Create `hooks/use-permission.ts` and `components/ui/permission-gate.tsx`
    - `usePermission(resource, action)` hook — returns boolean from `useAuth().hasPermission()`
    - `<PermissionGate resource action fallback?>` — conditionally renders children or fallback
    - _Requirements: 3.11, 3.12_
