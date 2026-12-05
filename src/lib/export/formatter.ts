import { createHash } from "node:crypto";
import {
  FIELD_LABELS,
  formatLimitDisclaimer,
  LISTING_FIELDS,
  type ListingFieldKey,
} from "../counting/engine";
import type { CountingRule } from "../foundations/env";
import { formatIstIso } from "../foundations/time";
import { KEYWORD_STATUS_LABELS, type KeywordMatchStatus } from "../matching/engine";

export type ExportFormat = "csv" | "json";

export const APPROVED_EXPORT_FORMATS: readonly ExportFormat[] = ["csv", "json"] as const;

export interface ChecklistFieldInput {
  field: string;
  count: number;
  limitValue: number;
  status: string;
}

export interface ChecklistKeywordInput {
  keywordValue: string;
  normalizedValue: string;
  status: string;
  matchedField: string | null;
  matchedFields: string[];
  perFieldCounts: Record<string, number>;
  matchCount: number;
}

export interface BuildChecklistInput {
  exportNumber: string;
  exportId: string;
  listingId: string;
  checkRunId: string;
  listingVersion: number;
  asinLabel: string | null;
  titleSnapshot: string;
  bulletsSnapshot: readonly string[];
  limitSetVersion: string;
  limitSource: string;
  limitSourceUrl: string | null;
  limitEffectiveDate: Date;
  countingRule: CountingRule;
  keywordLocale: string;
  exportedAt: Date;
  fieldResults: readonly ChecklistFieldInput[];
  keywordResults: readonly ChecklistKeywordInput[];
}

export interface CanonicalChecklist {
  schemaVersion: "1.0";
  exportNumber: string;
  exportId: string;
  listingId: string;
  checkRunId: string;
  listingVersion: number;
  asinLabel: string | null;
  asinNote: string;
  generatedAtUtc: string;
  generatedAtIst: string;
  limitSet: {
    version: string;
    source: string;
    sourceUrl: string | null;
    effectiveDate: string;
    countingRule: CountingRule;
  };
  keywordLocale: string;
  disclaimer: string;
  keywordDisclaimer: string;
  summary: {
    fieldsTotal: number;
    fieldsPass: number;
    fieldsOver: number;
    keywordsTotal: number;
    keywordsPresent: number;
    keywordsMissing: number;
  };
  fields: {
    field: ListingFieldKey;
    label: string;
    count: number;
    limitValue: number;
    delta: number;
    status: "pass" | "over";
    statusLabel: "OK" | "Over limit";
    textSnapshot: string;
  }[];
  keywords: {
    keyword: string;
    normalizedValue: string;
    status: KeywordMatchStatus;
    statusLabel: string;
    matchedField: string | null;
    matchedFieldLabel: string | null;
    matchedFields: string[];
    perFieldCounts: Record<string, number>;
    matchCount: number;
  }[];
}

// OWASP CSV / Spreadsheet Formula Injection trigger characters.
const FORMULA_TRIGGER_CHAR = /^[=+\-@\t\r]/;

/**
 * LC-04 / LC-X-RET: Neutralises spreadsheet formula injection for EVERY cell that can hold
 * operator-supplied or free-form text.
 * Checks both position 0 and the first character after leading spaces so " =CMD()" is also escaped.
 */
export function escapeSpreadsheetCell(value: string): string {
  if (value.length === 0) return "";
  const trimmedLeadingSpaces = value.replace(/^ +/, "");
  if (FORMULA_TRIGGER_CHAR.test(value) || FORMULA_TRIGGER_CHAR.test(trimmedLeadingSpaces)) {
    return `'${value}`;
  }
  return value;
}

/**
 * RFC 4180 CSV field serializer with mandatory formula neutralisation when `neutralizeFormula` is true.
 */
export function formatCsvCell(
  raw: string | number | null | undefined,
  neutralizeFormula = true,
): string {
  if (raw === null || raw === undefined) return "";
  const str = String(raw);
  const safe = neutralizeFormula ? escapeSpreadsheetCell(str) : str;
  const needsQuotes =
    safe.includes(",") ||
    safe.includes('"') ||
    safe.includes("\n") ||
    safe.includes("\r") ||
    safe.includes("\t") ||
    safe.startsWith(" ") ||
    safe.endsWith(" ") ||
    str.startsWith(" ") ||
    str.endsWith(" ");
  if (!needsQuotes) return safe;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildChecklist(input: BuildChecklistInput): CanonicalChecklist {
  const effectiveDateIso = input.limitEffectiveDate.toISOString();
  const disclaimer = formatLimitDisclaimer({
    version: input.limitSetVersion,
    source: input.limitSource,
    effectiveDateIso,
    countingRule: input.countingRule,
  });

  const textByField: Record<ListingFieldKey, string> = {
    title: input.titleSnapshot,
    bullet_1: input.bulletsSnapshot[0] ?? "",
    bullet_2: input.bulletsSnapshot[1] ?? "",
    bullet_3: input.bulletsSnapshot[2] ?? "",
    bullet_4: input.bulletsSnapshot[3] ?? "",
    bullet_5: input.bulletsSnapshot[4] ?? "",
  };

  const resultByField = new Map(input.fieldResults.map((row) => [row.field, row]));
  const fields = LISTING_FIELDS.map((fieldKey) => {
    const row = resultByField.get(fieldKey);
    const count = row?.count ?? 0;
    const limitValue = row?.limitValue ?? 0;
    const delta = count - limitValue;
    const status: "pass" | "over" = row?.status === "over" ? "over" : "pass";
    return {
      field: fieldKey,
      label: FIELD_LABELS[fieldKey],
      count,
      limitValue,
      delta,
      status,
      statusLabel: status === "over" ? ("Over limit" as const) : ("OK" as const),
      textSnapshot: textByField[fieldKey],
    };
  });

  const keywords = [...input.keywordResults]
    .sort((a, b) => a.normalizedValue.localeCompare(b.normalizedValue))
    .map((kw) => {
      const status: KeywordMatchStatus = kw.status === "present" ? "present" : "missing";
      const orderedPerField: Record<string, number> = {};
      for (const f of LISTING_FIELDS) {
        if (typeof kw.perFieldCounts[f] === "number" && kw.perFieldCounts[f] > 0) {
          orderedPerField[f] = kw.perFieldCounts[f];
        }
      }
      return {
        keyword: kw.keywordValue,
        normalizedValue: kw.normalizedValue,
        status,
        statusLabel: KEYWORD_STATUS_LABELS[status],
        matchedField: kw.matchedField,
        matchedFieldLabel: kw.matchedField
          ? (FIELD_LABELS[kw.matchedField as ListingFieldKey] ?? kw.matchedField)
          : null,
        matchedFields: [...kw.matchedFields],
        perFieldCounts: orderedPerField,
        matchCount: kw.matchCount,
      };
    });

  const fieldsOver = fields.filter((f) => f.status === "over").length;
  const keywordsPresent = keywords.filter((k) => k.status === "present").length;

  return {
    schemaVersion: "1.0",
    exportNumber: input.exportNumber,
    exportId: input.exportId,
    listingId: input.listingId,
    checkRunId: input.checkRunId,
    listingVersion: input.listingVersion,
    asinLabel: input.asinLabel,
    asinNote: "Reference label only; never looked up against Amazon.",
    generatedAtUtc: input.exportedAt.toISOString(),
    generatedAtIst: formatIstIso(input.exportedAt),
    limitSet: {
      version: input.limitSetVersion,
      source: input.limitSource,
      sourceUrl: input.limitSourceUrl,
      effectiveDate: effectiveDateIso.slice(0, 10),
      countingRule: input.countingRule,
    },
    keywordLocale: input.keywordLocale,
    disclaimer,
    keywordDisclaimer:
      "Literal case-insensitive whole-phrase matching only. No stemming, plurals, synonyms, translation, or search-ranking guarantee.",
    summary: {
      fieldsTotal: fields.length,
      fieldsPass: fields.length - fieldsOver,
      fieldsOver,
      keywordsTotal: keywords.length,
      keywordsPresent,
      keywordsMissing: keywords.length - keywordsPresent,
    },
    fields,
    keywords,
  };
}

const CSV_HEADER = [
  "section",
  "item",
  "value_or_count",
  "limit_value",
  "delta",
  "status",
  "matched_field",
  "details_or_snapshot",
] as const;

export function serializeChecklistCsv(checklist: CanonicalChecklist): Buffer {
  const rows: string[][] = [[...CSV_HEADER]];

  const pushMeta = (item: string, value: string, details = "") => {
    rows.push([
      "meta",
      item,
      formatCsvCell(value, true),
      "",
      "",
      "",
      "",
      formatCsvCell(details, true),
    ]);
  };

  pushMeta("schema_version", checklist.schemaVersion);
  pushMeta("export_number", checklist.exportNumber);
  pushMeta("export_id", checklist.exportId);
  pushMeta("listing_id", checklist.listingId);
  pushMeta("check_run_id", checklist.checkRunId);
  pushMeta("listing_version", String(checklist.listingVersion));
  pushMeta("asin_label", checklist.asinLabel ?? "", checklist.asinNote);
  pushMeta("generated_at_utc", checklist.generatedAtUtc);
  pushMeta("generated_at_ist", checklist.generatedAtIst);
  pushMeta("limit_set_version", checklist.limitSet.version);
  pushMeta("limit_source", checklist.limitSet.source);
  pushMeta("limit_source_url", checklist.limitSet.sourceUrl ?? "", "Display only; never fetched");
  pushMeta("limit_effective_date", checklist.limitSet.effectiveDate);
  pushMeta("counting_rule", checklist.limitSet.countingRule);
  pushMeta("keyword_locale", checklist.keywordLocale);
  pushMeta("disclaimer", checklist.disclaimer);
  pushMeta("keyword_disclaimer", checklist.keywordDisclaimer);

  for (const field of checklist.fields) {
    rows.push([
      "field_check",
      formatCsvCell(field.field, false),
      String(field.count),
      String(field.limitValue),
      // Numeric delta can be negative; quote/leave raw signed integer only in numeric column?
      // Neutralise string delta display cleanly so Excel never treats "-20" or "+5" as formula text.
      formatCsvCell(field.delta > 0 ? `+${field.delta}` : String(field.delta), false),
      formatCsvCell(field.statusLabel, false),
      formatCsvCell(field.label, false),
      formatCsvCell(field.textSnapshot, true),
    ]);
  }

  for (const kw of checklist.keywords) {
    const breakdown = kw.matchedFields.map((f) => `${f}:${kw.perFieldCounts[f] ?? 0}`).join("; ");
    rows.push([
      "keyword_check",
      formatCsvCell(kw.keyword, true),
      String(kw.matchCount),
      "",
      "",
      formatCsvCell(kw.statusLabel, false),
      formatCsvCell(kw.matchedField ?? "", false),
      formatCsvCell(breakdown, true),
    ]);
  }

  const content = `${rows.map((cols) => cols.join(",")).join("\r\n")}\r\n`;
  return Buffer.from(content, "utf8");
}

export function serializeChecklistJson(checklist: CanonicalChecklist): Buffer {
  return Buffer.from(`${JSON.stringify(checklist, null, 2)}\n`, "utf8");
}

export function computeSha256Hex(buffer: Buffer): string {
  return createHash("sha256").update(buffer).digest("hex");
}

export function getExportContentType(format: ExportFormat): string {
  return format === "csv" ? "text/csv; charset=utf-8" : "application/json; charset=utf-8";
}

export function getSafeDownloadFilename(exportNumber: string, format: ExportFormat): string {
  const safeNum = exportNumber.replace(/[^A-Za-z0-9_-]/g, "");
  return `listingcheck-${safeNum}.${format}`;
}
