import { NextResponse } from "next/server";
import { applySecurityHeaders } from "@/lib/foundations/headers";
import { getOrCreateRequestId } from "@/lib/foundations/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const requestId = getOrCreateRequestId(request);
  const response = NextResponse.json({ status: "ok" }, { status: 200 });
  applySecurityHeaders(response.headers);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("x-request-id", requestId);
  return response;
}
