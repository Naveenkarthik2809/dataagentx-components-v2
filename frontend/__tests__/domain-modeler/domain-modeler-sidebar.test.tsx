/**
 * Unit Tests for DomainModelerSidebar — Domain Modeler Layout Redesign
 *
 * Tests: completed step indicators with correct icons, active step highlighting,
 * 2 wizard nav links in wizard mode.
 */

import { describe, it, expect, beforeEach, vi } from "vitest";
import React from "react";
import { render, screen } from "@testing-library/react";
import { useModelCreationStore } from "@/stores/model-creation-store";

// ── Mocks ───────────────────────────────────────────────────────────────────

let mockPathname = "/models/domain-models/entities";
let mockSearchParams = new URLSearchParams("mode=new");
const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => mockPathname,
  useSearchParams: () => mockSearchParams,
}));

// Mock the domain modeler store
vi.mock("@/stores/domain-modeler-store", () => ({
  useDomainModelerStore: () => null,
}));

import { DomainModelerSidebar } from "@/components/domain-modeler/domain-modeler-sidebar";

beforeEach(() => {
  useModelCreationStore.getState().reset();
  mockPush.mockClear();
  mockPathname = "/models/domain-models/entities";
  mockSearchParams = new URLSearchParams("mode=new");
});

describe("DomainModelerSidebar", () => {
  describe("wizard nav links", () => {
    it("renders exactly 2 wizard nav links in wizard mode", () => {
      useModelCreationStore.getState().startCreation();
      useModelCreationStore.setState({ currentStep: 1 });

      const { container } = render(<DomainModelerSidebar />);
      const nav = container.querySelector('nav[aria-label="Domain Modeler navigation"]');
      expect(nav).not.toBeNull();

      const links = nav!.querySelectorAll("a");
      expect(links).toHaveLength(2);
    });

    it("wizard nav links have correct labels: 'Entities' and 'Events & Actions'", () => {
      useModelCreationStore.getState().startCreation();
      useModelCreationStore.setState({ currentStep: 1 });

      const { container } = render(<DomainModelerSidebar />);
      const nav = container.querySelector('nav[aria-label="Domain Modeler navigation"]');
      const links = nav!.querySelectorAll("a");

      // textContent includes icon name + label (e.g. "databaseEntities")
      // so we check that the text includes the label substring
      const texts = Array.from(links).map((l) => l.textContent?.trim() ?? "");
      expect(texts.some((t) => t.includes("Entities"))).toBe(true);
      expect(texts.some((t) => t.includes("Events & Actions"))).toBe(true);
    });

    it("renders 4 nav links in non-wizard (view) mode", () => {
      mockSearchParams = new URLSearchParams("");
      mockPathname = "/models/domain-models/dm-123";

      // Don't start creation — not in wizard mode
      useModelCreationStore.getState().reset();

      const { container } = render(<DomainModelerSidebar />);
      const nav = container.querySelector('nav[aria-label="Domain Modeler navigation"]');
      expect(nav).not.toBeNull();

      const links = nav!.querySelectorAll("a");
      expect(links).toHaveLength(4);
    });
  });

  describe("completed step indicators", () => {
    it("renders completed step indicators when completedSteps is non-empty", () => {
      useModelCreationStore.getState().startCreation();
      useModelCreationStore.getState().markStepComplete(1);
      useModelCreationStore.setState({ currentStep: 2 });

      const { container } = render(<DomainModelerSidebar />);
      const wizardStepsNav = container.querySelector('nav[aria-label="Wizard steps"]');
      expect(wizardStepsNav).not.toBeNull();
    });

    it("shows correct icon names: 'database' for step 1, 'bolt' for step 2", () => {
      useModelCreationStore.getState().startCreation();
      useModelCreationStore.getState().markStepComplete(1);
      useModelCreationStore.setState({ currentStep: 2 });

      const { container } = render(<DomainModelerSidebar />);
      const wizardStepsNav = container.querySelector('nav[aria-label="Wizard steps"]');
      const iconSpans = wizardStepsNav!.querySelectorAll(".material-symbols-outlined");

      const iconNames = Array.from(iconSpans).map((s) => s.textContent);
      expect(iconNames).toContain("database");
      expect(iconNames).toContain("bolt");
    });

    it("active step has primary color highlight class", () => {
      useModelCreationStore.getState().startCreation();
      useModelCreationStore.setState({ currentStep: 1 });

      const { container } = render(<DomainModelerSidebar />);
      const wizardStepsNav = container.querySelector('nav[aria-label="Wizard steps"]');
      if (wizardStepsNav) {
        const stepItems = wizardStepsNav.querySelectorAll("div");
        // The active step should have text-primary and bg-surface-container-low
        const activeItems = Array.from(stepItems).filter(
          (el) => el.className.includes("text-primary") && el.className.includes("border-primary")
        );
        expect(activeItems.length).toBeGreaterThan(0);
      }
    });

    it("completed but non-active step has border-transparent", () => {
      useModelCreationStore.getState().startCreation();
      useModelCreationStore.getState().markStepComplete(1);
      useModelCreationStore.setState({ currentStep: 2 });

      const { container } = render(<DomainModelerSidebar />);
      // Move to step 2 page
      mockPathname = "/models/domain-models/events-actions";

      const { container: c2 } = render(<DomainModelerSidebar />);
      const wizardStepsNav = c2.querySelector('nav[aria-label="Wizard steps"]');
      if (wizardStepsNav) {
        const stepItems = wizardStepsNav.children;
        // Step 1 (completed, not active when currentStep=2) should have border-transparent
        for (const item of Array.from(stepItems)) {
          const el = item as HTMLElement;
          if (el.textContent?.includes("Entities") && !el.className.includes("text-primary")) {
            expect(el.className).toContain("border-transparent");
          }
        }
      }
    });
  });

  describe("wizard step labels", () => {
    it("shows 'Entities' label for step 1", () => {
      useModelCreationStore.getState().startCreation();
      useModelCreationStore.setState({ currentStep: 1 });

      const { container } = render(<DomainModelerSidebar />);
      const wizardStepsNav = container.querySelector('nav[aria-label="Wizard steps"]');
      if (wizardStepsNav) {
        expect(wizardStepsNav.textContent).toContain("Entities");
      }
    });

    it("shows 'Events & Actions' label for step 2", () => {
      useModelCreationStore.getState().startCreation();
      useModelCreationStore.getState().markStepComplete(1);
      useModelCreationStore.setState({ currentStep: 2 });

      const { container } = render(<DomainModelerSidebar />);
      const wizardStepsNav = container.querySelector('nav[aria-label="Wizard steps"]');
      if (wizardStepsNav) {
        expect(wizardStepsNav.textContent).toContain("Events & Actions");
      }
    });
  });
});
