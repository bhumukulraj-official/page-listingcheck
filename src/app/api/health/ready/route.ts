import { NextResponse } from "next/server";
import { getPrisma } from "@/lib/foundations/db";
import { applySecurityHeaders } from "@/lib/foundations/headers";
import { getOrCreateRequestId } from "@/lib/foundations/http";
import { logger } from "@/lib/foundations/logger";

export const dynamic = "force-dynamic";

const READINESS_TIMEOUT_MS = 3000;

export async function GET(request: Request): Promise<NextResponse> {
  const requestId = getOrCreateRequestId(request);
  try {
    const db = getPrisma();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        db.$queryRaw`SELECT 1`,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("DB timeout")), READINESS_TIMEOUT_MS);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }

    const response = NextResponse.json({ status: "ready" }, { status: 200 });
    applySecurityHeaders(response.headers);
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("x-request-id", requestId);
    return response;
  } catch {
    logger.error("health.ready.failed", { requestId, statusCode: 503 });
    const response = NextResponse.json({ status: "unavailable" }, { status: 503 });
    applySecurityHeaders(response.headers);
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("x-request-id", requestId);
    return response;
  }
}
