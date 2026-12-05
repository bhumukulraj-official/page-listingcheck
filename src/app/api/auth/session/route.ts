import { NextResponse } from "next/server";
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
      action: "auth.session.read",
      resource: "auth:session",
      requestId,
    });

    const response = NextResponse.json(
      {
        operatorId: operator.operatorId,
        businessId: operator.businessId,
        displayName: operator.displayName,
        csrfToken: operator.csrfToken,
      },
      { status: 200 },
    );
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
