import { NextRequest, NextResponse } from "next/server";
import {
  getResourceFromPath,
  checkPermission,
} from "@/lib/rbac/check-permission";

const PUBLIC_PATHS = ["/login", "/callback", "/error", "/_next", "/favicon.ico", "/api"];

/**
 * Decode a JWT payload by base64-decoding the second segment.
 */
function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const payload = parts[1];
    const decoded = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(decoded);
  } catch {
    return null;
  }
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Allow public routes and static assets
  if (PUBLIC_PATHS.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  // Skip non-page requests (HMR, RSC internal, static files)
  if (
    pathname.includes(".") ||
    pathname.startsWith("/__nextjs") ||
    pathname.startsWith("/_next")
  ) {
    return NextResponse.next();
  }

  // Skip RSC prefetch/segment requests
  const isRSC = request.headers.get("rsc") === "1" ||
    request.headers.get("next-router-prefetch") === "1" ||
    request.headers.get("next-router-state-tree") !== null;
  if (isRSC) {
    return NextResponse.next();
  }

  // Check for access token cookie
  const token = request.cookies.get("access_token")?.value;
  if (!token) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("returnUrl", pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Decode JWT — extract roles and permissions from Keycloak claims
  const payload = decodeJwtPayload(token);
  if (!payload) {
    // Malformed token — clear it and redirect to login
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("returnUrl", pathname);
    const response = NextResponse.redirect(loginUrl);
    response.cookies.delete("access_token");
    return response;
  }

  // Check token expiry — expired tokens should not be trusted server-side.
  // The client-side auth provider will attempt a silent refresh, but the
  // middleware must not let expired tokens through to authenticated routes.
  const exp = payload.exp as number | undefined;
  if (exp && exp * 1000 <= Date.now()) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("returnUrl", pathname);
    const response = NextResponse.redirect(loginUrl);
    response.cookies.delete("access_token");
    response.cookies.delete("refresh_token");
    response.cookies.delete("id_token");
    return response;
  }

  const roles: string[] =
    (payload?.realm_access as { roles?: string[] })?.roles ?? [];
  const clientId = process.env.NEXT_PUBLIC_KEYCLOAK_CLIENT_ID!;
  const permissions: string[] =
    (
      (payload?.resource_access as Record<string, { roles?: string[] }>)?.[
        clientId
      ]
    )?.roles ?? [];

  // Granular RBAC: resolve resource from path, check "view" permission
  // Skip RBAC if user has no permissions at all (avoids redirect loop for
  // users whose Keycloak client roles aren't configured yet)
  if (permissions.length > 0) {
    const resource = getResourceFromPath(pathname);
    if (resource) {
      const hasViewPermission = checkPermission(permissions, resource, "view");
      if (!hasViewPermission) {
        // Only redirect if we're not already on the dashboard (prevent loop)
        if (pathname !== "/overview/dashboard") {
          return NextResponse.redirect(
            new URL("/overview/dashboard", request.url)
          );
        }
      }
    }
  }

  // Inject user context into request headers for server components
  const response = NextResponse.next();
  response.headers.set("x-user-id", (payload?.sub as string) ?? "");
  response.headers.set("x-user-roles", roles.join(","));
  response.headers.set("x-user-permissions", permissions.join(","));
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
