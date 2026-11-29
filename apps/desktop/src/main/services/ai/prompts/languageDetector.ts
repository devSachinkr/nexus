
import type {
  LanguageDetection,
  ResponseLanguage,
  TextScript,
} from "./types";

const HINGLISH_WORDS = new Set([
  "hai", "hain", "ho", "h", "tha", "thi", "the",
  "kya", "kyu", "kyun", "kaise", "kaisa",
  "mera", "meri", "mere", "tum", "aap",
  "mujhe", "hum", "bhai", "bro", "karna",
  "krna", "karo", "kru", "chahiye", "nahi",
  "ni", "acha", "accha", "aur", "lekin",
  "matlab", "batao", "samjhao", "bnao",
  "banao", "dekho", "isko", "usko",
]);

const HINDI_WORDS = new Set([
  "है", "हैं", "था", "थी", "थे", "क्या",
  "क्यों", "कैसे", "मेरा", "मेरी", "मुझे",
  "तुम", "आप", "हम", "नहीं", "और",
  "लेकिन", "बताओ", "समझाओ", "करना",
]);

function detectScript(text: string): TextScript {
  const latin = /[a-z]/i.test(text);
  const devanagari = /[\u0900-\u097F]/.test(text);

  if (latin && devanagari) return "mixed";
  if (devanagari) return "devanagari";
  if (latin) return "latin";

  return "other";
}

export function detectLanguage(text: string): LanguageDetection {
  const script = detectScript(text);

  if (!text.trim()) {
    return {
      language: "auto",
      script,
      confidence: 0,
      reason: "Empty input",
    };
  }

  if (script === "devanagari") {
    const words = text.split(/\s+/);
    const hindiMatches = words.filter((word) =>
      HINDI_WORDS.has(word.replace(/[^\u0900-\u097F]/g, "")),
    ).length;

    return {
      language: "hindi",
      script,
      confidence: Math.min(
        0.95,
        0.75 + hindiMatches * 0.03,
      ),
      reason: "Devanagari script detected",
    };
  }

  if (script === "latin") {
    const words = text
      .toLowerCase()
      .split(/[^a-z]+/)
      .filter(Boolean);

    const hinglishMatches = words.filter((word) =>
      HINGLISH_WORDS.has(word),
    ).length;

    const ratio = hinglishMatches / Math.max(words.length, 1);

    if (hinglishMatches >= 2 && ratio >= 0.08) {
      return {
        language: "hinglish",
        script,
        confidence: Math.min(0.95, 0.65 + ratio),
        reason: "Roman Hindi vocabulary detected",
      };
    }

    if (hinglishMatches >= 1 && words.length <= 8) {
      return {
        language: "hinglish",
        script,
        confidence: 0.65,
        reason: "Short Roman Hinglish input",
      };
    }

    return {
      language: "english",
      script,
      confidence: 0.75,
      reason: "Latin script without sufficient Hinglish indicators",
    };
  }

  return {
    language: "other",
    script,
    confidence: 0.3,
    reason: "Unable to confidently classify input",
  };
}

export function resolveResponseLanguage(
  detected: LanguageDetection,
  previousLanguage?: ResponseLanguage,
  explicitOverride?: ResponseLanguage,
): ResponseLanguage {
  if (explicitOverride && explicitOverride !== "auto") {
    return explicitOverride;
  }

  if (detected.confidence >= 0.6) {
    return detected.language;
  }

  if (previousLanguage && previousLanguage !== "auto") {
    return previousLanguage;
  }

  return "english";
}
