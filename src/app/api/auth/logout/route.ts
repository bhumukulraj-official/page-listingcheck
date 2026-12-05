import { NextResponse } from "next/server";
import { cryptoIdSource } from "@/lib/foundations/clock";
import { getPrisma } from "@/lib/foundations/db";
import { mapErrorToEnvelope } from "@/lib/foundations/errors";
import { requireOperator, recordDenialAudit } from "@/lib/identity/authorize";
import { assertCsrfValid } from "@/lib/identity/csrf";
import { authenticateRequest, logoutOperator } from "@/lib/identity/service";
import {
  getSessionCookieOptions,
  isRequestHttps,
  serializeSetCookie,
  SESSION_COOKIE_NAME,
} from "@/lib/identity/session";

export async function POST(request: Request): Promise<NextResponse> {
  const requestId = request.headers.get("x-request-id") ?? cryptoIdSource.nextId("req");
  const db = getPrisma();
  try {
    const actor = await authenticateRequest(request, { db, requestId });
    const operator = await requireOperator(actor, {
      db,
      action: "auth.logout",
      resource: "auth:session",
      requestId,
    });

    try {
      assertCsrfValid(request, operator.csrfToken);
    } catch (error) {
      await recordDenialAudit(
        operator,
        { db, action: "auth.logout", resource: `session:${operator.sessionId}`, requestId },
        "csrf_invalid",
      );
      throw error;
    }

    await logoutOperator(operator, { db, requestId });

    const clearOpts = getSessionCookieOptions({
      isHttps: isRequestHttps(request),
      maxAge: 0,
    });
    const response = NextResponse.json({ status: "logged_out" }, { status: 200 });
    response.headers.set("Set-Cookie", serializeSetCookie(SESSION_COOKIE_NAME, "", clearOpts));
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
