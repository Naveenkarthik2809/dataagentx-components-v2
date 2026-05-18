# Contribution Guide

This guide covers the team's development workflow and contribution guidelines for the DataAgentX project. It describes how code moves from development through staging to production, the conventions for branching and naming, and the processes that ensure code quality at every step.

## Branching Strategy

The project uses three long-lived branches that map directly to deployment environments. Code flows in one direction through these branches, progressing from development to production.

### Main Branches

| Branch | Environment | Namespace | Purpose |
|--------|-------------|-----------|---------|
| `dev` | Development | `dataagentx-dev` | Active development and integration testing |
| `stage` | Staging | `dataagentx-stage` | Pre-production validation and QA |
| `main` | Production | `dataagentx` | Live production environment |

### Merge Direction

Code always flows forward through the pipeline:

```
feature branches → dev → stage → main
```

- **Feature branches** are created from `dev` and merged back into `dev` via pull request.
- **dev → stage**: Once features are validated in the dev environment, `dev` is merged into `stage` for pre-production testing.
- **stage → main**: After QA approval in staging, `stage` is merged into `main` to deploy to production.

> Never merge directly into `main` or `stage` from a feature branch. Always follow the sequential promotion path.

### Branch-to-Environment Mapping

Each branch triggers automatic deployment to its corresponding Kubernetes namespace:

- **`dev`** branch deploys to the `dataagentx-dev` namespace (accessible at `dev.dataagentx.ai`, `api-dev.dataagentx.ai`, `auth-dev.dataagentx.ai`)
- **`stage`** branch deploys to the `dataagentx-stage` namespace (accessible at `stage.dataagentx.ai`, `api-stage.dataagentx.ai`, `auth-stage.dataagentx.ai`)
- **`main`** branch deploys to the `dataagentx` namespace (accessible at `dataagentx.ai`, `api.dataagentx.ai`, `auth.dataagentx.ai`)

### Branch Naming Conventions

Feature branches should follow these naming patterns:

| Prefix | Use Case | Example |
|--------|----------|---------|
| `feature/` | New functionality | `feature/user-dashboard` |
| `fix/` | Bug fixes | `fix/login-redirect-loop` |
| `hotfix/` | Urgent production fixes | `hotfix/api-timeout` |
| `chore/` | Maintenance and tooling | `chore/update-dependencies` |
| `docs/` | Documentation changes | `docs/update-setup-guide` |

Branch names should be lowercase, use hyphens as separators, and be descriptive but concise. Avoid special characters and keep names under 50 characters.

## Code Review and Pull Requests

All code changes require peer review before merging. This section covers the approval requirements, PR formatting conventions, and guidelines for reviewers.

### Minimum Approvals

| Target Branch | Required Approvals | Notes |
|---------------|-------------------|-------|
| `dev` | 1 | Standard feature and fix PRs |
| `stage` | 1 | Promotion from dev after validation |
| `main` | 2 | Production hotfixes require two approvals |

- At least **1 approval** is required before any PR can be merged.
- **Production hotfixes** (PRs targeting `main` directly via `hotfix/` branches) require **2 approvals** to reduce risk of introducing issues in production.
- The PR author cannot approve their own pull request.

### PR Title Conventions

Use [Conventional Commit](https://www.conventionalcommits.org/) format for PR titles:

```
<type>: <short description>
```

| Type | Purpose | Example |
|------|---------|---------|
| `feat:` | New feature or functionality | `feat: add user dashboard page` |
| `fix:` | Bug fix | `fix: resolve login redirect loop` |
| `chore:` | Maintenance, dependencies, tooling | `chore: upgrade Temporal SDK to 1.5` |
| `docs:` | Documentation changes | `docs: update local setup guide` |

**Rules:**
- Keep the title under **70 characters** (including the type prefix).
- Use lowercase after the colon.
- Write in imperative mood ("add feature" not "added feature").

### PR Description Conventions

Every PR description should include the following sections:

```markdown
## Summary
Brief explanation of what this PR does and why.

## What Was Tested
- List of manual or automated tests performed
- Commands run to verify behavior

## Breaking Changes
- List any breaking API changes, schema migrations, or config changes
- Write "None" if there are no breaking changes
```

- Link related issues or tickets when applicable.
- Include screenshots for UI changes.
- Call out any areas where you'd like focused review attention.

### Review Criteria

#### When to Request Changes

Request changes when you identify any of the following:

- **Bugs**: Logic errors, incorrect behavior, or regressions
- **Security issues**: Exposed secrets, missing input validation, authentication bypasses, SQL injection vectors
- **Missing tests**: New functionality without corresponding unit or integration tests
- **Breaking API changes without migration**: Endpoint removals, response schema changes, or renamed fields without a documented migration path or versioning strategy

#### When to Approve

Approve the PR when all of the following are satisfied:

- Code is **correct** and implements the intended behavior
- All **tests pass** (CI checks are green)
- Code **follows project conventions** (naming, file structure, patterns documented in this guide)
- No **security concerns** are present
- PR description adequately explains the change and testing performed

> When in doubt, leave a comment asking for clarification rather than blocking with a change request. Reserve "Request Changes" for issues that must be fixed before merge.


## Testing Expectations

The project uses **Vitest** with **React Testing Library** for frontend testing. All new code should include appropriate test coverage before submitting a pull request.

### Running Tests

```bash
npm run test
```

This command runs `vitest --run`, which executes all tests in a single pass (non-watch mode). Run this locally before pushing your branch to catch failures early.

### Minimum Test Scope

Before submitting a PR, ensure the following test coverage is in place:

- **Unit tests for new utility functions**: Any new helper, formatter, parser, or logic function in `lib/` or `utils/` must have corresponding unit tests that verify correct behavior with representative inputs and edge cases.
- **Component behavior tests for new UI components**: Any new React component must have tests that verify its interactive behavior (user events, state changes, conditional rendering) using React Testing Library. Focus on testing what the user sees and does, not implementation details.

> PRs that introduce new utility functions or UI components without the corresponding tests will be sent back for revision during code review.

## Linting and Code Quality

The project uses **ESLint** to enforce consistent code style and catch common issues in frontend code.

### Running Lint Checks

```bash
npm run lint
```

Run this command locally before pushing to ensure your code meets the project's quality standards.

### Merge Requirement

**All linting checks must pass before a pull request can be merged.** The CI pipeline runs `npm run lint` automatically on every PR, and a failing lint check will block the merge. Fix all reported issues before requesting review.

Common lint issues to watch for:

- Unused imports or variables
- Missing dependency arrays in React hooks
- Incorrect TypeScript types
- Inconsistent formatting

> If you believe a lint rule is producing a false positive, discuss it with the team rather than adding inline disable comments. Suppressing rules without consensus erodes code quality over time.


## CI/CD Pipeline

The project uses GitHub Actions for continuous integration and deployment. Two workflow files handle the backend and frontend independently, each triggered by pushes to the environment branches.

### Workflows

| Workflow File | Service | Description |
|--------------|---------|-------------|
| `deploy-backend.yml` | FastAPI backend | Builds the Docker image, pushes to the container registry, and deploys to the target Kubernetes namespace |
| `deploy-frontend.yml` | Next.js frontend | Builds the Docker image with build-time environment variables, pushes to the container registry, and deploys to the target Kubernetes namespace |

### Workflow Triggers

Each workflow is triggered automatically when code is pushed to one of the environment branches. The target namespace is determined by the branch:

| Branch | Target Namespace | Environment |
|--------|-----------------|-------------|
| `dev` | `dataagentx-dev` | Development |
| `stage` | `dataagentx-stage` | Staging |
| `main` | `dataagentx` | Production |

Pushing or merging into any of these branches starts the corresponding workflow. Feature branches do not trigger deployments — only the three long-lived branches above initiate CI/CD runs.

### Deployment Verification Steps

After merging into an environment branch, verify the deployment succeeded:

1. **Check GitHub Actions run status**
   Navigate to the repository's Actions tab and confirm the workflow run completed successfully (green checkmark).

2. **Verify pods are running**
   Confirm the updated pods are healthy in the target namespace:
   ```bash
   kubectl get pods -n <namespace>
   ```
   Replace `<namespace>` with `dataagentx-dev`, `dataagentx-stage`, or `dataagentx` depending on the branch. All pods should show `Running` status with ready containers.

3. **Check the health endpoint**
   Verify the backend is responding:
   ```bash
   # Dev
   curl https://api-dev.dataagentx.ai/health/ready

   # Stage
   curl https://api-stage.dataagentx.ai/health/ready

   # Production
   curl https://api.dataagentx.ai/health/ready
   ```
   A successful response confirms the backend deployed correctly and can reach its dependencies.

4. **Verify frontend loads in browser**
   Open the frontend URL for the target environment and confirm the application loads without errors:
   - Dev: `https://dev.dataagentx.ai`
   - Stage: `https://stage.dataagentx.ai`
   - Production: `https://dataagentx.ai`

---

## Related Documents

- [Local Setup Guide](./local-setup-guide.md) — Set up your local development environment
- [Backend Development Guide](./backend-development-guide.md) — FastAPI patterns and conventions
- [Frontend Development Guide](./frontend-development-guide.md) — Next.js patterns and conventions
- [First-Day Checklist](./first-day-checklist.md) — Quick-start checklist for day one
