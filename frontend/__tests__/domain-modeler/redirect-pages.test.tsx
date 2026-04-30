/**
 * Unit Tests for Redirect Pages — Domain Modeler Layout Redesign
 *
 * Tests: /events?mode=new and /actions?mode=new redirect to /events-actions?mode=new
 *
 * Next.js `redirect()` throws a NEXT_REDIRECT error internally.
 * We capture that to verify the redirect target.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// ── Mocks ───────────────────────────────────────────────────────────────────

let mockMode: string | null = "new";

// Track redirect calls
const redirectCalls: string[] = [];

vi.mock("next/navigation", () => ({
  useSearchParams: () => ({
    get: (key: string) => (key === "mode" ? mockMode : null),
  }),
  redirect: (url: string) => {
    redirectCalls.push(url);
    // Next.js redirect throws internally; simulate that
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
}));

beforeEach(() => {
  redirectCalls.length = 0;
  mockMode = "new";
});

describe("Events redirect page", () => {
  it("redirects /events?mode=new to /events-actions?mode=new", async () => {
    mockMode = "new";
    // Dynamic import to re-execute the module with current mock state
    const mod = await import("@/app/(authenticated)/models/domain-models/events/page");
    const EventsRedirect = mod.default;

    try {
      EventsRedirect();
    } catch {
      // redirect throws
    }

    expect(redirectCalls).toContain("/models/domain-models/events-actions?mode=new");
  });

  it("redirects /events?mode=edit to /events-actions?mode=edit", async () => {
    mockMode = "edit";
    redirectCalls.length = 0;

    const mod = await import("@/app/(authenticated)/models/domain-models/events/page");
    const EventsRedirect = mod.default;

    try {
      EventsRedirect();
    } catch {
      // redirect throws
    }

    expect(redirectCalls).toContain("/models/domain-models/events-actions?mode=edit");
  });

  it("redirects /events (no mode) to /events-actions", async () => {
    mockMode = null;
    redirectCalls.length = 0;

    const mod = await import("@/app/(authenticated)/models/domain-models/events/page");
    const EventsRedirect = mod.default;

    try {
      EventsRedirect();
    } catch {
      // redirect throws
    }

    expect(redirectCalls).toContain("/models/domain-models/events-actions");
  });
});

describe("Actions redirect page", () => {
  it("redirects /actions?mode=new to /events-actions?mode=new", async () => {
    mockMode = "new";
    redirectCalls.length = 0;

    const mod = await import("@/app/(authenticated)/models/domain-models/actions/page");
    const ActionsRedirect = mod.default;

    try {
      ActionsRedirect();
    } catch {
      // redirect throws
    }

    expect(redirectCalls).toContain("/models/domain-models/events-actions?mode=new");
  });

  it("redirects /actions?mode=edit to /events-actions?mode=edit", async () => {
    mockMode = "edit";
    redirectCalls.length = 0;

    const mod = await import("@/app/(authenticated)/models/domain-models/actions/page");
    const ActionsRedirect = mod.default;

    try {
      ActionsRedirect();
    } catch {
      // redirect throws
    }

    expect(redirectCalls).toContain("/models/domain-models/events-actions?mode=edit");
  });

  it("redirects /actions (no mode) to /events-actions", async () => {
    mockMode = null;
    redirectCalls.length = 0;

    const mod = await import("@/app/(authenticated)/models/domain-models/actions/page");
    const ActionsRedirect = mod.default;

    try {
      ActionsRedirect();
    } catch {
      // redirect throws
    }

    expect(redirectCalls).toContain("/models/domain-models/events-actions");
  });
});
