import { NextResponse, type NextRequest } from "next/server";
import { applySecurityHeaders } from "@/lib/foundations/headers";

function generateRequestId(): string {
  return `req_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
}

export function proxy(request: NextRequest): NextResponse {
  const existingId = request.headers.get("x-request-id")?.trim();
  const requestId =
    existingId && /^[A-Za-z0-9_-]{6,64}$/.test(existingId) ? existingId : generateRequestId();

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-request-id", requestId);

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });
  applySecurityHeaders(response.headers);
  response.headers.set("x-request-id", requestId);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
