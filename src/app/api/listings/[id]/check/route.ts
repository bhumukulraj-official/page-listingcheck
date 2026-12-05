import type { NextResponse } from "next/server";
import { runListingCheck } from "@/lib/checks/service";
import { getPrisma } from "@/lib/foundations/db";
import { errorResponse, getOrCreateRequestId, jsonResponse } from "@/lib/foundations/http";
import { readBoundedJson } from "@/lib/foundations/validation";
import { recordDenialAudit, requireOperator } from "@/lib/identity/authorize";
import { assertCsrfValid } from "@/lib/identity/csrf";
import { authenticateRequest } from "@/lib/identity/service";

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
      action: "listing.check",
      resource: `listing:${id}`,
      requestId,
    });

    try {
      assertCsrfValid(request, operator.csrfToken);
    } catch (error) {
      await recordDenialAudit(
        operator,
        { db, action: "listing.check", resource: `listing:${id}`, requestId },
        "csrf_invalid",
      );
      throw error;
    }

    const idempotencyKey = request.headers.get("idempotency-key");
    let expectedVersion: unknown;
    const contentLength = request.headers.get("content-length");
    if (contentLength && Number(contentLength) > 0) {
      const body = (await readBoundedJson(request, 4096)) as Record<string, unknown> | null;
      expectedVersion = body && typeof body === "object" ? body.expectedVersion : undefined;
    }

    const result = await runListingCheck(
      operator,
      id,
      { expectedVersion, idempotencyKey },
      { db, requestId },
    );

    return jsonResponse(result, {
      status: result.replayed ? 200 : 201,
      requestId,
      extraHeaders: result.replayed ? { "X-Idempotent-Replay": "true" } : undefined,
    });
  } catch (error) {
    return errorResponse(error, { requestId, event: "listing.check.error" });
  }
}
