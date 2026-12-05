import { describe, expect, it } from "vitest";
import {
  buildChecklist,
  escapeSpreadsheetCell,
  formatCsvCell,
  getSafeDownloadFilename,
  serializeChecklistCsv,
  serializeChecklistJson,
} from "@/lib/export/formatter";

const FIXED_DATE = new Date("2026-12-04T09:30:00.000Z"); // 2026-12-04T15:00:00.000+05:30 IST

function makeSampleChecklist(overrides?: Partial<Parameters<typeof buildChecklist>[0]>) {
  return buildChecklist({
    exportNumber: "EXP-2026-0001",
    exportId: "idem_exp_0001",
    listingId: "chk_synth_0001",
    checkRunId: "run_synth_0001",
    listingVersion: 1,
    asinLabel: "SYNTH00001",
    titleSnapshot: "Synthetic Flask 750ml",
    bulletsSnapshot: ["Bullet 1 copy", "Bullet 2 copy", "", "Bullet 4 copy", "Bullet 5 copy"],
    limitSetVersion: "SYNTH-2026.1",
    limitSource: "Synthetic Client Spec",
    limitSourceUrl: "https://example.invalid/spec",
    limitEffectiveDate: new Date("2026-12-01T00:00:00.000Z"),
    countingRule: "code_points",
    keywordLocale: "en-US",
    exportedAt: FIXED_DATE,
    fieldResults: [
      { field: "title", count: 21, limitValue: 120, status: "pass" },
      { field: "bullet_1", count: 13, limitValue: 200, status: "pass" },
      { field: "bullet_2", count: 13, limitValue: 200, status: "pass" },
      { field: "bullet_3", count: 0, limitValue: 200, status: "pass" },
      { field: "bullet_4", count: 13, limitValue: 200, status: "pass" },
      { field: "bullet_5", count: 13, limitValue: 200, status: "pass" },
    ],
    keywordResults: [
      {
        keywordValue: "flask",
        normalizedValue: "flask",
        status: "present",
        matchedField: "title",
        matchedFields: ["title"],
        perFieldCounts: { title: 1 },
        matchCount: 1,
      },
      {
        keywordValue: "titanium",
        normalizedValue: "titanium",
        status: "missing",
        matchedField: null,
        matchedFields: [],
        perFieldCounts: {},
        matchCount: 0,
      },
    ],
    ...overrides,
  });
}

describe("Stage 23 F4 checklist export formatter & formula escaping", () => {
  it("LC-X-RET / LC-F4-F: neutralises every hostile spreadsheet formula trigger including after leading spaces", () => {
    const hostileInputs = [
      "=1+1",
      "=CMD|' /C calc'!A0",
      "+cmd|'/C notepad'!A0",
      "-2+3",
      "@SUM(1+1)*cmd",
      "\t=1+1",
      "\r=1+1",
      '   =HYPERLINK("https://evil.invalid")',
      "  +1234",
      " -100",
      " @IMPORTXML()",
    ];

    for (const payload of hostileInputs) {
      const escaped = escapeSpreadsheetCell(payload);
      expect(
        escaped.startsWith("'"),
        `Expected leading apostrophe for ${JSON.stringify(payload)}`,
      ).toBe(true);
      expect(escaped.slice(1)).toBe(payload);
    }

    // Benign strings stay untouched.
    expect(escapeSpreadsheetCell("Synthetic Flask 750ml")).toBe("Synthetic Flask 750ml");
    expect(escapeSpreadsheetCell("100% cotton")).toBe("100% cotton");
    expect(escapeSpreadsheetCell("")).toBe("");
    expect(formatCsvCell('Hello, "World"')).toBe('"Hello, ""World"""');
  });

  it("LC-F4-P: builds canonical JSON and RFC 4180 CSV with hand-checked UTC/IST timestamps, ASIN label, field counts, keyword status, and disclaimer", () => {
    const checklist = makeSampleChecklist();
    const jsonText = serializeChecklistJson(checklist).toString("utf8");
    const parsed = JSON.parse(jsonText);

    expect(parsed.exportNumber).toBe("EXP-2026-0001");
    expect(parsed.generatedAtUtc).toBe("2026-12-04T09:30:00.000Z");
    expect(parsed.generatedAtIst).toBe("2026-12-04T15:00:00+05:30");
    expect(parsed.asinLabel).toBe("SYNTH00001");
    expect(parsed.limitSet.version).toBe("SYNTH-2026.1");
    expect(parsed.limitSet.source).toBe("Synthetic Client Spec");
    expect(parsed.limitSet.effectiveDate).toBe("2026-12-01");
    expect(parsed.disclaimer).toContain("does not verify Amazon compliance");
    expect(parsed.disclaimer).not.toMatch(/\bapproved by Amazon\b/i);
    expect(parsed.keywords[0]).toMatchObject({
      keyword: "flask",
      status: "present",
      statusLabel: "Present",
      matchedField: "title",
      matchCount: 1,
    });
    expect(parsed.keywords[1]).toMatchObject({
      keyword: "titanium",
      status: "missing",
      statusLabel: "Keyword not found",
      matchedField: null,
      matchCount: 0,
    });

    const csvText = serializeChecklistCsv(checklist).toString("utf8");
    const lines = csvText.split("\r\n").filter((l) => l.length > 0);
    expect(lines[0]).toBe(
      "section,item,value_or_count,limit_value,delta,status,matched_field,details_or_snapshot",
    );
    expect(csvText).toContain("meta,export_number,EXP-2026-0001");
    expect(csvText).toContain("meta,generated_at_ist,2026-12-04T15:00:00+05:30");
    expect(csvText).toContain("field_check,title,21,120,-99,OK,Title,Synthetic Flask 750ml");
    expect(csvText).toContain("keyword_check,flask,1,,,Present,title,title:1");
    expect(csvText).toContain("keyword_check,titanium,0,,,Keyword not found,,");
  });

  it("LC-F4-F: escapes hostile formula strings placed in title, bullet, keyword, and source citation cells", () => {
    const checklist = makeSampleChecklist({
      titleSnapshot: "=CMD|' /C calc'!A0",
      bulletsSnapshot: ["+SUM(A1:A5)", "-100*2", "@WEBSERVICE()", "\tTAB", "  =SPACED"],
      limitSource: "=EVIL_SOURCE()",
      keywordResults: [
        {
          keywordValue: "=HYPERLINK(1,2)",
          normalizedValue: "=hyperlink(1,2)",
          status: "missing",
          matchedField: null,
          matchedFields: [],
          perFieldCounts: {},
          matchCount: 0,
        },
      ],
    });
    const csv = serializeChecklistCsv(checklist).toString("utf8");
    expect(csv).toContain("'=CMD|' /C calc'!A0");
    expect(csv).toContain("'+SUM(A1:A5)");
    expect(csv).toContain("'-100*2");
    expect(csv).toContain("'@WEBSERVICE()");
    expect(csv).toContain('"\'\tTAB"');
    expect(csv).toContain('"\'  =SPACED"');
    expect(csv).toContain("'=EVIL_SOURCE()");
    expect(csv).toContain('"\'=HYPERLINK(1,2)"');
  });

  it("generates safe non-guessable download filenames free of listing text", () => {
    expect(getSafeDownloadFilename("EXP-2026-0007", "csv")).toBe("listingcheck-EXP-2026-0007.csv");
    expect(getSafeDownloadFilename("EXP-2026-0007", "json")).toBe(
      "listingcheck-EXP-2026-0007.json",
    );
  });
});
