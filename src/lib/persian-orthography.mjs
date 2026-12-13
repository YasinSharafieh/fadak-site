/**
 * Normalize Persian text for display in the daily-hadith feature.
 * Apply only to Persian translations and Persian attributions, never to a canonical Arabic quote.
 * @param {string} value
 * @returns {string}
 */
export function normalizePersianOrthography(value) {
  return String(value ?? "")
    .normalize("NFC")
    // Hadithlib sometimes uses RLM as a visual stand-in for a half-space inside Persian words.
    .replace(/(\p{Script=Arabic})\u200f(?=\p{Script=Arabic})/gu, "$1\u200c")
    .replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/[\u064a\u0649]/g, "ی")
    .replace(/\u0643/g, "ک")
    .replace(/\u0640/g, "")
    // Persian display text normally omits Arabic vowel marks; keep source Arabic quotes separate.
    .replace(/[\u064b-\u065f\u0670]/g, "")
    .replace(/\u200d/g, "\u200c")
    .replace(/[\u200b\u2060]/g, "")
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/[\t\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\u200c+/g, "\u200c")
    .replace(/\s*\u200c\s*/g, "\u200c")
    .replace(/,/g, "،")
    .replace(/;/g, "؛")
    .replace(/\?/g, "؟")
    // Persian suffixes and verb prefixes take a half-space.
    .replace(/(^|[\s(])(ن?می)\s+(?=\p{Script=Arabic})/gu, "$1$2\u200c")
    .replace(/(\p{Script=Arabic})\s+(ها(?:ی(?:ی|شان|مان|تان|ش)?|شان|مان|تان|ش)?)(?=$|[\s،؛؟!.)])/gu, "$1\u200c$2")
    .replace(/(\p{Script=Arabic})\s+(ترین|تر)(?=$|[\s،؛؟!.)])/gu, "$1\u200c$2")
    .replace(/(علیه|علیها|علیهم|علیکم)\s+السلام/gu, "$1\u200cالسلام")
    // No space before punctuation; use one space after it when another word follows.
    .replace(/\s+([،؛؟!:.])/g, "$1")
    .replace(/([،؛؟!:.])(?=[\p{L}\p{N}])/gu, "$1 ")
    .replace(/ {2,}/g, " ")
    .trim();
}
