import { getPublicEnv } from "../../config/environment.ts";
import { ApiError, type ApiResponse } from "./types.ts";

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  headers?: Record<string, string>;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export type AccessTokenProvider = () => Promise<string | null>;

/**
 * Centralized REST API client.
 * - Attaches bearer access tokens only via an injected provider.
 * - Enforces request timeouts and normalizes errors cleanly.
 * - Never embeds service-role keys, database passwords, or privileged credentials.
 */
export class DripzyApiClient {
  private readonly baseUrl: string;
  private readonly getToken?: AccessTokenProvider;

  constructor(baseUrl?: string, getToken?: AccessTokenProvider) {
    this.baseUrl = (baseUrl ?? getPublicEnv().restApiBaseUrl).replace(
      /\/$/,
      "",
    );
    this.getToken = getToken;
  }

  get configured(): boolean {
    return Boolean(this.baseUrl);
  }

  async request<T>(
    path: string,
    options: RequestOptions = {},
  ): Promise<ApiResponse<T>> {
    if (!this.baseUrl) {
      throw new ApiError(
        "Backend API is not configured for this environment.",
        503,
        "BACKEND_NOT_CONFIGURED",
      );
    }

    const url = path.startsWith("http")
      ? path
      : `${this.baseUrl}${path.startsWith("/") ? path : `/${path}`}`;

    const headers: Record<string, string> = {
      Accept: "application/json",
      ...options.headers,
    };

    if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
    }

    if (this.getToken) {
      const token = await this.getToken();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      options.timeoutMs ?? 15000,
    );

    if (options.signal) {
      options.signal.addEventListener("abort", () => controller.abort(), {
        once: true,
      });
    }

    try {
      const response = await fetch(url, {
        method: options.method ?? "GET",
        headers,
        body:
          options.body !== undefined ? JSON.stringify(options.body) : undefined,
        cache: "no-store",
        signal: controller.signal,
      });

      const contentType = response.headers.get("content-type") ?? "";
      const payload = contentType.includes("application/json")
        ? await response.json()
        : null;

      if (!response.ok || (payload && typeof payload === "object" && "error" in payload && payload.error)) {
        const message =
          (payload &&
            typeof payload === "object" &&
            "error" in payload &&
            typeof payload.error === "string" &&
            payload.error) ||
          `Request failed with HTTP ${response.status}.`;
        throw new ApiError(
          message,
          response.status,
          response.status === 401
            ? "UNAUTHORIZED"
            : response.status === 403
              ? "FORBIDDEN"
              : "REQUEST_FAILED",
        );
      }

      return {
        data: payload as T,
        status: response.status,
        requestId: response.headers.get("x-request-id") ?? undefined,
      };
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (error instanceof DOMException && error.name === "AbortError") {
        throw new ApiError(
          "The server took too long to respond. Please retry.",
          504,
          "TIMEOUT",
        );
      }
      throw new ApiError(
        "Unable to reach the server. Check your connection and try again.",
        0,
        "NETWORK_ERROR",
      );
    } finally {
      clearTimeout(timer);
    }
  }

  get<T>(path: string, options?: Omit<RequestOptions, "method" | "body">) {
    return this.request<T>(path, { ...options, method: "GET" });
  }

  post<T>(
    path: string,
    body?: unknown,
    options?: Omit<RequestOptions, "method" | "body">,
  ) {
    return this.request<T>(path, { ...options, method: "POST", body });
  }

  patch<T>(
    path: string,
    body?: unknown,
    options?: Omit<RequestOptions, "method" | "body">,
  ) {
    return this.request<T>(path, { ...options, method: "PATCH", body });
  }

  delete<T>(path: string, options?: Omit<RequestOptions, "method" | "body">) {
    return this.request<T>(path, { ...options, method: "DELETE" });
  }
}

export const apiClient = new DripzyApiClient();
