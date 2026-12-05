import { NextResponse } from "next/server";
import { listAuditEntries, MAX_AUDIT_PAGE_SIZE } from "@/lib/audit/repository";
import { cryptoIdSource } from "@/lib/foundations/clock";
import { getPrisma } from "@/lib/foundations/db";
import { mapErrorToEnvelope } from "@/lib/foundations/errors";
import { requireOperator } from "@/lib/identity/authorize";
import { authenticateRequest } from "@/lib/identity/service";

export async function GET(request: Request): Promise<NextResponse> {
  const requestId = request.headers.get("x-request-id") ?? cryptoIdSource.nextId("req");
  const db = getPrisma();
  try {
    const actor = await authenticateRequest(request, { db, requestId });
    const operator = await requireOperator(actor, {
      db,
      action: "audit.list",
      resource: "audit:entries",
      requestId,
    });

    const url = new URL(request.url);
    const rawLimit = Number(url.searchParams.get("limit") ?? "25");
    const limit = Number.isFinite(rawLimit)
      ? Math.min(Math.max(1, Math.floor(rawLimit)), MAX_AUDIT_PAGE_SIZE)
      : 25;
    const cursor = url.searchParams.get("cursor") ?? undefined;

    const result = await listAuditEntries(db, operator.businessId, { limit, cursor });
    const response = NextResponse.json(result, { status: 200 });
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("x-request-id", requestId);
    return response;
  } catch (error) {
    const mapped = mapErrorToEnvelope(error, requestId);
    const response = NextResponse.json(mapped.body, { status: mapped.statusCode });
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("x-request-id", requestId);
    return response;
  }
}
