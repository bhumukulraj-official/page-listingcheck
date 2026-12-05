import type { NextResponse } from "next/server";
import { getPrisma } from "@/lib/foundations/db";
import { errorResponse, getOrCreateRequestId, jsonResponse } from "@/lib/foundations/http";
import { recordDenialAudit, requireOperator } from "@/lib/identity/authorize";
import { assertCsrfValid } from "@/lib/identity/csrf";
import { authenticateRequest } from "@/lib/identity/service";
import { approveLimitSet } from "@/lib/limits/service";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: Request, context: RouteContext): Promise<NextResponse> {
  const requestId = getOrCreateRequestId(request);
  const db = getPrisma();
  try {
    const { id } = await context.params;
    const actor = await authenticateRequest(request, { db, requestId });
    const operator = await requireOperator(actor, {
      db,
      action: "limit_set.approve",
      resource: `limit_set:${id}`,
      requestId,
    });

    try {
      assertCsrfValid(request, operator.csrfToken);
    } catch (error) {
      await recordDenialAudit(
        operator,
        { db, action: "limit_set.approve", resource: `limit_set:${id}`, requestId },
        "csrf_invalid",
      );
      throw error;
    }

    const result = await approveLimitSet(operator, id, { db, requestId });
    return jsonResponse(result, { requestId });
  } catch (error) {
    return errorResponse(error, { requestId, event: "limit_set.approve.error" });
  }
}
