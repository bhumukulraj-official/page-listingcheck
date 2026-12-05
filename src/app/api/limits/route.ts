import type { NextResponse } from "next/server";
import { getPrisma } from "@/lib/foundations/db";
import { errorResponse, getOrCreateRequestId, jsonResponse } from "@/lib/foundations/http";
import { readBoundedJson } from "@/lib/foundations/validation";
import { recordDenialAudit, requireOperator } from "@/lib/identity/authorize";
import { assertCsrfValid } from "@/lib/identity/csrf";
import { authenticateRequest } from "@/lib/identity/service";
import { createLimitSet, listLimitSets } from "@/lib/limits/service";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const requestId = getOrCreateRequestId(request);
  const db = getPrisma();
  try {
    const actor = await authenticateRequest(request, { db, requestId });
    const result = await listLimitSets(actor, { db, requestId });
    return jsonResponse(result, { requestId });
  } catch (error) {
    return errorResponse(error, { requestId, event: "limit_set.list.error" });
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  const requestId = getOrCreateRequestId(request);
  const db = getPrisma();
  try {
    const actor = await authenticateRequest(request, { db, requestId });
    const operator = await requireOperator(actor, {
      db,
      action: "limit_set.create",
      resource: "limit_set:new",
      requestId,
    });

    try {
      assertCsrfValid(request, operator.csrfToken);
    } catch (error) {
      await recordDenialAudit(
        operator,
        { db, action: "limit_set.create", resource: "limit_set:new", requestId },
        "csrf_invalid",
      );
      throw error;
    }

    const body = await readBoundedJson(request, 16 * 1024);
    const result = await createLimitSet(operator, body, { db, requestId });
    return jsonResponse(result, { status: 201, requestId });
  } catch (error) {
    return errorResponse(error, { requestId, event: "limit_set.create.error" });
  }
}
