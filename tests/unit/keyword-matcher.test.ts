import { describe, expect, it } from "vitest";
import {
  countLiteralPhraseMatches,
  evaluateKeywords,
  KEYWORD_STATUS_LABELS,
} from "@/lib/matching/engine";
import { UNICODE_FIXTURES } from "../setup/unicode-fixtures";

const SAMPLE_LISTING = {
  title: "Synthetic Insulated Steel Flask 750ml with Leakproof Cap",
  bullets: [
    "Double-wall stainless steel body keeps water cold during commutes.",
    "Wide   mouth\nopening fits ice cubes; steel finish resists scratches.",
    "High capacity bottle holds 750ml and includes a cap-mounted handle.",
    "100% (BPA-free) food grade C++ certified synthetic lining [v2.0].",
    "Cafe\u0301 style matte finish with zero thermos smell.",
  ],
};

describe("Stage 22 F3 literal case-insensitive keyword matcher", () => {
  it("LC-F3-P: matches present keywords across single and multiple fields with exact per-field counts", () => {
    const results = evaluateKeywords(
      SAMPLE_LISTING,
      [
        { id: "k1", value: "STEEL" },
        { id: "k2", value: "wide mouth" },
        { id: "k3", value: "750ML" },
        { id: "k4", value: "café" },
      ],
      "en-US",
    );

    expect(results[0]).toMatchObject({
      normalizedValue: "steel",
      status: "present",
      matchedField: "title",
      matchedFields: ["title", "bullet_1", "bullet_2"],
      perFieldCounts: { title: 1, bullet_1: 1, bullet_2: 1 },
      matchCount: 3,
    });

    // Multi-word phrase across collapsed multiple spaces + newline
    expect(results[1]).toMatchObject({
      normalizedValue: "wide mouth",
      status: "present",
      matchedField: "bullet_2",
      matchCount: 1,
    });

    // Present in title and bullet_3
    expect(results[2]).toMatchObject({
      normalizedValue: "750ml",
      status: "present",
      matchedFields: ["title", "bullet_3"],
      matchCount: 2,
    });

    // NFC equivalence: decomposed "Cafe\u0301" matches composed "café"
    expect(results[3]).toMatchObject({
      normalizedValue: "café",
      status: "present",
      matchedField: "bullet_5",
      matchCount: 1,
    });
  });

  it("LC-F3-F: does NOT stem, match plurals, match synonyms, or match partial tokens", () => {
    const results = evaluateKeywords(
      SAMPLE_LISTING,
      [
        { id: "k1", value: "cap" }, // matches title "Cap" and bullet_3 "cap-mounted", NOT "capacity"!
        { id: "k2", value: "bottles" }, // plural — copy has singular "bottle" -> missing!
        { id: "k3", value: "flasks" }, // plural — copy has "Flask" -> missing!
        { id: "k4", value: "lid" }, // synonym of cap -> missing!
        { id: "k5", value: "titanium filter" }, // absent -> missing!
      ],
      "en-US",
    );

    expect(results[0]).toMatchObject({
      status: "present",
      matchedFields: ["title", "bullet_3"],
      perFieldCounts: { title: 1, bullet_3: 1 },
      matchCount: 2,
    });
    expect(results[1]?.status).toBe("missing");
    expect(results[1]?.matchCount).toBe(0);
    expect(results[1]?.matchedField).toBeNull();
    expect(results[2]?.status).toBe("missing");
    expect(results[3]?.status).toBe("missing");
    expect(results[4]?.status).toBe("missing");
    expect(KEYWORD_STATUS_LABELS.missing).toBe("Keyword not found");
  });

  it("LC-F3-P: treats regex metacharacters and symbols literally with zero dynamic RegExp", () => {
    const results = evaluateKeywords(
      SAMPLE_LISTING,
      [
        { id: "k1", value: "100% (bpa-free)" },
        { id: "k2", value: "c++" },
        { id: "k3", value: "[v2.0]" },
        { id: "k4", value: ".*" }, // regex wildcard must NOT match everything!
      ],
      "en-US",
    );
    expect(results[0]?.status).toBe("present");
    expect(results[1]?.status).toBe("present");
    expect(results[2]?.status).toBe("present");
    expect(results[3]?.status).toBe("missing");
  });

  it("LC-F3-P: counts non-overlapping repeated occurrences in a single field and honours locale case folding (tr-TR)", () => {
    expect(countLiteralPhraseMatches("aa aa aaaa", "aa", "en-US")).toBe(2); // "aaaa" rejected by token boundary
    expect(countLiteralPhraseMatches("steel, steel! steel.", "steel", "en-US")).toBe(3);

    const tr = UNICODE_FIXTURES.turkishDottedI;
    expect(
      countLiteralPhraseMatches(`Synthetic ${tr.uppercase} mug`, tr.lowercaseTr, "tr-TR"),
    ).toBe(1);
    expect(
      countLiteralPhraseMatches(
        `Synthetic ${tr.uppercaseDotless} lamp`,
        tr.lowercaseDotlessTr,
        "tr-TR",
      ),
    ).toBe(1);
  });

  it("handles empty keyword list, merges duplicate inputs, and stays linear against adversarial input (no ReDoS)", () => {
    expect(evaluateKeywords(SAMPLE_LISTING, [])).toEqual([]);

    const deduped = evaluateKeywords(SAMPLE_LISTING, [
      { id: "k1", value: "Steel" },
      { id: "k2", value: "  STEEL  " },
    ]);
    expect(deduped).toHaveLength(1);

    const start = performance.now();
    const evilHaystack = `${"a".repeat(1000)}!`;
    const evilNeedle = "(a+)+$";
    expect(countLiteralPhraseMatches(evilHaystack, evilNeedle, "en-US")).toBe(0);
    expect(performance.now() - start).toBeLessThan(50);
  });
});
