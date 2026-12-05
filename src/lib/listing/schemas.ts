import { countField } from "../counting/engine";
import type { CountingRule } from "../foundations/env";
import type { FieldErrorDetail } from "../foundations/errors";
import { containsNullByte } from "../foundations/validation";

export const BULLET_SLOT_COUNT = 5;

// DG-07: Hard intake caps prevent oversized payloads without truncating user text.
// Stored LimitRule values (F2) evaluate whether saved fields are within or over target limits.
export const DEFAULT_INTAKE_BOUNDS = {
  titleMax: 500,
  bulletMax: 1000,
  keywordMaxCount: 100,
  keywordMaxLength: 100,
} as const;

export const DEFAULT_ASIN_PATTERN = "^[A-Z0-9]{10}$";
export const VERSION_LABEL_REGEX = /^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/;

export interface NormalizedKeywordEntry {
  value: string;
  normalizedValue: string;
  position: number;
}

export interface ValidatedListingInput {
  title: string;
  bullets: [string, string, string, string, string];
  keywords: NormalizedKeywordEntry[];
  asinLabel: string | null;
  limitSetVersion?: string;
  duplicateKeywordsMerged: number;
}

export interface ListingValidationOptions {
  countingRule?: CountingRule;
  keywordLocale?: string;
  asinPattern?: string;
  titleMax?: number;
  bulletMax?: number;
  keywordMaxCount?: number;
  keywordMaxLength?: number;
}

export type ValidationOutcome<T> =
  { ok: true; value: T } | { ok: false; fields: FieldErrorDetail[] };

export function normalizeKeywordText(raw: string, locale = "en-US"): string {
  return raw.normalize("NFC").replace(/\s+/g, " ").trim().toLocaleLowerCase(locale);
}

export function splitKeywordTextarea(rawText: string): string[] {
  return rawText
    .split(/\r?\n|,/)
    .map((entry) => entry.replace(/\s+/g, " ").trim())
    .filter((entry) => entry.length > 0);
}

export function validateListingInput(
  raw: unknown,
  options?: ListingValidationOptions,
): ValidationOutcome<ValidatedListingInput> {
  const countingRule: CountingRule = options?.countingRule ?? "code_points";
  const keywordLocale = options?.keywordLocale ?? "en-US";
  const asinPattern = options?.asinPattern ?? DEFAULT_ASIN_PATTERN;
  const titleMax = options?.titleMax ?? DEFAULT_INTAKE_BOUNDS.titleMax;
  const bulletMax = options?.bulletMax ?? DEFAULT_INTAKE_BOUNDS.bulletMax;
  const keywordMaxCount = options?.keywordMaxCount ?? DEFAULT_INTAKE_BOUNDS.keywordMaxCount;
  const keywordMaxLength = options?.keywordMaxLength ?? DEFAULT_INTAKE_BOUNDS.keywordMaxLength;
  const unitLabel = countingRule === "utf8_bytes" ? "UTF-8 bytes" : "characters";

  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return {
      ok: false,
      fields: [
        { field: "input", code: "INVALID_TYPE", message: "Listing payload must be an object." },
      ],
    };
  }

  const record = raw as Record<string, unknown>;
  const errors: FieldErrorDetail[] = [];

  // Title validation (never truncated; preserves user spacing except rejecting blank-only titles)
  let validatedTitle = "";
  if (typeof record.title !== "string") {
    errors.push({ field: "title", code: "INVALID_TYPE", message: "Title must be text." });
  } else if (containsNullByte(record.title)) {
    errors.push({
      field: "title",
      code: "NULL_BYTE",
      message: "Title contains an invalid null byte character.",
    });
  } else if (record.title.trim().length === 0) {
    errors.push({
      field: "title",
      code: "REQUIRED",
      message: "Enter a listing title before saving.",
    });
  } else {
    const titleCount = countField(record.title, countingRule);
    if (titleCount > titleMax) {
      errors.push({
        field: "title",
        code: "TOO_LONG",
        message: `Title is ${titleCount} ${unitLabel}; shorten to at most ${titleMax} ${unitLabel} (input is never truncated).`,
      });
    } else {
      validatedTitle = record.title;
    }
  }

  // Exactly five bullet slots (empty bullets allowed; count zero in F2)
  const validatedBullets: string[] = [];
  if (!Array.isArray(record.bullets)) {
    errors.push({
      field: "bullets",
      code: "INVALID_TYPE",
      message: "Provide exactly 5 bullet slots.",
    });
  } else if (record.bullets.length !== BULLET_SLOT_COUNT) {
    errors.push({
      field: "bullets",
      code: "INVALID_SLOT_COUNT",
      message: `Provide exactly ${BULLET_SLOT_COUNT} bullet slots (received ${record.bullets.length}).`,
    });
  } else {
    for (let index = 0; index < BULLET_SLOT_COUNT; index += 1) {
      const slot = record.bullets[index];
      const fieldName = `bullet_${index + 1}`;
      const label = `Bullet ${index + 1}`;
      if (typeof slot !== "string") {
        errors.push({
          field: fieldName,
          code: "INVALID_TYPE",
          message: `${label} must be text.`,
        });
      } else if (containsNullByte(slot)) {
        errors.push({
          field: fieldName,
          code: "NULL_BYTE",
          message: `${label} contains an invalid null byte character.`,
        });
      } else {
        const slotCount = countField(slot, countingRule);
        if (slotCount > bulletMax) {
          errors.push({
            field: fieldName,
            code: "TOO_LONG",
            message: `${label} is ${slotCount} ${unitLabel}; shorten to at most ${bulletMax} ${unitLabel} (input is never truncated).`,
          });
        } else {
          validatedBullets.push(slot);
        }
      }
    }
  }

  // Keywords validation (array of strings; duplicates merged per LC-02, over-count rejected)
  const validatedKeywords: NormalizedKeywordEntry[] = [];
  let duplicateKeywordsMerged = 0;
  if (record.keywords !== undefined) {
    if (!Array.isArray(record.keywords)) {
      errors.push({
        field: "keywords",
        code: "INVALID_TYPE",
        message: "Keywords must be a list of strings.",
      });
    } else {
      const nonEmptyRaw: string[] = [];
      for (let index = 0; index < record.keywords.length; index += 1) {
        const entry = record.keywords[index];
        if (typeof entry !== "string") {
          errors.push({
            field: "keywords",
            code: "INVALID_TYPE",
            message: `Keyword entry ${index + 1} must be text.`,
          });
          continue;
        }
        if (containsNullByte(entry)) {
          errors.push({
            field: "keywords",
            code: "NULL_BYTE",
            message: `Keyword entry ${index + 1} contains an invalid null byte character.`,
          });
          continue;
        }
        const collapsed = entry.normalize("NFC").replace(/\s+/g, " ").trim();
        if (collapsed.length === 0) {
          continue;
        }
        const kwLen = Array.from(collapsed).length;
        if (kwLen > keywordMaxLength) {
          errors.push({
            field: "keywords",
            code: "KEYWORD_TOO_LONG",
            message: `Keyword entry ${index + 1} is ${kwLen} characters; shorten to at most ${keywordMaxLength} characters.`,
          });
          continue;
        }
        nonEmptyRaw.push(collapsed);
      }

      if (nonEmptyRaw.length > keywordMaxCount) {
        errors.push({
          field: "keywords",
          code: "TOO_MANY_KEYWORDS",
          message: `Provided ${nonEmptyRaw.length} keywords; reduce to at most ${keywordMaxCount} keywords (none are silently dropped).`,
        });
      } else {
        const seen = new Set<string>();
        for (const rawValue of nonEmptyRaw) {
          const normalizedValue = normalizeKeywordText(rawValue, keywordLocale);
          if (seen.has(normalizedValue)) {
            duplicateKeywordsMerged += 1;
            continue;
          }
          seen.add(normalizedValue);
          validatedKeywords.push({
            value: rawValue,
            normalizedValue,
            position: validatedKeywords.length,
          });
        }
      }
    }
  }

  // Optional ASIN label (LC-03: label-only pattern validation, never looked up against Amazon)
  let validatedAsin: string | null = null;
  if (record.asinLabel !== undefined && record.asinLabel !== null) {
    if (typeof record.asinLabel !== "string") {
      errors.push({
        field: "asinLabel",
        code: "INVALID_TYPE",
        message: "ASIN label must be text.",
      });
    } else if (containsNullByte(record.asinLabel)) {
      errors.push({
        field: "asinLabel",
        code: "NULL_BYTE",
        message: "ASIN label contains an invalid null byte character.",
      });
    } else {
      const trimmedUpper = record.asinLabel.trim().toUpperCase();
      if (trimmedUpper.length > 0) {
        const regex = new RegExp(asinPattern);
        if (!regex.test(trimmedUpper)) {
          errors.push({
            field: "asinLabel",
            code: "INVALID_ASIN_LABEL",
            message:
              "ASIN label must be 10 uppercase letters or digits (e.g. SYNTH00001). Stored as a label only; never looked up.",
          });
        } else {
          validatedAsin = trimmedUpper;
        }
      }
    }
  }

  // Optional limitSetVersion
  let validatedVersion: string | undefined;
  if (record.limitSetVersion !== undefined && record.limitSetVersion !== null) {
    if (typeof record.limitSetVersion !== "string") {
      errors.push({
        field: "limitSetVersion",
        code: "INVALID_TYPE",
        message: "Limit-set version must be text.",
      });
    } else {
      const trimmed = record.limitSetVersion.trim();
      if (trimmed.length > 0) {
        if (!VERSION_LABEL_REGEX.test(trimmed)) {
          errors.push({
            field: "limitSetVersion",
            code: "INVALID_VERSION",
            message: "Limit-set version format is invalid.",
          });
        } else {
          validatedVersion = trimmed;
        }
      }
    }
  }

  if (errors.length > 0) {
    return { ok: false, fields: errors };
  }

  return {
    ok: true,
    value: {
      title: validatedTitle,
      bullets: validatedBullets as [string, string, string, string, string],
      keywords: validatedKeywords,
      asinLabel: validatedAsin,
      limitSetVersion: validatedVersion,
      duplicateKeywordsMerged,
    },
  };
}
