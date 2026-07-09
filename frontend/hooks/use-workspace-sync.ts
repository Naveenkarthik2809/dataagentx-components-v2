/**
 * useWorkspaceSync — Production-grade workspace list freshness.
 *
 * Strategy: stale-while-revalidate on window focus + periodic background poll.
 *
 * - Refetches workspaces when the browser tab regains focus (if stale > 30s).
 * - Polls every 5 minutes as a fallback for always-open tabs.
 * - Deduplicates concurrent fetches via a simple timestamp guard.
 *
 * This ensures that when User A adds User B to their workspace,
 * User B sees the new workspace appear in their dropdown within
 * seconds of tabbing back — no manual refresh needed.
 *
 * Mount once in the authenticated app shell.
 */

import { useEffect, useRef } from "react";
import { useWorkspaceSetupStore } from "@/stores/workspace-store";

/** Minimum time (ms) between refetches to avoid spamming the API. */
const STALE_THRESHOLD_MS = 30_000; // 30 seconds

/** Background poll interval (ms) for always-open tabs. */
const POLL_INTERVAL_MS = 5 * 60_000; // 5 minutes

export function useWorkspaceSync() {
  const lastFetchRef = useRef<number>(0);

  useEffect(() => {
    const fetchIfStale = () => {
      const now = Date.now();
      if (now - lastFetchRef.current < STALE_THRESHOLD_MS) return;
      lastFetchRef.current = now;
      useWorkspaceSetupStore.getState().fetchWorkspaces();
    };

    // Refetch on window/tab focus (visibility change is more reliable than focus event)
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        fetchIfStale();
      }
    };

    // Also handle the focus event for iframe/popup scenarios
    const handleFocus = () => {
      fetchIfStale();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleFocus);

    // Background poll for tabs that stay open indefinitely
    const pollTimer = setInterval(fetchIfStale, POLL_INTERVAL_MS);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleFocus);
      clearInterval(pollTimer);
    };
  }, []);
}
