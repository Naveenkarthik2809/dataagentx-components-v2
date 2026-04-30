/**
 * Unit Tests for Events & Actions Page — Domain Modeler Layout Redesign
 *
 * Tests: sub-step tabs render, switching tabs updates panel content,
 * empty initial state, event/action CRUD flow.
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

import EventsActionsPage from "@/app/(authenticated)/models/domain-models/events-actions/page";

beforeEach(() => {
  useModelCreationStore.getState().reset();
  useModelCreationStore.getState().startCreation();
  mockPush.mockClear();
});

describe("Events & Actions Page", () => {
  describe("sub-step tabs", () => {
    it("renders 'Events' and 'Actions' tab buttons", () => {
      render(<EventsActionsPage />);
      // There are multiple "Events" texts (tab + panel header), find the tab buttons
      const buttons = screen.getAllByRole("button");
      const tabLabels = buttons.map((b) => b.textContent?.trim());
      expect(tabLabels).toContain("Events");
      expect(tabLabels).toContain("Actions");
    });

    it("defaults to Events sub-step active", () => {
      render(<EventsActionsPage />);
      // The Events tab should have the active class (bg-primary)
      const buttons = screen.getAllByRole("button");
      const eventsTab = buttons.find(
        (b) => b.textContent?.trim() === "Events" && b.className.includes("bg-primary")
      );
      expect(eventsTab).toBeDefined();
    });

    it("switching to Actions tab updates the panel content", () => {
      render(<EventsActionsPage />);
      // Initially shows events panel with "No events yet."
      expect(screen.getByText("No events yet.")).toBeDefined();

      // Click the Actions tab
      const buttons = screen.getAllByRole("button");
      const actionsTab = buttons.find(
        (b) => b.textContent?.trim() === "Actions" && !b.className.includes("bg-primary")
      );
      fireEvent.click(actionsTab!);

      // Now should show actions panel with "No actions yet."
      expect(screen.getByText("No actions yet.")).toBeDefined();
    });

    it("switching tabs persists activeSubStep in the store", () => {
      render(<EventsActionsPage />);
      expect(useModelCreationStore.getState().activeSubStep).toBe("events");

      const buttons = screen.getAllByRole("button");
      const actionsTab = buttons.find(
        (b) => b.textContent?.trim() === "Actions" && !b.className.includes("bg-primary")
      );
      fireEvent.click(actionsTab!);

      expect(useModelCreationStore.getState().activeSubStep).toBe("actions");
    });
  });

  describe("empty initial state", () => {
    it("starts with no events", () => {
      render(<EventsActionsPage />);
      expect(screen.getByText("No events yet.")).toBeDefined();
      expect(useModelCreationStore.getState().events).toHaveLength(0);
    });

    it("starts with no actions", () => {
      useModelCreationStore.getState().setActiveSubStep("actions");
      render(<EventsActionsPage />);
      expect(screen.getByText("No actions yet.")).toBeDefined();
      expect(useModelCreationStore.getState().actions).toHaveLength(0);
    });
  });

  describe("event CRUD flow", () => {
    it("Add Event button creates a new event in the store", () => {
      render(<EventsActionsPage />);
      const addEventBtn = screen.getByText(/Add Event/);
      fireEvent.click(addEventBtn);

      expect(useModelCreationStore.getState().events).toHaveLength(1);
      expect(useModelCreationStore.getState().events[0].name).toBe("NewEvent");
    });

    it("adding an event renders it in the left panel", () => {
      render(<EventsActionsPage />);
      const addEventBtn = screen.getByText(/Add Event/);
      fireEvent.click(addEventBtn);

      expect(screen.getByText("NewEvent")).toBeDefined();
    });

    it("selecting an event shows the event editor", () => {
      render(<EventsActionsPage />);
      const addEventBtn = screen.getByText(/Add Event/);
      fireEvent.click(addEventBtn);

      // The event should be auto-selected, showing the editor
      expect(screen.getByText("Edit Event")).toBeDefined();
    });

    it("removing an event removes it from the store", () => {
      render(<EventsActionsPage />);
      // Add an event
      const addEventBtn = screen.getByText(/Add Event/);
      fireEvent.click(addEventBtn);
      expect(useModelCreationStore.getState().events).toHaveLength(1);

      // Find and click the close/remove button for the event
      const closeButtons = screen.getAllByText("close");
      // The close button for the event item (not the exit button)
      fireEvent.click(closeButtons[0]);

      expect(useModelCreationStore.getState().events).toHaveLength(0);
    });
  });

  describe("action CRUD flow", () => {
    beforeEach(() => {
      // Switch to actions tab
      useModelCreationStore.getState().setActiveSubStep("actions");
    });

    it("Add Action button opens the action type picker", () => {
      render(<EventsActionsPage />);
      const addActionBtn = screen.getByText(/Add Action/);
      fireEvent.click(addActionBtn);

      // Action library items should appear
      expect(screen.getByText("Apply Rule")).toBeDefined();
      expect(screen.getByText("Update Query")).toBeDefined();
      expect(screen.getByText("Execute Python")).toBeDefined();
    });

    it("selecting an action type creates a new action in the store", () => {
      render(<EventsActionsPage />);
      const addActionBtn = screen.getByText(/Add Action/);
      fireEvent.click(addActionBtn);

      // Click "Apply Rule" from the picker
      const applyRuleBtn = screen.getByText("Apply Rule");
      fireEvent.click(applyRuleBtn);

      expect(useModelCreationStore.getState().actions).toHaveLength(1);
      expect(useModelCreationStore.getState().actions[0].type).toBe("apply_rule");
    });

    it("removing an action removes it from the store", () => {
      // Add an action directly via store
      useModelCreationStore.getState().addAction("apply_rule", "rule", "Apply Rule");
      expect(useModelCreationStore.getState().actions).toHaveLength(1);

      render(<EventsActionsPage />);

      // Find the close button for the action
      const closeButtons = screen.getAllByText("close");
      fireEvent.click(closeButtons[0]);

      expect(useModelCreationStore.getState().actions).toHaveLength(0);
    });
  });
});
