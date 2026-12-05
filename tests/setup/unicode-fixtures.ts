/**
 * Explicit named Unicode edge-case fixtures allow-listed in scripts/ci/invisible-allowlist.txt.
 * Every expected count is worked out by hand per LC-01 (NFC normalisation + code_points or utf8_bytes).
 */
export const UNICODE_FIXTURES = {
  // Single rocket emoji U+1F680: UTF-16 String.length = 2, code points = 1, UTF-8 bytes = 4.
  singleEmoji: {
    id: "UNI-EMOJI-01",
    text: "Flask 🚀",
    expectedCodePointsNfc: 7, // 'F','l','a','s','k',' ', U+1F680
    expectedUtf8BytesNfc: 10, // 6 ASCII bytes + 4 bytes for U+1F680
    utf16LengthTrap: 8,
  },
  // Decomposed 'e' (U+0065) + combining acute accent (U+0301): NFC composes to U+00E9 ('é').
  // Code points after NFC = 4 ('C','a','f','é'), UTF-8 bytes after NFC = 5 (3 ASCII + 2 bytes).
  decomposedAccent: {
    id: "UNI-NFC-02",
    text: "Cafe\u0301",
    expectedCodePointsNfc: 4,
    expectedUtf8BytesNfc: 5,
    rawUtf16Length: 5,
  },
  // Family emoji using explicit ZWJ (U+200D): U+1F469 + U+200D + U+1F4BB (woman technologist).
  // After NFC: 3 Unicode scalar values, 4 + 3 + 4 = 11 UTF-8 bytes.
  zwjSequence: {
    id: "UNI-ZWJ-03",
    text: "\u{1F469}\u200D\u{1F4BB}",
    expectedCodePointsNfc: 3,
    expectedUtf8BytesNfc: 11,
  },
  // Devanagari word "चाय" (chai): U+091A (3B) + U+093E (3B) + U+092F (3B) = 3 code points, 9 UTF-8 bytes.
  devanagari: {
    id: "UNI-DEVA-04",
    text: "\u091A\u093E\u092F",
    expectedCodePointsNfc: 3,
    expectedUtf8BytesNfc: 9,
  },
  // Em dash U+2014 (3 UTF-8 bytes) and smart quotes U+201C/U+201D (3 bytes each).
  multibytePunctuation: {
    id: "UNI-PUNCT-05",
    text: "“Steel”—Mug",
    expectedCodePointsNfc: 11, // 8 ASCII + 3 multi-byte punctuation
    expectedUtf8BytesNfc: 17, // 8 + 3*3
  },
  // Turkish dotted uppercase 'İ' (U+0130):
  // In tr-TR locale: 'İ'.toLocaleLowerCase('tr-TR') === 'i' (U+0069).
  // Dotless lowercase 'ı' (U+0131): 'I'.toLocaleLowerCase('tr-TR') === 'ı' (U+0131).
  turkishDottedI: {
    id: "UNI-TR-06",
    uppercase: "İSTANBUL",
    lowercaseTr: "istanbul",
    uppercaseDotless: "ISIK",
    lowercaseDotlessTr: "ısık",
  },
} as const;
