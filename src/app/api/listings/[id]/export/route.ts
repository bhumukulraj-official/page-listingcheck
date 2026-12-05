import type { NextResponse } from "next/server";
import { createChecklistExport } from "@/lib/export/service";
import { getPrisma } from "@/lib/foundations/db";
import { errorResponse, getOrCreateRequestId, jsonResponse } from "@/lib/foundations/http";
import { exportRateLimiter, extractClientKey } from "@/lib/foundations/rate-limit";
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
      action: "export.create",
      resource: `listing:${id}`,
      requestId,
    });

    try {
      assertCsrfValid(request, operator.csrfToken);
    } catch (error) {
      await recordDenialAudit(
        operator,
        { db, action: "export.create", resource: `listing:${id}`, requestId },
        "csrf_invalid",
      );
      throw error;
    }

    const rateKey = `exp:${operator.operatorId}:${extractClientKey(request)}`;
    const limit = exportRateLimiter.checkAndConsume(rateKey);
    if (!limit.allowed) {
      return jsonResponse(
        {
          code: "RATE_LIMITED",
          message: "Too many export requests. Please wait a moment and retry.",
          details: { retryable: true, requestId },
        },
        {
          status: 429,
          requestId,
          extraHeaders: { "Retry-After": String(limit.retryAfterSeconds) },
        },
      );
    }

    const body = (await readBoundedJson(request, 4096)) as Record<string, unknown> | null;
    const exportIdHeader = request.headers.get("idempotency-key");
    const exportId =
      exportIdHeader ?? (body && typeof body.exportId === "string" ? body.exportId : undefined);

    const result = await createChecklistExport(
      operator,
      id,
      {
        format: body?.format,
        exportId,
        expectedVersion: body?.expectedVersion,
        checkRunId: typeof body?.checkRunId === "string" ? body.checkRunId : undefined,
      },
      { db, requestId },
    );

    return jsonResponse(result, {
      status: result.replayed ? 200 : 201,
      requestId,
      extraHeaders: result.replayed ? { "X-Idempotent-Replay": "true" } : undefined,
    });
  } catch (error) {
    return errorResponse(error, { requestId, event: "export.create.error" });
  }
}
