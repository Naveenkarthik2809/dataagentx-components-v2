import { NextRequest, NextResponse } from "next/server";
import {
  getResourceFromPath,
  checkPermission,
} from "@/lib/rbac/check-permission";

const PUBLIC_PATHS = ["/login", "/callback", "/_next", "/favicon.ico"];

/**
 * Decode a JWT payload by base64-decoding the second segment.
 * This avoids async jose functions which are not available in the Edge runtime.
 * Sufficient for the POC — we read claims, not verify signatures.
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

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Allow public routes
  if (PUBLIC_PATHS.some((p) => pathname.startsWith(p))) {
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
  const roles: string[] =
    (payload?.realm_access as { roles?: string[] })?.roles ?? [];
  const clientId = process.env.NEXT_PUBLIC_KEYCLOAK_CLIENT_ID!;
  const permissions: string[] =
    (
      (payload?.resource_access as Record<string, { roles?: string[] }>)?.[
        clientId
      ]
    )?.roles ?? [];

  // Granular RBAC: resolve resource from path, check "view" permission from JWT
  const resource = getResourceFromPath(pathname);
  if (resource) {
    const hasViewPermission = checkPermission(permissions, resource, "view");
    if (!hasViewPermission) {
      return NextResponse.redirect(
        new URL("/overview/dashboard", request.url)
      );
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
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
