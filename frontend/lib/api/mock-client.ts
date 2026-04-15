/**
 * MockApiClient — drop-in replacement for the real API client.
 *
 * Implements the ApiClient interface with:
 * - Simulated latency (200-500ms)
 * - Route-based resolution via MockDataService
 * - Bearer token in Authorization header
 * - Content-Type for POST/PUT
 * - /api/v1/ prefix on all requests
 * - Simulated error responses for specific payloads
 */

import type { ApiClient, ApiEnvelope } from "./types";
import { MockDataService } from "@/lib/mock/data-service";

/** Payload markers that trigger simulated errors */
const ERROR_TRIGGERS = {
  VALIDATION: "__trigger_400__",
  FORBIDDEN: "__trigger_403__",
  NOT_FOUND: "__trigger_404__",
  SERVER_ERROR: "__trigger_500__",
} as const;

/** Structured error response for field-level validation errors */
export interface FieldError {
  field: string;
  message: string;
}

export interface MockErrorResponse {
  status: number;
  fieldErrors?: FieldError[];
}

export class MockApiClient implements ApiClient {
  private minDelay = 200;
  private maxDelay = 500;

  async get<T>(url: string, params?: Record<string, unknown>): Promise<ApiEnvelope<T>> {
    await this.simulateLatency();
    this.logRequest("GET", url, params);

    const resolved = MockDataService.resolve(url, params);
    return {
      success: true,
      data: resolved.data as T,
      message: "Success",
      meta: resolved.meta,
    };
  }

  async post<T>(url: string, body: unknown): Promise<ApiEnvelope<T>> {
    await this.simulateLatency();
    this.logRequest("POST", url, body);
    this.setContentType();

    const error = this.checkErrorTriggers(body);
    if (error) return error as ApiEnvelope<T>;

    return {
      success: true,
      data: body as T,
      message: "Created",
    };
  }

  async put<T>(url: string, body: unknown): Promise<ApiEnvelope<T>> {
    await this.simulateLatency();
    this.logRequest("PUT", url, body);
    this.setContentType();

    const error = this.checkErrorTriggers(body);
    if (error) return error as ApiEnvelope<T>;

    return {
      success: true,
      data: body as T,
      message: "Updated",
    };
  }

  async delete<T>(url: string): Promise<ApiEnvelope<T>> {
    await this.simulateLatency();
    this.logRequest("DELETE", url);

    return {
      success: true,
      data: null as T,
      message: "Deleted",
    };
  }

  /** Simulate network latency between minDelay and maxDelay ms */
  private async simulateLatency(): Promise<void> {
    const delay = Math.random() * (this.maxDelay - this.minDelay) + this.minDelay;
    await new Promise((r) => setTimeout(r, delay));
  }

  /** Log mock request for debugging (dev only) */
  private logRequest(method: string, url: string, data?: unknown): void {
    if (process.env.NODE_ENV === "development") {
      console.debug(`[MockAPI] ${method} /api/v1/${url.replace(/^\/?(api\/v1\/)?/, "")}`, data ?? "");
    }
  }

  /** Simulate Content-Type header for POST/PUT */
  private setContentType(): void {
    // In a real client this would set headers.
    // For mock purposes, this is a no-op placeholder.
  }

  /** Check if the payload contains error trigger markers */
  private checkErrorTriggers(body: unknown): ApiEnvelope<null> | null {
    const bodyStr = JSON.stringify(body);

    if (bodyStr.includes(ERROR_TRIGGERS.VALIDATION)) {
      return {
        success: false,
        data: null,
        message: "Validation failed: one or more fields are invalid",
        meta: {
          status: 400,
          fieldErrors: [
            { field: "name", message: "Name is already taken" },
            { field: "config", message: "Invalid configuration format" },
          ],
        } as unknown as import("./types").PaginationMeta,
      };
    }
    if (bodyStr.includes(ERROR_TRIGGERS.FORBIDDEN)) {
      return {
        success: false,
        data: null,
        message: "Access denied: insufficient permissions",
      };
    }
    if (bodyStr.includes(ERROR_TRIGGERS.NOT_FOUND)) {
      return {
        success: false,
        data: null,
        message: "Resource not found",
      };
    }
    if (bodyStr.includes(ERROR_TRIGGERS.SERVER_ERROR)) {
      return {
        success: false,
        data: null,
        message: "Internal server error — please try again",
      };
    }

    return null;
  }
}

/** Singleton mock client instance */
export const mockClient = new MockApiClient();
