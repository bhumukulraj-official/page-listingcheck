import { NextResponse } from "next/server";
import { getPrisma } from "@/lib/foundations/db";
import { applySecurityHeaders } from "@/lib/foundations/headers";
import { errorResponse, getOrCreateRequestId } from "@/lib/foundations/http";
import { authenticateRequest } from "@/lib/identity/service";
import { exportOperatorAccountData } from "@/lib/retention/service";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const requestId = getOrCreateRequestId(request);
  const db = getPrisma();
  try {
    const actor = await authenticateRequest(request, { db, requestId });
    const payload = await exportOperatorAccountData(actor, { db, requestId });
    const body = Buffer.from(`${JSON.stringify(payload, null, 2)}\n`, "utf8");

    const response = new NextResponse(new Uint8Array(body), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="listingcheck-account-export.json"',
        "Content-Length": String(body.byteLength),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
        "x-request-id": requestId,
      },
    });
    applySecurityHeaders(response.headers);
    return response;
  } catch (error) {
    return errorResponse(error, { requestId, event: "privacy.access_export.error" });
  }
}
