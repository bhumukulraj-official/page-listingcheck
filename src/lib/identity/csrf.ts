import { timingSafeEqual } from "node:crypto";
import { AppError } from "../foundations/errors";

export const CSRF_HEADER_NAME = "x-csrf-token";

export function verifyCsrfToken(expectedToken: string, providedToken: string | null): boolean {
  if (!expectedToken || !providedToken) {
    return false;
  }
  const expectedBuf = Buffer.from(expectedToken, "utf8");
  const providedBuf = Buffer.from(providedToken, "utf8");
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return timingSafeEqual(expectedBuf, providedBuf);
}

export function assertCsrfValid(request: Request, sessionCsrfToken: string): void {
  const provided = request.headers.get(CSRF_HEADER_NAME);
  if (!verifyCsrfToken(sessionCsrfToken, provided)) {
    throw new AppError("CSRF_INVALID", "Invalid or missing CSRF token.");
  }
}
