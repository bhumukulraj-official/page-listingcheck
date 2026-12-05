import { createHash, timingSafeEqual } from "node:crypto";
import { sealData, unsealData } from "iron-session";
import { getAppEnv } from "../foundations/env";

export const SESSION_COOKIE_NAME = "lc_session";
export const SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 hours

export interface SealedSessionPayload {
  sessionId: string;
  rawToken: string;
}

export interface CookieOptions {
  httpOnly: boolean;
  secure: boolean;
  sameSite: "lax" | "none" | "strict";
  path: string;
  maxAge: number;
}

export function hashSessionToken(rawToken: string): string {
  return createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export function verifyTokenHash(rawToken: string, storedHashHex: string): boolean {
  const computed = Buffer.from(hashSessionToken(rawToken), "hex");
  const expected = Buffer.from(storedHashHex, "hex");
  if (computed.length !== expected.length) {
    return false;
  }
  return timingSafeEqual(computed, expected);
}

export function getSessionCookieOptions(options?: {
  isHttps?: boolean;
  allowPreviewIframe?: boolean;
  appEnv?: string;
  appOrigin?: string;
  maxAge?: number;
}): CookieOptions {
  const env = getAppEnv();
  const appEnv = options?.appEnv ?? env.APP_ENV;
  const appOrigin = options?.appOrigin ?? env.APP_ORIGIN;
  const allowPreviewIframe = options?.allowPreviewIframe ?? env.ALLOW_PREVIEW_IFRAME;
  const isHttps = options?.isHttps ?? (appEnv === "production" || appOrigin.startsWith("https://"));

  const useCrossSitePreview = allowPreviewIframe && isHttps && appEnv !== "production";

  return {
    httpOnly: true,
    secure: isHttps || appEnv === "production",
    sameSite: useCrossSitePreview ? "none" : "lax",
    path: "/",
    maxAge: options?.maxAge ?? SESSION_TTL_SECONDS,
  };
}

export function isRequestHttps(request: Request): boolean {
  const forwardedProto = request.headers.get("x-forwarded-proto");
  if (forwardedProto) {
    const first = forwardedProto.split(",")[0]?.trim().toLowerCase();
    if (first === "https") return true;
    if (first === "http") return false;
  }
  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return false;
  }
}

export async function sealSessionCookie(
  payload: SealedSessionPayload,
  secret?: string,
): Promise<string> {
  const password = secret ?? getAppEnv().SESSION_SECRET;
  return sealData(payload, { password, ttl: SESSION_TTL_SECONDS });
}

export async function unsealSessionCookie(
  sealed: string,
  secret?: string,
): Promise<SealedSessionPayload | null> {
  if (!sealed || sealed.length > 4096) {
    return null;
  }
  const password = secret ?? getAppEnv().SESSION_SECRET;
  try {
    const parsed = await unsealData<Partial<SealedSessionPayload>>(sealed, {
      password,
      ttl: SESSION_TTL_SECONDS,
    });
    if (
      typeof parsed?.sessionId === "string" &&
      parsed.sessionId.length > 0 &&
      typeof parsed?.rawToken === "string" &&
      parsed.rawToken.length > 0
    ) {
      return { sessionId: parsed.sessionId, rawToken: parsed.rawToken };
    }
    return null;
  } catch {
    return null;
  }
}

export function serializeSetCookie(name: string, value: string, opts: CookieOptions): string {
  const parts = [`${name}=${value}`, `Path=${opts.path}`, `Max-Age=${opts.maxAge}`];
  if (opts.httpOnly) parts.push("HttpOnly");
  if (opts.secure) parts.push("Secure");
  const sameSiteLabel =
    opts.sameSite === "none" ? "None" : opts.sameSite === "strict" ? "Strict" : "Lax";
  parts.push(`SameSite=${sameSiteLabel}`);
  return parts.join("; ");
}

export function parseCookieHeader(headerValue: string | null, name: string): string | null {
  if (!headerValue) return null;
  const segments = headerValue.split(";");
  for (const segment of segments) {
    const eqIndex = segment.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = segment.slice(0, eqIndex).trim();
    if (key === name) {
      return segment.slice(eqIndex + 1).trim();
    }
  }
  return null;
}
