# Frontend Development Guide

This guide documents the Next.js frontend architecture, directory conventions, and development patterns used in the DataAgentX platform. It serves as a reference for developers contributing frontend features, ensuring consistency across the codebase.

## Application Structure

The frontend is a Next.js application located in the `frontend/` directory. It uses the App Router with route groups to separate authenticated and unauthenticated flows.

### App Directory (`app/`)

The `app/` directory uses Next.js route groups to organize pages by authentication state:

```
app/
├── (auth)/                    # Unauthenticated flows
│   ├── login/                 # Login page
│   ├── callback/              # OAuth callback handler
│   └── error/                 # Authentication error page
├── (authenticated)/           # Protected pages (require login)
│   ├── admin/
│   ├── agents/
│   ├── ai-models/
│   ├── data/
│   ├── models/
│   ├── operations/
│   ├── overview/
│   ├── pipelines/
│   ├── profile/
│   ├── projects/
│   ├── reports/
│   └── layout.tsx             # Shared layout for authenticated pages
├── layout.tsx                 # Root layout
├── page.tsx                   # Root page (redirects)
└── globals.css
```

- **`(auth)/`** — Contains routes for unauthenticated users: login, OAuth callback, and error handling. The parentheses create a route group without affecting the URL path.
- **`(authenticated)/`** — Contains all protected application pages. These routes require a valid session. The group's `layout.tsx` wraps all child pages with authentication checks and the application shell (sidebar, navigation).

### Components Directory (`components/`)

Components are organized by feature domain, with a shared `ui/` folder for reusable primitives:

```
components/
├── admin/                     # Admin panel components
├── agents/                    # Agent management components
├── ai-models/                 # AI model configuration components
├── data/                      # Data source/object components
├── domain-modeler/            # Domain modeling components
├── layout/                    # App shell, sidebar, navigation
├── models/                    # Model-related components
├── operations/                # Operations dashboard components
├── pipeline-workspace/        # Pipeline canvas/editor components
├── pipelines/                 # Pipeline listing/management components
├── project-navigator/         # Project navigation tree
├── projects/                  # Project management components
├── providers/                 # React context providers
├── semantic-architect/        # Semantic layer components
├── ui/                        # Shared reusable UI primitives
├── workspace-services/        # Workspace service components
└── workspaces/                # Workspace management components
```

- **Feature folders** (e.g., `agents/`, `pipelines/`) contain components specific to that domain. Place new components in the folder matching their feature area.
- **`ui/`** contains shared, domain-agnostic primitives (buttons, inputs, dialogs, cards, etc.) used across multiple features. These should remain generic and not contain business logic.
- **`providers/`** contains React context providers for global concerns (theme, auth, query client).
- **`layout/`** contains the application shell components (sidebar, top navigation, breadcrumbs).

### Hooks Directory (`hooks/`)

Custom React hooks live in the `hooks/` directory at the project root:

```
hooks/
├── use-auto-save-canvas.ts
├── use-exit-persistence.ts
├── use-permission.ts
├── use-pipeline-url-sync.ts
├── use-semantic-wizard-model.ts
└── use-url-state.ts
```

Hooks follow the `use-<descriptive-name>.ts` naming convention. Place hooks here when they encapsulate reusable stateful logic that isn't tied to a single component.

### Stores Directory (`stores/`)

State management uses Zustand. Each store is a standalone file in the `stores/` directory:

```
stores/
├── auth-store.ts              # Authentication state
├── agents-store.ts            # Agent management state
├── pipelines-store.ts         # Pipeline listing state
├── pipeline-builder-store.ts  # Pipeline editor state
├── projects-store.ts          # Project management state
├── workspace-store.ts         # Active workspace state
├── ...                        # One store per domain/feature
└── types.ts                   # Shared store type definitions
```

Conventions:
- One store file per feature domain (e.g., `agents-store.ts`, `pipelines-store.ts`)
- Store files follow the `<domain>-store.ts` naming pattern
- Shared type definitions go in `stores/types.ts`
- Each store manages its own API calls, loading states, and error handling

### Lib Directory (`lib/`)

The `lib/` directory contains utilities and helpers organized by domain:

```
lib/
├── api/                       # API client, request helpers, endpoints
├── auth/                      # Authentication utilities (token handling, session)
├── schemas/                   # Zod validation schemas
├── utils/                     # General-purpose utility functions
├── rbac/                      # Role-based access control helpers
├── domain-modeler/            # Domain modeler utilities
├── pipeline-workspace/        # Pipeline workspace utilities
├── semantic-architect/        # Semantic architect utilities
├── navigation.ts              # Navigation route definitions
└── storage.ts                 # Local storage helpers
```

- **`api/`** — HTTP client configuration, request/response helpers, and API endpoint definitions
- **`auth/`** — Token parsing, session management, and authentication utilities
- **`schemas/`** — Zod schemas for form validation and API response parsing
- **`utils/`** — General-purpose helpers (formatting, string manipulation, etc.)
- **Domain-specific folders** — Complex utility logic tied to a specific feature area

## Path Alias Convention

The `@` alias maps to the frontend project root directory, providing clean and consistent import paths throughout the codebase.

### Configuration

The alias is configured in two places:

**`tsconfig.json`** — For TypeScript compilation and editor support:

```json
{
  "compilerOptions": {
    "paths": {
      "@/*": ["./*"]
    }
  }
}
```

**`vitest.config.ts`** — For test execution:

```typescript
import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
});
```

### Usage

Use the `@` alias in all import statements instead of relative paths:

```typescript
// Good — use @ alias
import { Button } from "@/components/ui/button";
import { usePermission } from "@/hooks/use-permission";
import { useAgentsStore } from "@/stores/agents-store";
import { apiClient } from "@/lib/api/client";

// Avoid — relative paths become fragile when files move
import { Button } from "../../../components/ui/button";
```

The `@` alias keeps imports readable and stable regardless of file depth in the directory tree. Both the TypeScript compiler and Vitest resolve the alias identically, so imports work in application code and tests without modification.

## UI Technology Stack

The frontend uses the following libraries for UI development:

| Library | Package | Purpose |
|---------|---------|---------|
| Tailwind CSS 4 | tailwindcss | Utility-first CSS framework for styling |
| React Hook Form | react-hook-form | Performant form state management |
| Zod | zod | Schema validation (used with React Hook Form) |
| TanStack React Table | @tanstack/react-table | Headless data grid/table library |
| Monaco Editor | @monaco-editor/react | Code editor component (VS Code engine) |
| React Flow | @xyflow/react | Node-based diagram/canvas library |
| sonner | sonner | Toast notification library |
| next-themes | next-themes | Dark/light mode theming |
| react-icons | react-icons | Icon library with multiple icon sets |

## Authentication Flow

The frontend uses Keycloak as its OpenID Connect (OIDC) identity provider. Token handling and verification are performed with the [jose](https://github.com/panva/jose) library. The authentication flow follows the standard Authorization Code flow.

### OIDC Flow Overview

```
┌──────────┐         ┌──────────────┐         ┌──────────┐
│  Browser │         │   Next.js    │         │ Keycloak │
└────┬─────┘         └──────┬───────┘         └────┬─────┘
     │  Visit protected page │                      │
     │ ─────────────────────>│                      │
     │                       │  No valid session    │
     │  Redirect to Keycloak │                      │
     │ <─────────────────────│                      │
     │                       │                      │
     │  Keycloak login page  │                      │
     │ ─────────────────────────────────────────────>
     │                       │                      │
     │  User authenticates   │                      │
     │ <─────────────────────────────────────────────
     │                       │                      │
     │  Redirect to /callback with auth code        │
     │ ─────────────────────>│                      │
     │                       │  Exchange code for   │
     │                       │  tokens              │
     │                       │ ────────────────────>│
     │                       │                      │
     │                       │  ID token + access   │
     │                       │  token returned      │
     │                       │ <────────────────────│
     │                       │                      │
     │                       │  Verify JWT with jose│
     │                       │  (JWKS validation)   │
     │                       │                      │
     │  Session established  │                      │
     │ <─────────────────────│                      │
     │  Redirect to app      │                      │
```

**Step-by-step:**

1. **User visits a protected page** — Any route under `(authenticated)/` requires a valid session.
2. **Redirect to Keycloak** — If no session exists, the user is redirected to the Keycloak login page with the appropriate OIDC parameters (client ID, redirect URI, response type, scope).
3. **User authenticates** — The user enters credentials on the Keycloak login page.
4. **Keycloak redirects to callback** — After successful authentication, Keycloak redirects the browser to the `(auth)/callback` route with an authorization code in the query parameters.
5. **Code exchange** — The callback route exchanges the authorization code for tokens (ID token, access token, refresh token) by calling Keycloak's token endpoint.
6. **JWT verification** — The `jose` library verifies the returned JWT tokens against Keycloak's JWKS (JSON Web Key Set) endpoint, ensuring token integrity and authenticity.
7. **Session established** — Tokens are stored and the user session is created. The user is redirected to the originally requested page.

### Callback Route (`(auth)/callback`)

The `(auth)/callback` route handles the OAuth redirect from Keycloak. It:

1. Extracts the `code` parameter from the URL query string
2. Sends a POST request to Keycloak's token endpoint to exchange the code for tokens
3. Uses the `jose` library to decode and verify the JWT tokens
4. Stores the tokens and establishes the user session
5. Redirects the user to the application

This route is part of the `(auth)` route group, meaning it does not require an existing session to be accessed.

### jose Library Usage

The [jose](https://github.com/panva/jose) library handles all JWT operations in the frontend:

- **Token verification** — Validates token signatures against Keycloak's JWKS endpoint using RS256
- **Token decoding** — Extracts claims (user info, roles, expiration) from ID and access tokens
- **Key fetching** — Retrieves and caches the JSON Web Key Set from Keycloak for signature verification

```typescript
import { jwtVerify, createRemoteJWKSet } from "jose";

// Create a JWKS fetcher pointing to Keycloak's certs endpoint
const JWKS = createRemoteJWKSet(
  new URL(
    `${process.env.NEXT_PUBLIC_KEYCLOAK_URL}/realms/${process.env.NEXT_PUBLIC_KEYCLOAK_REALM}/protocol/openid-connect/certs`
  )
);

// Verify and decode a token
const { payload } = await jwtVerify(token, JWKS, {
  issuer: `${process.env.NEXT_PUBLIC_KEYCLOAK_URL}/realms/${process.env.NEXT_PUBLIC_KEYCLOAK_REALM}`,
});
```

### Build-Time Environment Variables

The authentication flow requires the following environment variables, which are baked into the frontend at build time (prefixed with `NEXT_PUBLIC_`):

| Variable | Description | Example |
|----------|-------------|---------|
| `NEXT_PUBLIC_KEYCLOAK_URL` | Keycloak server base URL | `https://auth.dataagentx.ai` |
| `NEXT_PUBLIC_KEYCLOAK_REALM` | Keycloak realm name for the application | `dataagentx` |
| `NEXT_PUBLIC_KEYCLOAK_CLIENT_ID` | OIDC client ID registered in Keycloak | `dataagentx-frontend` |
| `NEXT_PUBLIC_APP_URL` | Application URL used as the redirect URI for OAuth callbacks | `https://dev.dataagentx.ai` |

These variables are required at build time because Next.js inlines `NEXT_PUBLIC_*` values during the build process. They must be passed as build arguments in the Dockerfile (see [Production Build Process](#production-build-process) section) and set in the CI/CD pipeline for each environment.

The callback redirect URI is constructed as:

```
${NEXT_PUBLIC_APP_URL}/callback
```

This must match the "Valid Redirect URIs" configured in the Keycloak client settings for the `dataagentx` realm.

## Testing Setup

The frontend uses [Vitest](https://vitest.dev/) as its test runner, [React Testing Library](https://testing-library.com/docs/react-testing-library/intro/) for component tests, and [fast-check](https://fast-check.dev/) for property-based testing.

### Vitest Configuration

Vitest is configured in `vitest.config.ts` with the **jsdom** environment for DOM simulation and the `@` path alias so imports in tests resolve identically to application code:

```typescript
import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    globals: true,
    environment: "jsdom",
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
});
```

Key settings:
- **`globals: true`** — Vitest globals (`describe`, `it`, `expect`, `vi`) are available without explicit imports
- **`environment: "jsdom"`** — Tests run in a simulated browser environment (DOM APIs, `window`, `document` are available)
- **`@` alias** — Matches the `tsconfig.json` path alias, so `@/components/...` imports work in tests without modification

### React Testing Library

React Testing Library is used for component tests. It encourages testing components the way users interact with them — by querying rendered output rather than internal implementation details.

```typescript
import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MyComponent } from "@/components/ui/my-component";

describe("MyComponent", () => {
  it("renders the label text", () => {
    render(<MyComponent label="Hello" />);
    expect(screen.getByText("Hello")).toBeInTheDocument();
  });

  it("calls onClick when the button is pressed", () => {
    const handleClick = vi.fn();
    render(<MyComponent label="Click me" onClick={handleClick} />);
    fireEvent.click(screen.getByRole("button"));
    expect(handleClick).toHaveBeenCalledOnce();
  });
});
```

The `@testing-library/jest-dom` package is included for additional matchers like `toBeInTheDocument()`, `toHaveClass()`, and `toBeVisible()`.

### fast-check (Property-Based Testing)

[fast-check](https://fast-check.dev/) generates random inputs to verify that properties hold across a wide range of cases, catching edge cases that example-based tests might miss.

```typescript
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { formatCurrency } from "@/lib/utils/format";

describe("formatCurrency properties", () => {
  it("always returns a string starting with $", () => {
    fc.assert(
      fc.property(fc.float({ min: 0, max: 1_000_000, noNaN: true }), (amount) => {
        const result = formatCurrency(amount);
        expect(result.startsWith("$")).toBe(true);
      })
    );
  });

  it("never returns NaN in the output", () => {
    fc.assert(
      fc.property(fc.float({ min: 0, max: 1_000_000, noNaN: true }), (amount) => {
        const result = formatCurrency(amount);
        expect(result).not.toContain("NaN");
      })
    );
  });
});
```

Property-based test files use the `.pbt.test.ts` suffix (e.g., `model-creation-store.pbt.test.ts`) to distinguish them from standard unit tests.

### Running Tests

Run the full test suite with a single command:

```bash
npm test
```

This executes `vitest --run`, which performs a single-pass execution of all test files and exits. It does not enter watch mode, making it suitable for CI pipelines and pre-commit checks.

For development with watch mode (re-runs on file changes):

```bash
npx vitest
```

## Production Build

The frontend uses a multi-stage Docker build for production deployments. The build produces a minimal container image using Next.js standalone output mode.

### Standalone Output Mode

The Next.js configuration in `next.config.ts` enables standalone output:

```typescript
const nextConfig: NextConfig = {
  output: "standalone",
};
```

When `output: 'standalone'` is set, `next build` produces a self-contained `.next/standalone` directory that includes only the files needed to run the application in production — a minimal `server.js`, the required `node_modules` subset, and the compiled application code. This eliminates the need to install the full `node_modules` in the production image, resulting in significantly smaller container images.

### Dockerfile.prod Multi-Stage Build

The production Dockerfile (`frontend/Dockerfile.prod`) uses three stages to separate concerns and minimize the final image size:

#### Stage 1: `deps` — Install Dependencies

```dockerfile
FROM node:20-slim AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci
```

This stage installs all `node_modules` using a clean install (`npm ci`). By isolating dependency installation, Docker can cache this layer and skip it when only source code changes.

#### Stage 2: `builder` — Build the Application

```dockerfile
FROM node:20-slim AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

ARG NEXT_PUBLIC_KEYCLOAK_URL
ARG NEXT_PUBLIC_KEYCLOAK_REALM
ARG NEXT_PUBLIC_KEYCLOAK_CLIENT_ID
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_API_BASE_URL

ENV NEXT_PUBLIC_KEYCLOAK_URL=$NEXT_PUBLIC_KEYCLOAK_URL
ENV NEXT_PUBLIC_KEYCLOAK_REALM=$NEXT_PUBLIC_KEYCLOAK_REALM
ENV NEXT_PUBLIC_KEYCLOAK_CLIENT_ID=$NEXT_PUBLIC_KEYCLOAK_CLIENT_ID
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL
ENV NEXT_PUBLIC_API_BASE_URL=$NEXT_PUBLIC_API_BASE_URL

RUN npm run build
```

This stage copies the installed `node_modules` from the `deps` stage, then copies the full source code. Build arguments are declared and set as environment variables so Next.js can inline them into the JavaScript bundle during compilation. The `npm run build` command produces the standalone output in `.next/standalone`.

#### Stage 3: `runner` — Production Runtime

```dockerfile
FROM node:20-slim AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static

EXPOSE 3000
CMD ["node", "server.js"]
```

The final stage starts from a clean `node:20-slim` image and copies only what's needed to run:

- `public/` — Static assets (images, icons, etc.)
- `.next/standalone` — The self-contained Node.js server and minimal dependencies
- `.next/static` — Compiled client-side assets (JS, CSS chunks)

The resulting image is minimal — no source code, no dev dependencies, no build tooling.

### Required Build Arguments

All `NEXT_PUBLIC_*` variables must be provided at build time because Next.js inlines them into the client-side JavaScript bundle during compilation. They cannot be changed at runtime.

| Build Argument | Description | Example |
|----------------|-------------|---------|
| `NEXT_PUBLIC_KEYCLOAK_URL` | Keycloak server base URL | `https://auth.dataagentx.ai` |
| `NEXT_PUBLIC_KEYCLOAK_REALM` | Keycloak realm for the application | `dataagentx` |
| `NEXT_PUBLIC_KEYCLOAK_CLIENT_ID` | OIDC client ID registered in Keycloak | `dataagentx-frontend` |
| `NEXT_PUBLIC_APP_URL` | Application URL (used as OAuth redirect URI) | `https://dev.dataagentx.ai` |
| `NEXT_PUBLIC_API_BASE_URL` | Backend API base URL | `https://api-dev.dataagentx.ai` |

### Building the Production Image

Run the Docker build from the `frontend/` directory, passing all required build arguments:

```bash
docker build -f Dockerfile.prod \
  --build-arg NEXT_PUBLIC_KEYCLOAK_URL=https://auth.dataagentx.ai \
  --build-arg NEXT_PUBLIC_KEYCLOAK_REALM=dataagentx \
  --build-arg NEXT_PUBLIC_KEYCLOAK_CLIENT_ID=dataagentx-frontend \
  --build-arg NEXT_PUBLIC_APP_URL=https://dev.dataagentx.ai \
  --build-arg NEXT_PUBLIC_API_BASE_URL=https://api-dev.dataagentx.ai \
  -t registry.digitalocean.com/msquare-container-registry/frontend:dev \
  .
```

Replace the argument values with the appropriate values for the target environment (dev, stage, or prod). The image tag follows the convention `frontend:<environment>` as described in the [Architecture Overview](./architecture-overview.md).

## Related Documents

- [Architecture Overview](./architecture-overview.md)
- [Local Setup Guide](./local-setup-guide.md)
- [Contribution Guide](./contribution-guide.md)
