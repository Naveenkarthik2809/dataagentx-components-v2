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

class RealApiClient implements ApiClient {
  private baseUrl: string;
  private timeout: number;

  constructor() {
    this.baseUrl =
      process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";
    this.timeout =
      Number(process.env.NEXT_PUBLIC_API_TIMEOUT_MS) || 30000;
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
      "X-Workspace-Id": this.getWorkspaceId(),
    };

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

      return {
        success: envelope.success ?? response.ok,
        data: envelope.data as T,
        message: envelope.message ?? (response.ok ? "Success" : "Error"),
        meta: envelope.meta as PaginationMeta | undefined,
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
    // Read token from localStorage or cookie
    // This will be populated by the auth provider
    if (typeof window !== "undefined") {
      return localStorage.getItem("access_token") || "";
    }
    return "";
  }

  private getWorkspaceId(): string {
    // Read workspace ID from localStorage or context
    // This will be populated by the workspace provider
    if (typeof window !== "undefined") {
      return localStorage.getItem("workspace_id") || "";
    }
    return "";
  }

  private async handleUnauthorized(): Promise<void> {
    // Attempt token refresh or redirect to login
    // For now, clear the token and let the auth provider handle redirect
    if (typeof window !== "undefined") {
      localStorage.removeItem("access_token");
      // The auth provider will detect the missing token and redirect
      window.dispatchEvent(new CustomEvent("auth:unauthorized"));
    }
  }
}

/** Singleton API client instance for use by all stores */
export const apiClient: ApiClient = new RealApiClient();
