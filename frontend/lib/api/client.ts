/**
 * RealApiClient — production API client implementing the ApiClient interface.
 *
 * Features:
 * - Fetch-based HTTP client (no external dependencies)
 * - Configurable base URL via NEXT_PUBLIC_API_BASE_URL
 * - Configurable timeout via NEXT_PUBLIC_API_TIMEOUT_MS
 * - Automatic Authorization + X-Workspace-Id headers
 * - Content-Type: application/json for POST/PUT
 * - 401 handling (token refresh or redirect to login)
 * - Network error handling with descriptive messages
 * - Consistent ApiEnvelope<T> response mapping
 *
 * Usage:
 *   import { apiClient } from "@/lib/api/client";
 *   const res = await apiClient.get<Project[]>("/projects");
 */

import type { ApiClient, ApiEnvelope, PaginationMeta } from "./types";
import { useWorkspaceSetupStore } from "@/stores/workspace-store";

class RealApiClient implements ApiClient {
  private baseUrl: string;
  private timeout: number;

  constructor() {
    this.baseUrl =
      process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";
    this.timeout =
      Number(process.env.NEXT_PUBLIC_API_TIMEOUT_MS) || 60000;
  }

  // ── Public API (matches ApiClient interface) ────────────────────────────

  async get<T>(
    url: string,
    params?: Record<string, unknown>
  ): Promise<ApiEnvelope<T>> {
    const queryString = params ? this.buildQueryString(params) : "";
    const fullUrl = `${this.baseUrl}/api/v1${url}${queryString}`;
    return this.request<T>("GET", fullUrl);
  }

  async post<T>(url: string, body: unknown): Promise<ApiEnvelope<T>> {
    const fullUrl = `${this.baseUrl}/api/v1${url}`;
    return this.request<T>("POST", fullUrl, body);
  }

  async put<T>(url: string, body: unknown): Promise<ApiEnvelope<T>> {
    const fullUrl = `${this.baseUrl}/api/v1${url}`;
    return this.request<T>("PUT", fullUrl, body);
  }

  async delete<T>(url: string): Promise<ApiEnvelope<T>> {
    const fullUrl = `${this.baseUrl}/api/v1${url}`;
    return this.request<T>("DELETE", fullUrl);
  }

  // ── Private Helpers ─────────────────────────────────────────────────────

  private async request<T>(
    method: string,
    url: string,
    body?: unknown
  ): Promise<ApiEnvelope<T>> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.getToken()}`,
    };

    const workspaceId = this.getWorkspaceId();
    if (workspaceId) {
      headers["X-Workspace-Id"] = workspaceId;
    }

    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const response = await fetch(url, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      // Handle 401 — trigger token refresh or redirect
      if (response.status === 401) {
        await this.handleUnauthorized();
        return {
          success: false,
          data: null as T,
          message: "Session expired. Please log in again.",
        };
      }

      // Parse the envelope response from the backend
      const envelope = await response.json();

      // Handle two response formats:
      // 1. Wrapped: { success, data, message, meta } (from success_response())
      // 2. Direct: { id, name, ... } (from response_model= endpoints)
      const isWrapped = "success" in envelope && "data" in envelope;

      return {
        success: isWrapped ? (envelope.success ?? response.ok) : response.ok,
        data: (isWrapped ? envelope.data : envelope) as T,
        message: envelope.message ?? envelope.detail ?? (response.ok ? "Success" : "Error"),
        meta: isWrapped ? (envelope.meta as PaginationMeta | undefined) : undefined,
      };
    } catch (err) {
      clearTimeout(timeoutId);

      // AbortController timeout
      if (err instanceof DOMException && err.name === "AbortError") {
        return {
          success: false,
          data: null as T,
          message: "Request timed out. Please try again.",
        };
      }

      // Network or other errors
      return {
        success: false,
        data: null as T,
        message:
          err instanceof Error
            ? `Network error: ${err.message}`
            : "An unexpected error occurred",
      };
    }
  }

  private buildQueryString(params: Record<string, unknown>): string {
    const entries = Object.entries(params).filter(
      ([, v]) => v !== undefined && v !== null && v !== ""
    );
    if (entries.length === 0) return "";
    const searchParams = new URLSearchParams();
    for (const [key, value] of entries) {
      searchParams.append(key, String(value));
    }
    return `?${searchParams.toString()}`;
  }

  private getToken(): string {
    // Read token from cookie (set by auth-provider and callback page)
    if (typeof window !== "undefined") {
      const match = document.cookie
        .split("; ")
        .find((c) => c.startsWith("access_token="));
      return match ? decodeURIComponent(match.split("=")[1]) : "";
    }
    return "";
  }

  private getWorkspaceId(): string {
    // Read workspace ID from the Zustand workspace store (works outside React)
    if (typeof window !== "undefined") {
      const state = useWorkspaceSetupStore.getState();
      const activeId = state.activeWorkspaceId;
      if (activeId) return activeId;
      // Fall back to first workspace if none explicitly selected
      if (state.workspaces.length > 0) return state.workspaces[0].id;
      // Last resort: try JWT workspace_id claim
      const token = this.getToken();
      if (token) {
        try {
          const payload = JSON.parse(atob(token.split(".")[1]));
          if (payload.workspace_id) return payload.workspace_id;
        } catch {
          // Ignore decode errors
        }
      }
    }
    return "";
  }

  private async handleUnauthorized(): Promise<void> {
    // Dispatch event so the auth provider can attempt a token refresh or redirect
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("auth:unauthorized"));
    }
  }
}

/** Singleton API client instance for use by all stores */
export const apiClient: ApiClient = new RealApiClient();
