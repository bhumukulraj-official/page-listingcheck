import type { CountingRule } from "../foundations/env";
import { AppError } from "../foundations/errors";

export const LISTING_FIELDS = [
  "title",
  "bullet_1",
  "bullet_2",
  "bullet_3",
  "bullet_4",
  "bullet_5",
] as const;

export type ListingFieldKey = (typeof LISTING_FIELDS)[number];

export const FIELD_LABELS: Record<ListingFieldKey, string> = {
  title: "Title",
  bullet_1: "Bullet 1",
  bullet_2: "Bullet 2",
  bullet_3: "Bullet 3",
  bullet_4: "Bullet 4",
  bullet_5: "Bullet 5",
};

export interface EvaluatedFieldLimit {
  field: ListingFieldKey;
  count: number;
  limitValue: number;
  delta: number;
  status: "pass" | "over";
}

export interface ListingFieldTexts {
  title: string;
  bullets: readonly string[];
}

const utf8Encoder = new TextEncoder();

/**
 * LC-01: Counts characters after NFC normalisation. Never relies on UTF-16 String.length,
 * which splits astral characters (such as emoji) into surrogate pairs.
 * Uses TextEncoder so the exact same implementation runs in Node.js and browser bundles.
 */
export function countField(text: string, countingRule: CountingRule): number {
  const normalized = text.normalize("NFC");
  if (countingRule === "utf8_bytes") {
    return utf8Encoder.encode(normalized).length;
  }
  return Array.from(normalized).length;
}

export function extractFieldMap(listing: ListingFieldTexts): Record<ListingFieldKey, string> {
  if (listing.bullets.length !== 5) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Listing must have exactly 5 bullet slots before running a check.",
    );
  }
  return {
    title: listing.title,
    bullet_1: listing.bullets[0] ?? "",
    bullet_2: listing.bullets[1] ?? "",
    bullet_3: listing.bullets[2] ?? "",
    bullet_4: listing.bullets[3] ?? "",
    bullet_5: listing.bullets[4] ?? "",
  };
}

/**
 * F2 pure limit evaluator. Never guesses or falls back to invented Amazon limits:
 * if any required field rule is missing or <= 0, rejects with CONFIG_INCOMPLETE.
 */
export function evaluateFieldLimits(
  listing: ListingFieldTexts,
  rules: readonly { field: string; limitValue: number }[],
  countingRule: CountingRule,
): EvaluatedFieldLimit[] {
  const ruleMap = new Map<string, number>();
  for (const rule of rules) {
    ruleMap.set(rule.field, rule.limitValue);
  }

  const missingFields: string[] = [];
  for (const field of LISTING_FIELDS) {
    const val = ruleMap.get(field);
    if (val === undefined || !Number.isInteger(val) || val <= 0) {
      missingFields.push(field);
    }
  }

  if (missingFields.length > 0) {
    throw new AppError(
      "CONFIG_INCOMPLETE",
      `Stored limit set is incomplete; missing positive integer rules for: ${missingFields.join(", ")}.`,
    );
  }

  const fieldTexts = extractFieldMap(listing);
  return LISTING_FIELDS.map((field) => {
    const count = countField(fieldTexts[field], countingRule);
    const limitValue = ruleMap.get(field) as number;
    const delta = count - limitValue;
    return {
      field,
      count,
      limitValue,
      delta,
      status: count <= limitValue ? "pass" : "over",
    };
  });
}

export function formatLimitDisclaimer(params: {
  version: string;
  source: string;
  effectiveDateIso: string;
  countingRule: CountingRule;
}): string {
  const unitText =
    params.countingRule === "utf8_bytes"
      ? "UTF-8 bytes after NFC normalisation"
      : "Unicode code points after NFC normalisation";
  return `Checked against stored limit set ${params.version} (source: ${params.source}; effective ${params.effectiveDateIso.slice(0, 10)}; counting rule: ${unitText}). This is an internal pre-upload checklist only — it does not connect to Amazon and does not verify Amazon compliance, approval, or search ranking.`;
}
