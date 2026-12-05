import { describe, expect, it } from "vitest";
import { ALLOWED_REVIEW_FROM } from "@/lib/checks/service";
import { countField, evaluateFieldLimits } from "@/lib/counting/engine";
import {
  buildChecklist,
  computeSha256Hex,
  escapeSpreadsheetCell,
  formatCsvCell,
  serializeChecklistCsv,
} from "@/lib/export/formatter";
import { parseAppEnv } from "@/lib/foundations/env";
import { SlidingWindowRateLimiter } from "@/lib/foundations/rate-limit";
import { formatIstDisplay, formatIstIso } from "@/lib/foundations/time";
import { validateLimitSetInput } from "@/lib/limits/service";
import { splitKeywordTextarea, validateListingInput } from "@/lib/listing/schemas";
import { countLiteralPhraseMatches, evaluateKeywords } from "@/lib/matching/engine";
import { assertProductionConfirmation } from "@/lib/retention/service";
import { UNICODE_FIXTURES } from "../setup/unicode-fixtures";

describe("Stage 50 unit test gap pass (LC-X-CNT, LC-X-ST, LC-F1..F4 boundaries)", () => {
  it("LC-X-CNT: handles empty strings, multiline CRLF bullets, Devanagari, ZWJ, and punctuation boundaries deterministically", () => {
    expect(countField("", "code_points")).toBe(0);
    expect(countField("", "utf8_bytes")).toBe(0);
    // CRLF is two code points (\r and \n) and two UTF-8 bytes
    expect(countField("line1\r\nline2", "code_points")).toBe(12);
    expect(countField("line1\r\nline2", "utf8_bytes")).toBe(12);

    // Exact boundary at 11 UTF-8 bytes with ZWJ sequence (3 code points, 11 UTF-8 bytes)
    const rules = [
      { field: "title", limitValue: 11 },
      { field: "bullet_1", limitValue: 3 },
      { field: "bullet_2", limitValue: 9 },
      { field: "bullet_3", limitValue: 1 },
      { field: "bullet_4", limitValue: 1 },
      { field: "bullet_5", limitValue: 1 },
    ];
    const byteEval = evaluateFieldLimits(
      {
        title: UNICODE_FIXTURES.zwjSequence.text,
        bullets: ["abc", UNICODE_FIXTURES.devanagari.text, "", "x", "🚀"],
      },
      rules,
      "utf8_bytes",
    );
    expect(byteEval[0]).toMatchObject({ field: "title", count: 11, delta: 0, status: "pass" });
    expect(byteEval[2]).toMatchObject({ field: "bullet_2", count: 9, delta: 0, status: "pass" });
    expect(byteEval[5]).toMatchObject({ field: "bullet_5", count: 4, delta: 3, status: "over" });
  });

  it("LC-X-CNT: Devanagari literal match, astral-emoji surrounding boundary, and comma/CRLF keyword textarea splitting", () => {
    expect(
      countLiteralPhraseMatches(
        `Synthetic ${UNICODE_FIXTURES.devanagari.text} kettle`,
        UNICODE_FIXTURES.devanagari.text,
        "en-US",
      ),
    ).toBe(1);

    // Emoji before/after ASCII keyword acts as non-word boundary (astral surrogate pair handling)
    expect(countLiteralPhraseMatches("🚀steel🚀flask", "steel", "en-US")).toBe(1);
    expect(countLiteralPhraseMatches("🚀steel🚀flask", "flask", "en-US")).toBe(1);

    // Punctuation-bounded phrases
    const matched = evaluateKeywords(
      {
        title: "BPA-free (750ml): double-wall/vacuum, 'steel'!",
        bullets: ["", "", "", "", ""],
      },
      [
        { id: "1", value: "bpa-free" },
        { id: "2", value: "750ml" },
        { id: "3", value: "double-wall" },
        { id: "4", value: "vacuum" },
        { id: "5", value: "steel" },
        { id: "6", value: "free" }, // bounded by hyphen '-' -> present as token
        { id: "7", value: "vac" }, // prefix of vacuum -> MUST be missing!
      ],
    );
    expect(matched.slice(0, 6).every((m) => m.status === "present")).toBe(true);
    expect(matched[6]?.status).toBe("missing");

    expect(splitKeywordTextarea("alpha, beta\r\n  gamma  , ,\ndelta\r\n")).toEqual([
      "alpha",
      "beta",
      "gamma",
      "delta",
    ]);
  });

  it("LC-X-ST: review transition allow-list accepts ONLY checked (never draft, reviewed, exported)", () => {
    expect(ALLOWED_REVIEW_FROM.has("checked")).toBe(true);
    expect(ALLOWED_REVIEW_FROM.has("draft")).toBe(false);
    expect(ALLOWED_REVIEW_FROM.has("reviewed")).toBe(false);
    expect(ALLOWED_REVIEW_FROM.has("exported")).toBe(false);
  });

  it("LC-F1-F: validates non-object payloads, whitespace-only titles, invalid bullet types, and invalid limitSetVersion", () => {
    expect(validateListingInput(null).ok).toBe(false);
    expect(validateListingInput([]).ok).toBe(false);
    expect(
      validateListingInput({
        title: "   \t\n  ",
        bullets: ["", "", "", "", ""],
      }).ok,
    ).toBe(false);
    expect(
      validateListingInput({
        title: "Valid",
        bullets: [123, "", "", "", ""],
        limitSetVersion: "bad version with spaces!",
      }).ok,
    ).toBe(false);
  });

  it("LC-F2-F: validates LimitSet error branches (non-object, bad date, over-max rule, bad countingRule, http URL)", () => {
    expect(validateLimitSetInput("nope").ok).toBe(false);
    const bad = validateLimitSetInput({
      version: "!!bad",
      source: "x",
      sourceUrl: "http://insecure.example.invalid",
      effectiveDate: "not-a-date",
      countingRule: "utf16_units",
      rules: { title: 5001, bullet_1: -1, bullet_2: 1.5, bullet_3: 0, bullet_4: 10, bullet_5: 10 },
    });
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      const fields = new Set(bad.fields.map((f) => f.field));
      expect(fields.has("version")).toBe(true);
      expect(fields.has("source")).toBe(true);
      expect(fields.has("sourceUrl")).toBe(true);
      expect(fields.has("effectiveDate")).toBe(true);
      expect(fields.has("countingRule")).toBe(true);
      expect(fields.has("rules.title")).toBe(true);
      expect(fields.has("rules.bullet_1")).toBe(true);
      expect(fields.has("rules.bullet_2")).toBe(true);
      expect(fields.has("rules.bullet_3")).toBe(true);
    }
  });

  it("LC-X-RET: CSV serializer preserves embedded quotes and newlines while neutralizing formulas & SHA-256 is deterministic", () => {
    expect(formatCsvCell("=A1\n=B2")).toBe('"\'=A1\n=B2"');
    expect(escapeSpreadsheetCell("\r\n=CMD")).toBe("'\r\n=CMD");
    const checklist = buildChecklist({
      exportNumber: "EXP-2026-0099",
      exportId: "idem_99",
      listingId: "chk_99",
      checkRunId: "run_99",
      listingVersion: 2,
      asinLabel: null,
      titleSnapshot: 'Line 1 "quoted"\nLine 2',
      bulletsSnapshot: ["", "", "", "", ""],
      limitSetVersion: "SYNTH-2026.1",
      limitSource: "Synthetic",
      limitSourceUrl: null,
      limitEffectiveDate: new Date("2026-12-01T00:00:00.000Z"),
      countingRule: "code_points",
      keywordLocale: "en-US",
      exportedAt: new Date("2026-12-04T18:45:00.000Z"), // next day in IST: 2026-12-05T00:15:00+05:30!
      fieldResults: [],
      keywordResults: [],
    });
    expect(checklist.generatedAtIst).toBe("2026-12-05T00:15:00+05:30");
    expect(formatIstIso(new Date("2026-12-04T18:45:00.000Z"))).toBe("2026-12-05T00:15:00+05:30");
    expect(formatIstDisplay(new Date("2026-12-04T18:45:00.000Z"))).toContain("2026-12-05");
    expect(formatIstDisplay(new Date("2026-12-04T18:45:00.000Z"))).toContain("IST");

    const buf1 = serializeChecklistCsv(checklist);
    const buf2 = serializeChecklistCsv(checklist);
    expect(computeSha256Hex(buf1)).toBe(computeSha256Hex(buf2));
    expect(buf1.toString("utf8")).toContain('"Line 1 ""quoted""\nLine 2"');
  });

  it("LC-X-LOG & resilience: parseAppEnv rejects bad config without echoing secret values; rate limiter expires windows cleanly", () => {
    const secretVal = "SUPER_SECRET_SHORT_VAL_99";
    let errMsg = "";
    try {
      parseAppEnv({
        APP_ORIGIN: "ftp://bad-scheme",
        DATABASE_URL: "mysql://wrong",
        SESSION_SECRET: secretVal,
        LIMIT_SOURCE_URL: "not-a-url",
        EXPORT_FORMAT: "pdf",
      });
    } catch (error) {
      errMsg = error instanceof Error ? error.message : String(error);
    }
    expect(errMsg).toContain("SESSION_SECRET");
    expect(errMsg).toContain("EXPORT_FORMAT");
    expect(errMsg).not.toContain(secretVal);

    let nowMs = 1_000_000;
    const limiter = new SlidingWindowRateLimiter({
      maxAttempts: 2,
      windowMs: 10_000,
      clock: { now: () => new Date(nowMs) },
    });
    expect(limiter.checkAndConsume("k").allowed).toBe(true);
    expect(limiter.checkAndConsume("k").allowed).toBe(true);
    expect(limiter.checkAndConsume("k").allowed).toBe(false);
    nowMs += 10_001;
    expect(limiter.checkAndConsume("k").allowed).toBe(true);

    expect(() => assertProductionConfirmation("staging", false, false)).not.toThrow();
  });
});
