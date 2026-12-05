import { NextResponse } from "next/server";
import { cryptoIdSource } from "./clock";
import { AppError, mapErrorToEnvelope } from "./errors";
import { applySecurityHeaders } from "./headers";
import { logger } from "./logger";

export function getOrCreateRequestId(request: Request): string {
  const existing = request.headers.get("x-request-id")?.trim();
  if (existing && /^[A-Za-z0-9_-]{6,64}$/.test(existing)) {
    return existing;
  }
  return cryptoIdSource.nextId("req");
}

export function jsonResponse(
  body: unknown,
  options: { status?: number; requestId: string; extraHeaders?: Record<string, string> },
): NextResponse {
  const response = NextResponse.json(body, { status: options.status ?? 200 });
  applySecurityHeaders(response.headers);
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("x-request-id", options.requestId);
  if (options.extraHeaders) {
    for (const [key, value] of Object.entries(options.extraHeaders)) {
      response.headers.set(key, value);
    }
  }
  return response;
}

export function errorResponse(
  error: unknown,
  options: { requestId: string; event: string; actorId?: string; businessId?: string },
): NextResponse {
  const mapped = mapErrorToEnvelope(error, options.requestId);
  const level = mapped.statusCode >= 500 ? "error" : "warn";
  logger[level](options.event, {
    requestId: options.requestId,
    actorId: options.actorId,
    businessId: options.businessId,
    statusCode: mapped.statusCode,
    errorCode: mapped.body.code,
    meta:
      error instanceof AppError
        ? { retryable: error.retryable ?? false }
        : { errorName: error instanceof Error ? error.name : "UnknownError" },
  });
  return jsonResponse(mapped.body, { status: mapped.statusCode, requestId: options.requestId });
}
