import { describe, expect, it } from "vitest";
import { DEFAULT_INTAKE_BOUNDS, validateListingInput } from "@/lib/listing/schemas";
import { UNICODE_FIXTURES } from "../setup/unicode-fixtures";

function validPayload(overrides?: Record<string, unknown>) {
  return {
    title: "Synthetic Insulated Flask 750ml",
    bullets: [
      "First bullet copy",
      "Second bullet copy",
      "Third bullet copy",
      "Fourth bullet copy",
      "Fifth bullet copy",
    ],
    keywords: ["insulated flask", "750ml"],
    asinLabel: "synth00001",
    limitSetVersion: "SYNTH-2026.1",
    ...overrides,
  };
}

describe("Stage 20 F1 listing intake pure validators", () => {
  it("LC-F1-P: accepts valid title, exactly five bullets, keywords, and optional valid ASIN label", () => {
    const result = validateListingInput(validPayload());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.asinLabel).toBe("SYNTH00001");
    expect(result.value.bullets).toHaveLength(5);
    expect(result.value.keywords.map((k) => k.normalizedValue)).toEqual([
      "insulated flask",
      "750ml",
    ]);
  });

  it("LC-F1-P: accepts empty bullet slots and absent optional ASIN label", () => {
    const result = validateListingInput(
      validPayload({
        bullets: ["Only first", "", "", "", ""],
        asinLabel: "",
        keywords: [],
      }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.asinLabel).toBeNull();
    expect(result.value.bullets[2]).toBe("");
    expect(result.value.keywords).toEqual([]);
  });

  it("LC-F1-P: accepts title exactly at intake limit (Unicode code points) and merges duplicate keywords", () => {
    // 10 rocket emojis: UTF-16 String.length = 20, NFC code_points = 10 (exact boundary)
    const exactEmojiTitle = "🚀".repeat(10);
    const result = validateListingInput(
      validPayload({
        title: exactEmojiTitle,
        keywords: ["Steel Flask", "  steel   flask ", "750ml"],
      }),
      { countingRule: "code_points", titleMax: 10 },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.title).toBe(exactEmojiTitle);
    expect(result.value.duplicateKeywordsMerged).toBe(1);
    expect(result.value.keywords).toHaveLength(2);
    expect(result.value.keywords[0]?.value).toBe("Steel Flask");
  });

  it("LC-F1-F: rejects title one code point over limit without truncating", () => {
    const overTitle = "a".repeat(DEFAULT_INTAKE_BOUNDS.titleMax + 1);
    const result = validateListingInput(validPayload({ title: overTitle }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fields.some((f) => f.field === "title" && f.code === "TOO_LONG")).toBe(true);

    // Also verifies decomposed accent NFC normalisation: "Cafe\u0301" = 4 code points, 5 UTF-8 bytes
    const nfcExact = validateListingInput(
      validPayload({ title: UNICODE_FIXTURES.decomposedAccent.text }),
      { countingRule: "code_points", titleMax: 4 },
    );
    expect(nfcExact.ok).toBe(true);

    const utf8Over = validateListingInput(
      validPayload({ title: UNICODE_FIXTURES.decomposedAccent.text }),
      { countingRule: "utf8_bytes", titleMax: 4 },
    );
    expect(utf8Over.ok).toBe(false);
  });

  it("LC-F1-F: rejects missing bullet slot (4) and 6th bullet slot (6)", () => {
    const four = validateListingInput(validPayload({ bullets: ["1", "2", "3", "4"] }));
    expect(four.ok).toBe(false);
    if (!four.ok) {
      expect(four.fields[0]?.code).toBe("INVALID_SLOT_COUNT");
    }

    const six = validateListingInput(validPayload({ bullets: ["1", "2", "3", "4", "5", "6"] }));
    expect(six.ok).toBe(false);
    if (!six.ok) {
      expect(six.fields[0]?.code).toBe("INVALID_SLOT_COUNT");
    }
  });

  it("LC-F1-F: rejects bullet over intake limit, keyword list over count, and keyword over length", () => {
    const longBullet = validateListingInput(
      validPayload({
        bullets: ["ok", "b".repeat(DEFAULT_INTAKE_BOUNDS.bulletMax + 1), "ok", "ok", "ok"],
      }),
    );
    expect(longBullet.ok).toBe(false);
    if (!longBullet.ok) {
      expect(longBullet.fields.some((f) => f.field === "bullet_2" && f.code === "TOO_LONG")).toBe(
        true,
      );
    }

    const tooManyKeywords = Array.from(
      { length: DEFAULT_INTAKE_BOUNDS.keywordMaxCount + 1 },
      (_, i) => `kw_${i}`,
    );
    const overCount = validateListingInput(validPayload({ keywords: tooManyKeywords }));
    expect(overCount.ok).toBe(false);
    if (!overCount.ok) {
      expect(
        overCount.fields.some((f) => f.field === "keywords" && f.code === "TOO_MANY_KEYWORDS"),
      ).toBe(true);
    }

    const overKwLen = validateListingInput(
      validPayload({ keywords: ["k".repeat(DEFAULT_INTAKE_BOUNDS.keywordMaxLength + 1)] }),
    );
    expect(overKwLen.ok).toBe(false);
    if (!overKwLen.ok) {
      expect(
        overKwLen.fields.some((f) => f.field === "keywords" && f.code === "KEYWORD_TOO_LONG"),
      ).toBe(true);
    }
  });

  it("LC-F1-F: rejects invalid ASIN label format and null bytes", () => {
    for (const badAsin of ["SHORT", "TOOLONGASIN1", "BAD-ASIN!1", "B08 123456"]) {
      const res = validateListingInput(validPayload({ asinLabel: badAsin }));
      expect(res.ok, `Expected ${badAsin} rejected`).toBe(false);
      if (!res.ok) {
        expect(
          res.fields.some((f) => f.field === "asinLabel" && f.code === "INVALID_ASIN_LABEL"),
        ).toBe(true);
      }
    }

    const nullTitle = validateListingInput(validPayload({ title: "Bad\u0000Title" }));
    expect(nullTitle.ok).toBe(false);
  });
});
