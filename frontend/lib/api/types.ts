/**
 * API response envelope and client interface.
 *
 * All API responses (mock and real) are wrapped in ApiEnvelope<T>.
 * The ApiClient interface is shared between MockApiClient and the
 * future real client — swapping requires only changing the import.
 */

export interface PaginationMeta {
  totalCount: number;
  totalPages: number;
  currentPage: number;
  pageSize: number;
}

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  message: string;
  meta?: PaginationMeta;
}

export interface ApiClient {
  get<T>(url: string, params?: Record<string, unknown>): Promise<ApiEnvelope<T>>;
  post<T>(url: string, body: unknown): Promise<ApiEnvelope<T>>;
  put<T>(url: string, body: unknown): Promise<ApiEnvelope<T>>;
  delete<T>(url: string): Promise<ApiEnvelope<T>>;
}
