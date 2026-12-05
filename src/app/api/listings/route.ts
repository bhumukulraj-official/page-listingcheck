import type { NextResponse } from "next/server";
import { getPrisma } from "@/lib/foundations/db";
import { errorResponse, getOrCreateRequestId, jsonResponse } from "@/lib/foundations/http";
import { readBoundedJson } from "@/lib/foundations/validation";
import { recordDenialAudit, requireOperator } from "@/lib/identity/authorize";
import { assertCsrfValid } from "@/lib/identity/csrf";
import { authenticateRequest } from "@/lib/identity/service";
import { createListing, listListings } from "@/lib/listing/service";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const requestId = getOrCreateRequestId(request);
  const db = getPrisma();
  try {
    const actor = await authenticateRequest(request, { db, requestId });
    const url = new URL(request.url);
    const status = url.searchParams.get("status") ?? undefined;
    const rawLimit = url.searchParams.get("limit");
    const limit = rawLimit !== null ? Number.parseInt(rawLimit, 10) : undefined;
    const cursor = url.searchParams.get("cursor") ?? undefined;

    const result = await listListings(
      actor,
      { status, limit: Number.isFinite(limit) ? limit : undefined, cursor },
      { db, requestId },
    );
    return jsonResponse(result, { requestId });
  } catch (error) {
    return errorResponse(error, { requestId, event: "listing.list.error" });
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  const requestId = getOrCreateRequestId(request);
  const db = getPrisma();
  try {
    const actor = await authenticateRequest(request, { db, requestId });
    const operator = await requireOperator(actor, {
      db,
      action: "listing.create",
      resource: "listing:new",
      requestId,
    });

    try {
      assertCsrfValid(request, operator.csrfToken);
    } catch (error) {
      await recordDenialAudit(
        operator,
        { db, action: "listing.create", resource: "listing:new", requestId },
        "csrf_invalid",
      );
      throw error;
    }

    const body = await readBoundedJson(request);
    const result = await createListing(operator, body, { db, requestId });
    return jsonResponse(result, { status: 201, requestId });
  } catch (error) {
    return errorResponse(error, { requestId, event: "listing.create.error" });
  }
}
