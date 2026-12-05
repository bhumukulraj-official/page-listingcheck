import { afterEach, describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { assertExpectedVersion, idempotencyKeySchema } from "@/lib/foundations/concurrency";
import { AppError, mapErrorToEnvelope } from "@/lib/foundations/errors";
import { buildSecurityHeaders } from "@/lib/foundations/headers";
import { logger, setLogSink } from "@/lib/foundations/logger";
import { formatIstDisplay, formatIstIso, formatUtcIso } from "@/lib/foundations/time";
import { readBoundedJson } from "@/lib/foundations/validation";

function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      results.push(...collectTsFiles(full));
    } else if (full.endsWith(".ts") || full.endsWith(".tsx")) {
      results.push(full);
    }
  }
  return results;
}

describe("Stage 16 cross-cutting foundations", () => {
  afterEach(() => {
    setLogSink(null);
  });

  it("LC-X-LOG: redacts listing title, bullets, keywords, ASIN label, email, and secrets from structured logs", () => {
    const captured: string[] = [];
    setLogSink((line) => captured.push(line));
    const previousLevel = process.env.LOG_LEVEL;
    process.env.LOG_LEVEL = "debug";

    const marker = "UNIQUE_MARKER_7741_CONFIDENTIAL_COPY";
    try {
      logger.info("listing.debug_probe", {
        requestId: "req_test_001",
        businessId: "biz_synth_alpha_0001",
        actorId: "opr_synth_alpha_0001",
        meta: {
          title: `${marker}_TITLE`,
          bullets: [`${marker}_B1`, `${marker}_B2`],
          keywords: [`${marker}_KW`],
          asinLabel: `${marker}_ASIN`,
          password: `${marker}_PW`,
          cookie: `${marker}_COOKIE`,
          authorization: `Bearer ${marker}_BEARER`,
          sessionSecret: `${marker}_SECRET`,
          databaseUrl: `postgresql://u:${marker}@127.0.0.1/db`,
          nested: {
            titleSnapshot: `${marker}_SNAP`,
            keywordValue: `${marker}_KWVAL`,
            email: `${marker}@example.invalid`,
            connectionNote: `postgresql://u:${marker}@127.0.0.1/db`,
          },
          safeCount: 5,
        },
      });
    } finally {
      process.env.LOG_LEVEL = previousLevel;
    }

    expect(captured.length).toBe(1);
    const serialized = captured[0] ?? "";
    expect(serialized).not.toContain(marker);
    const parsed = JSON.parse(serialized) as {
      requestId: string;
      meta: { safeCount: number; title: string; nested: { titleSnapshot: string } };
    };
    expect(parsed.requestId).toBe("req_test_001");
    expect(parsed.meta.safeCount).toBe(5);
    expect(parsed.meta.title).toBe("[REDACTED]");
    expect(parsed.meta.nested.titleSnapshot).toBe("[REDACTED]");
  });

  it("maps domain errors to consistent error envelope and returns 409 on stale version", () => {
    expect(() => assertExpectedVersion(3, 2)).toThrow(AppError);
    try {
      assertExpectedVersion(3, 2);
    } catch (error) {
      const mapped = mapErrorToEnvelope(error, "req_stale_1");
      expect(mapped.statusCode).toBe(409);
      expect(mapped.body.code).toBe("STALE_VERSION");
      expect(mapped.body.details?.retryable).toBe(true);
      expect(mapped.body.details?.requestId).toBe("req_stale_1");
    }

    const unknownMapped = mapErrorToEnvelope(
      new Error("SELECT * FROM operators WHERE secret='leak'"),
      "req_500",
    );
    expect(unknownMapped.statusCode).toBe(500);
    expect(unknownMapped.body.code).toBe("INTERNAL_ERROR");
    expect(unknownMapped.body.message).not.toContain("SELECT");
    expect(unknownMapped.body.message).not.toContain("leak");
  });

  it("emits strict security headers by default (CSP frame-ancestors none, HSTS, nosniff, DENY)", () => {
    const strict = buildSecurityHeaders({ appEnv: "production", allowPreviewIframe: false });
    expect(strict["X-Content-Type-Options"]).toBe("nosniff");
    expect(strict["Referrer-Policy"]).toBe("no-referrer");
    expect(strict["X-Frame-Options"]).toBe("DENY");
    expect(strict["Strict-Transport-Security"]).toContain("max-age=63072000");
    expect(strict["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
    expect(strict["Content-Security-Policy"]).toContain("connect-src 'self'");

    // Production ignores preview iframe override.
    const prodOverride = buildSecurityHeaders({ appEnv: "production", allowPreviewIframe: true });
    expect(prodOverride["X-Frame-Options"]).toBe("DENY");
    expect(prodOverride["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
  });

  it("rejects oversized bodies and null bytes in readBoundedJson without truncation", async () => {
    const oversized = new Request("http://127.0.0.1/api/test", {
      method: "POST",
      body: JSON.stringify({ note: "x".repeat(500) }),
    });
    await expect(readBoundedJson(oversized, 100)).rejects.toMatchObject({
      code: "PAYLOAD_TOO_LARGE",
      statusCode: 413,
    });

    const withNull = new Request("http://127.0.0.1/api/test", {
      method: "POST",
      body: `{"note":"abc\u0000def"}`,
    });
    await expect(readBoundedJson(withNull, 500)).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      statusCode: 422,
    });
  });

  it("validates idempotency keys and formats UTC timestamps into Asia/Kolkata (DG-12)", () => {
    expect(idempotencyKeySchema.safeParse("exp_key_2026_001").success).toBe(true);
    expect(idempotencyKeySchema.safeParse("../bad").success).toBe(false);
    expect(idempotencyKeySchema.safeParse("short").success).toBe(false);

    const sample = new Date("2026-12-04T10:15:30.000Z");
    expect(formatUtcIso(sample)).toBe("2026-12-04T10:15:30.000Z");
    expect(formatIstIso(sample)).toBe("2026-12-04T15:45:30+05:30");
    expect(formatIstDisplay(sample)).toBe("2026-12-04 15:45 IST");
  });

  it("LC-X-NOAMZ: server domain layer contains zero outbound HTTP clients or fetch calls", () => {
    const domainFiles = collectTsFiles(join(process.cwd(), "src/lib"));
    expect(domainFiles.length).toBeGreaterThan(0);
    for (const file of domainFiles) {
      const content = readFileSync(file, "utf8");
      expect(content, `${file} must not import node:http/https`).not.toMatch(
        /from\s+["'](?:node:)?https?["']/,
      );
      expect(content, `${file} must not invoke fetch()`).not.toMatch(/\bfetch\s*\(/);
      expect(content, `${file} must not reference amazon SP-API host`).not.toMatch(
        /sellingpartnerapi/i,
      );
    }
  });
});
