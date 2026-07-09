/**
 * Unit Tests for CreationStepper — Domain Modeler Layout Redesign
 *
 * Tests: 2 step indicators, correct labels, compact classes,
 * Deploy button on step 2, Next on step 1.
 */

import { describe, it, expect, beforeEach, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { useModelCreationStore } from "@/stores/model-creation-store";

// ── Mocks ───────────────────────────────────────────────────────────────────

const mockPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
  useSearchParams: () => new URLSearchParams("mode=new"),
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

// Import after mocks are set up
import { CreationStepper } from "@/components/domain-modeler/creation-stepper";

beforeEach(() => {
  useModelCreationStore.getState().reset();
  useModelCreationStore.getState().startCreation();
  mockPush.mockClear();
});

describe("CreationStepper", () => {
  it("renders exactly 2 step indicators", () => {
    const { container } = render(<CreationStepper currentStep={1} />);
    // Step badges are w-5 h-5 spans containing step numbers or checkmarks
    const stepBadges = container.querySelectorAll(".w-5.h-5");
    expect(stepBadges).toHaveLength(2);
  });

  it("displays correct step labels: 'Entities' and 'Events & Actions'", () => {
    render(<CreationStepper currentStep={1} />);
    expect(screen.getByText("Entities")).toBeDefined();
    expect(screen.getByText("Events & Actions")).toBeDefined();
  });

  it("applies compact padding classes (px-3 py-1.5) to the container", () => {
    const { container } = render(<CreationStepper currentStep={1} />);
    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper.className).toContain("px-3");
    expect(wrapper.className).toContain("py-1.5");
  });

  it("shows 'Next' button with arrow on step 1", () => {
    render(<CreationStepper currentStep={1} />);
    const nextButton = screen.getByText("Next");
    expect(nextButton).toBeDefined();
    // Should not show Deploy on step 1
    expect(screen.queryByText("Deploy Model")).toBeNull();
  });

  it("shows 'Deploy Model' button on step 2 (new mode)", () => {
    render(<CreationStepper currentStep={2} />);
    expect(screen.getByText("Deploy Model")).toBeDefined();
    // Should not show Next on step 2
    expect(screen.queryByText("Next")).toBeNull();
  });

  it("shows 'Save Model' button on step 2 in edit mode", () => {
    useModelCreationStore.setState({ mode: "edit", modelId: "dm-123" });
    render(<CreationStepper currentStep={2} />);
    expect(screen.getByText("Save Model")).toBeDefined();
  });

  it("displays auto-saved timestamp when draftSavedAt is set", () => {
    const timestamp = "2024-01-15T10:30:00.000Z";
    useModelCreationStore.setState({ draftSavedAt: timestamp });
    render(<CreationStepper currentStep={1} />);
    // The component shows "Saved" followed by the time
    expect(screen.getByText(/Saved/)).toBeDefined();
  });

  it("does not display timestamp when draftSavedAt is null", () => {
    useModelCreationStore.setState({ draftSavedAt: null });
    render(<CreationStepper currentStep={1} />);
    expect(screen.queryByText(/Saved/)).toBeNull();
  });

  it("shows back button on step 2 but not on step 1", () => {
    const { container: c1 } = render(<CreationStepper currentStep={1} />);
    const backButtons1 = c1.querySelectorAll('button[title="Previous step"]');
    expect(backButtons1).toHaveLength(0);

    const { container: c2 } = render(<CreationStepper currentStep={2} />);
    const backButtons2 = c2.querySelectorAll('button[title="Previous step"]');
    expect(backButtons2).toHaveLength(1);
  });

  it("highlights the active step indicator with primary colors", () => {
    const { container } = render(<CreationStepper currentStep={1} />);
    const stepBadges = container.querySelectorAll(".w-5.h-5");
    // First badge (step 1) should have bg-primary when currentStep=1
    expect(stepBadges[0].className).toContain("bg-primary");
    // Second badge (step 2) should not have bg-primary
    expect(stepBadges[1].className).not.toContain("bg-primary");
  });

  it("marks step 1 as done (checkmark) when on step 2", () => {
    const { container } = render(<CreationStepper currentStep={2} />);
    const stepBadges = container.querySelectorAll(".w-5.h-5");
    // Step 1 badge should show checkmark when currentStep > 1
    expect(stepBadges[0].textContent).toBe("✓");
    // Step 2 badge should show number 2
    expect(stepBadges[1].textContent).toBe("2");
  });
});
