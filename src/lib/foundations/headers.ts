export interface SecurityHeaderOptions {
  allowPreviewIframe?: boolean;
  appEnv?: string;
}

export function buildSecurityHeaders(options?: SecurityHeaderOptions): Record<string, string> {
  const appEnv = options?.appEnv ?? process.env.APP_ENV ?? "development";
  const allowPreview =
    (options?.allowPreviewIframe ?? process.env.ALLOW_PREVIEW_IFRAME === "true") &&
    appEnv !== "production";

  const frameAncestors = allowPreview ? "frame-ancestors 'self' https:" : "frame-ancestors 'none'";

  const csp = [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    frameAncestors,
    "object-src 'none'",
    "img-src 'self' data:",
    "font-src 'self'",
    // Next.js App Router emits inline bootstrap hydration scripts; scripts remain same-origin only.
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "connect-src 'self'",
  ].join("; ");

  const headers: Record<string, string> = {
    "Content-Security-Policy": csp,
    "Strict-Transport-Security": "max-age=63072000; includeSubDomains",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), interest-cohort=()",
    "X-DNS-Prefetch-Control": "off",
  };

  if (!allowPreview) {
    headers["X-Frame-Options"] = "DENY";
  }

  return headers;
}

export function applySecurityHeaders(headers: Headers, options?: SecurityHeaderOptions): void {
  const entries = buildSecurityHeaders(options);
  for (const [key, value] of Object.entries(entries)) {
    headers.set(key, value);
  }
}
