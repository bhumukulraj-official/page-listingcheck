import { describe, expect, it } from "vitest";
import { countField, evaluateFieldLimits, formatLimitDisclaimer } from "@/lib/counting/engine";
import { validateLimitSetInput } from "@/lib/limits/service";
import { UNICODE_FIXTURES } from "../setup/unicode-fixtures";

const SYNTH_RULES = [
  { field: "title", limitValue: 10 },
  { field: "bullet_1", limitValue: 20 },
  { field: "bullet_2", limitValue: 20 },
  { field: "bullet_3", limitValue: 20 },
  { field: "bullet_4", limitValue: 20 },
  { field: "bullet_5", limitValue: 20 },
];

describe("Stage 21 F2 deterministic counting engine (LC-X-CNT)", () => {
  it("LC-X-CNT: matches hand-computed NFC Unicode code_points and utf8_bytes across all edge-case fixtures", () => {
    const emoji = UNICODE_FIXTURES.singleEmoji;
    expect(emoji.text.length).toBe(emoji.utf16LengthTrap); // UTF-16 trap would overcount!
    expect(countField(emoji.text, "code_points")).toBe(emoji.expectedCodePointsNfc);
    expect(countField(emoji.text, "utf8_bytes")).toBe(emoji.expectedUtf8BytesNfc);

    const accent = UNICODE_FIXTURES.decomposedAccent;
    expect(accent.text.length).toBe(accent.rawUtf16Length);
    expect(countField(accent.text, "code_points")).toBe(accent.expectedCodePointsNfc);
    expect(countField(accent.text, "utf8_bytes")).toBe(accent.expectedUtf8BytesNfc);

    const zwj = UNICODE_FIXTURES.zwjSequence;
    expect(countField(zwj.text, "code_points")).toBe(zwj.expectedCodePointsNfc);
    expect(countField(zwj.text, "utf8_bytes")).toBe(zwj.expectedUtf8BytesNfc);

    const deva = UNICODE_FIXTURES.devanagari;
    expect(countField(deva.text, "code_points")).toBe(deva.expectedCodePointsNfc);
    expect(countField(deva.text, "utf8_bytes")).toBe(deva.expectedUtf8BytesNfc);

    const punct = UNICODE_FIXTURES.multibytePunctuation;
    expect(countField(punct.text, "code_points")).toBe(punct.expectedCodePointsNfc);
    expect(countField(punct.text, "utf8_bytes")).toBe(punct.expectedUtf8BytesNfc);
  });

  it("LC-F2-P: evaluates exact-at-limit (delta 0, ok), under-limit (negative delta, ok), empty bullet (0), and one-over (delta +1, over)", () => {
    const results = evaluateFieldLimits(
      {
        title: "🚀".repeat(10), // exactly 10 code points (20 UTF-16 units)
        bullets: [
          "a".repeat(20), // exact 20 -> ok
          "a".repeat(21), // 21 -> over +1
          "", // empty -> 0 -> ok (-20)
          "Short", // 5 -> ok (-15)
          "b".repeat(25), // 25 -> over +5
        ],
      },
      SYNTH_RULES,
      "code_points",
    );

    expect(results).toEqual([
      { field: "title", count: 10, limitValue: 10, delta: 0, status: "pass" },
      { field: "bullet_1", count: 20, limitValue: 20, delta: 0, status: "pass" },
      { field: "bullet_2", count: 21, limitValue: 20, delta: 1, status: "over" },
      { field: "bullet_3", count: 0, limitValue: 20, delta: -20, status: "pass" },
      { field: "bullet_4", count: 5, limitValue: 20, delta: -15, status: "pass" },
      { field: "bullet_5", count: 25, limitValue: 20, delta: 5, status: "over" },
    ]);
  });

  it("LC-F2-P: counts utf8_bytes accurately when LimitSet specifies utf8_bytes", () => {
    const results = evaluateFieldLimits(
      {
        title: UNICODE_FIXTURES.singleEmoji.text, // 10 UTF-8 bytes
        bullets: [UNICODE_FIXTURES.multibytePunctuation.text, "", "", "", ""], // 17 UTF-8 bytes
      },
      SYNTH_RULES,
      "utf8_bytes",
    );
    expect(results[0]).toMatchObject({ field: "title", count: 10, delta: 0, status: "pass" });
    expect(results[1]).toMatchObject({ field: "bullet_1", count: 17, delta: -3, status: "pass" });
  });

  it("LC-F2-F: refuses with CONFIG_INCOMPLETE when any required field rule is missing or <= 0", () => {
    expect(() =>
      evaluateFieldLimits(
        { title: "Test", bullets: ["", "", "", "", ""] },
        SYNTH_RULES.slice(0, 5), // missing bullet_5
        "code_points",
      ),
    ).toThrow(/CONFIG_INCOMPLETE|incomplete/i);

    expect(() =>
      evaluateFieldLimits(
        { title: "Test", bullets: ["", "", "", "", ""] },
        SYNTH_RULES.map((r) => (r.field === "title" ? { ...r, limitValue: 0 } : r)),
        "code_points",
      ),
    ).toThrow(/incomplete/i);
  });

  it("LC-F2-P: disclaimer states snapshot version, source, date and never claims Amazon approval or compliance", () => {
    const text = formatLimitDisclaimer({
      version: "SYNTH-2026.1",
      source: "Synthetic Client Spec",
      effectiveDateIso: "2026-12-01T00:00:00.000Z",
      countingRule: "code_points",
    });
    expect(text).toContain("SYNTH-2026.1");
    expect(text).toContain("Synthetic Client Spec");
    expect(text).toContain("2026-12-01");
    expect(text).toContain("does not verify Amazon compliance");
    expect(text).not.toMatch(/\bapproved by Amazon\b/i);
  });

  it("validates LimitSet drafts and rejects non-https display URLs", () => {
    const bad = validateLimitSetInput({
      version: "SYNTH-2026.2",
      source: "Synthetic source",
      sourceUrl: "javascript:alert(1)",
      effectiveDate: "2026-12-04",
      countingRule: "code_points",
      rules: {
        title: 100,
        bullet_1: 150,
        bullet_2: 150,
        bullet_3: 150,
        bullet_4: 150,
        bullet_5: 150,
      },
    });
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.fields.some((f) => f.field === "sourceUrl")).toBe(true);
    }
  });
});
