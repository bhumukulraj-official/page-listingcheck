import { getPrisma } from "@/lib/foundations/db";
import { AppError } from "@/lib/foundations/errors";
import { errorResponse, getOrCreateRequestId, jsonResponse } from "@/lib/foundations/http";
import { extractClientKey, loginRateLimiter } from "@/lib/foundations/rate-limit";
import {
  getSessionCookieOptions,
  isRequestHttps,
  parseCookieHeader,
  serializeSetCookie,
  SESSION_COOKIE_NAME,
} from "@/lib/identity/session";
import { loginOperator } from "@/lib/identity/service";
import type { NextResponse } from "next/server";

const MAX_LOGIN_BODY_BYTES = 2048;

export async function POST(request: Request): Promise<NextResponse> {
  const requestId = getOrCreateRequestId(request);
  try {
    const contentLength = Number(request.headers.get("content-length") ?? "0");
    if (contentLength > MAX_LOGIN_BODY_BYTES) {
      throw new AppError("PAYLOAD_TOO_LARGE", "Request body is too large.");
    }

    const clientKey = extractClientKey(request);
    const ipLimit = loginRateLimiter.checkAndConsume(`ip:${clientKey}`);
    if (!ipLimit.allowed) {
      return jsonResponse(
        {
          code: "RATE_LIMITED",
          message: "Too many login attempts. Please wait and retry.",
          details: { retryable: true, requestId },
        },
        {
          status: 429,
          requestId,
          extraHeaders: { "Retry-After": String(ipLimit.retryAfterSeconds) },
        },
      );
    }

    let rawBody: unknown;
    try {
      const text = await request.text();
      if (Buffer.byteLength(text, "utf8") > MAX_LOGIN_BODY_BYTES) {
        throw new AppError("PAYLOAD_TOO_LARGE", "Request body is too large.");
      }
      rawBody = JSON.parse(text);
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("VALIDATION_ERROR", "Request body must be valid JSON.", {
        statusCode: 400,
      });
    }

    const previousSealedCookie = parseCookieHeader(
      request.headers.get("cookie"),
      SESSION_COOKIE_NAME,
    );

    const result = await loginOperator(rawBody, {
      db: getPrisma(),
      requestId,
      previousSealedCookie,
    });

    const cookieOptions = getSessionCookieOptions({ isHttps: isRequestHttps(request) });
    return jsonResponse(
      {
        operatorId: result.actor.operatorId,
        businessId: result.actor.businessId,
        displayName: result.actor.displayName,
        csrfToken: result.actor.csrfToken,
      },
      {
        status: 200,
        requestId,
        extraHeaders: {
          "Set-Cookie": serializeSetCookie(SESSION_COOKIE_NAME, result.sealedCookie, cookieOptions),
        },
      },
    );
  } catch (error) {
    return errorResponse(error, { requestId, event: "auth.login.error" });
  }
}
