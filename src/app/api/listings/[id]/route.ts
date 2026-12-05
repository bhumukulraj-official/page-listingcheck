import type { NextResponse } from "next/server";
import { getPrisma } from "@/lib/foundations/db";
import { errorResponse, getOrCreateRequestId, jsonResponse } from "@/lib/foundations/http";
import { readBoundedJson } from "@/lib/foundations/validation";
import { recordDenialAudit, requireOperator } from "@/lib/identity/authorize";
import { assertCsrfValid } from "@/lib/identity/csrf";
import { authenticateRequest } from "@/lib/identity/service";
import { getListingDetail, updateListing } from "@/lib/listing/service";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, context: RouteContext): Promise<NextResponse> {
  const requestId = getOrCreateRequestId(request);
  const db = getPrisma();
  try {
    const { id } = await context.params;
    const actor = await authenticateRequest(request, { db, requestId });
    const listing = await getListingDetail(actor, id, { db, requestId });
    return jsonResponse({ listing }, { requestId });
  } catch (error) {
    return errorResponse(error, { requestId, event: "listing.read.error" });
  }
}

export async function PATCH(request: Request, context: RouteContext): Promise<NextResponse> {
  const requestId = getOrCreateRequestId(request);
  const db = getPrisma();
  try {
    const { id } = await context.params;
    const actor = await authenticateRequest(request, { db, requestId });
    const operator = await requireOperator(actor, {
      db,
      action: "listing.update",
      resource: `listing:${id}`,
      requestId,
    });

    try {
      assertCsrfValid(request, operator.csrfToken);
    } catch (error) {
      await recordDenialAudit(
        operator,
        { db, action: "listing.update", resource: `listing:${id}`, requestId },
        "csrf_invalid",
      );
      throw error;
    }

    const body = (await readBoundedJson(request)) as Record<string, unknown> | null;
    const expectedVersion =
      body && typeof body === "object" && !Array.isArray(body) ? body.expectedVersion : undefined;

    const result = await updateListing(operator, id, expectedVersion, body, { db, requestId });
    return jsonResponse(result, { requestId });
  } catch (error) {
    return errorResponse(error, { requestId, event: "listing.update.error" });
  }
}
