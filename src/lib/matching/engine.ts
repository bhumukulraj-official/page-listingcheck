import {
  extractFieldMap,
  LISTING_FIELDS,
  type ListingFieldKey,
  type ListingFieldTexts,
} from "../counting/engine";

export const KEYWORD_STATUS_LABELS = {
  present: "Present",
  missing: "Keyword not found",
} as const;

export type KeywordMatchStatus = keyof typeof KEYWORD_STATUS_LABELS;

export interface KeywordToCheck {
  id: string | null;
  value: string;
  normalizedValue?: string;
}

export interface EvaluatedKeywordMatch {
  keywordId: string | null;
  keywordValue: string;
  normalizedValue: string;
  status: KeywordMatchStatus;
  matchedField: ListingFieldKey | null;
  matchedFields: ListingFieldKey[];
  perFieldCounts: Record<string, number>;
  matchCount: number;
}

// Constant single-character Unicode word classifier (letters, numbers, underscore).
// Never compiles user-supplied regexes -> immune to ReDoS and regex metacharacter traps.
const UNICODE_WORD_CHAR = /[\p{L}\p{N}_]/u;

export function normalizeTextForMatch(text: string, locale = "en-US"): string {
  return text.normalize("NFC").replace(/\s+/g, " ").trim().toLocaleLowerCase(locale);
}

function getBoundaryChar(
  haystack: string,
  index: number,
  direction: "before" | "after",
): string | null {
  if (direction === "before") {
    if (index <= 0) return null;
    const codePoint = haystack.codePointAt(index - 1);
    if (codePoint === undefined) return null;
    // If low surrogate, back up one UTF-16 unit to read full astral code point.
    if (codePoint >= 0xdc00 && codePoint <= 0xdfff && index >= 2) {
      const full = haystack.codePointAt(index - 2);
      return full !== undefined ? String.fromCodePoint(full) : null;
    }
    return String.fromCodePoint(codePoint);
  }
  if (index >= haystack.length) return null;
  const codePoint = haystack.codePointAt(index);
  return codePoint !== undefined ? String.fromCodePoint(codePoint) : null;
}

function firstCodePoint(value: string): string | null {
  const cp = value.codePointAt(0);
  return cp !== undefined ? String.fromCodePoint(cp) : null;
}

function lastCodePoint(value: string): string | null {
  return getBoundaryChar(value, value.length, "before");
}

/**
 * LC-02: Pure literal case-insensitive whole-phrase / token matcher.
 * - Normalises both field and keyword with NFC + collapsed whitespace + locale lowercase.
 * - Zero stemming, zero synonym lookup, zero translation, zero fuzzy search, zero dynamic RegExp.
 * - Enforces whole-token boundary when a keyword begins/ends with a Unicode word character so
 *   "cap" does not match "capacity" or "caps", while punctuation/symbol keywords (e.g. "c++", "100%")
 *   match literally without false rejections.
 */
export function countLiteralPhraseMatches(
  fieldText: string,
  normalizedKeyword: string,
  locale = "en-US",
): number {
  if (normalizedKeyword.length === 0) return 0;
  const haystack = normalizeTextForMatch(fieldText, locale);
  if (haystack.length < normalizedKeyword.length) return 0;

  const firstChar = firstCodePoint(normalizedKeyword);
  const lastChar = lastCodePoint(normalizedKeyword);
  const checkStartBoundary = firstChar !== null && UNICODE_WORD_CHAR.test(firstChar);
  const checkEndBoundary = lastChar !== null && UNICODE_WORD_CHAR.test(lastChar);

  let count = 0;
  let cursor = 0;

  while (cursor <= haystack.length - normalizedKeyword.length) {
    const foundIndex = haystack.indexOf(normalizedKeyword, cursor);
    if (foundIndex === -1) break;

    const endIndex = foundIndex + normalizedKeyword.length;
    const beforeChar = checkStartBoundary ? getBoundaryChar(haystack, foundIndex, "before") : null;
    const afterChar = checkEndBoundary ? getBoundaryChar(haystack, endIndex, "after") : null;

    const startOk =
      !checkStartBoundary || beforeChar === null || !UNICODE_WORD_CHAR.test(beforeChar);
    const endOk = !checkEndBoundary || afterChar === null || !UNICODE_WORD_CHAR.test(afterChar);

    if (startOk && endOk) {
      count += 1;
      cursor = endIndex; // non-overlapping occurrence count
    } else {
      cursor = foundIndex + 1;
    }
  }

  return count;
}

/**
 * F3 batch evaluator across title and exactly 5 bullet slots in canonical order.
 * Returns one row per unique normalised keyword (preserving first entered raw string).
 */
export function evaluateKeywords(
  listing: ListingFieldTexts,
  keywords: readonly KeywordToCheck[],
  locale = "en-US",
): EvaluatedKeywordMatch[] {
  if (keywords.length === 0) return [];
  const fieldMap = extractFieldMap(listing);
  const seen = new Set<string>();
  const results: EvaluatedKeywordMatch[] = [];

  for (const kw of keywords) {
    const normalizedValue = normalizeTextForMatch(kw.normalizedValue ?? kw.value, locale);
    if (normalizedValue.length === 0 || seen.has(normalizedValue)) {
      continue;
    }
    seen.add(normalizedValue);

    const matchedFields: ListingFieldKey[] = [];
    const perFieldCounts: Record<string, number> = {};
    let totalMatches = 0;

    for (const field of LISTING_FIELDS) {
      const hits = countLiteralPhraseMatches(fieldMap[field], normalizedValue, locale);
      if (hits > 0) {
        matchedFields.push(field);
        perFieldCounts[field] = hits;
        totalMatches += hits;
      }
    }

    results.push({
      keywordId: kw.id,
      keywordValue: kw.value.normalize("NFC").replace(/\s+/g, " ").trim(),
      normalizedValue,
      status: totalMatches > 0 ? "present" : "missing",
      matchedField: matchedFields[0] ?? null,
      matchedFields,
      perFieldCounts,
      matchCount: totalMatches,
    });
  }

  return results;
}
