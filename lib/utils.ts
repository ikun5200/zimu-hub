import crypto from "crypto";

export function normalizeText(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/[\u3000\s]+/g, " ")
    .replace(/[·・:：\-–—_/\\]+/g, " ")
    .trim()
    .toLowerCase();
}

export function normalizeTitle(value: string): string {
  return normalizeText(value)
    .replace(/[\[\](){}（）【】「」《》"'“”‘’.,!?！？。，、]/g, "")
    .replace(/\b(19|20)\d{2}\b/g, "")
    .replace(/\b(s\d{1,2}e\d{1,3})\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function sanitizeFilename(name: string): string {
  return (
    name
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 180) || "subtitle"
  );
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return "—";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i++;
  }
  return `${value.toFixed(value >= 10 || i === 0 ? 0 : 1)} ${units[i]}`;
}

export function formatMs(ms?: number): string {
  if (ms === undefined) return "—";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export function hashKey(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  label = "operation"
): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function truncate(value: string, max = 120): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1)}…`;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const CHINESE_CODES = new Set([
  "zh",
  "zh-cn",
  "zh-tw",
  "zh-hk",
  "zh-hans",
  "zh-hant",
  "zh_cn",
  "zh_tw",
  "chi",
  "zho",
  "chs",
  "cht",
  "cn",
  "tw",
  "hk",
  "chinese",
  "中文",
  "简体",
  "繁体",
  "簡體",
  "繁體",
]);

const BILINGUAL_HINTS = ["双语", "雙語", "中英", "简英", "繁英", "zh-en", "zh_en", "bilingual", "chs&eng", "cht&eng"];

export function normalizeLanguage(code: string | undefined | null): string {
  if (!code) return "unknown";
  const raw = String(code).trim().toLowerCase().replace(/_/g, "-");
  if (BILINGUAL_HINTS.some((hint) => raw.includes(hint))) return "zh-en";
  if (CHINESE_CODES.has(raw)) {
    if (raw.includes("tw") || raw.includes("hant") || raw === "cht") return "zh-tw";
    return "zh-cn";
  }
  if (["eng", "english"].includes(raw)) return "en";
  if (["jpn", "japanese", "jp"].includes(raw)) return "ja";
  if (["kor", "korean", "kr"].includes(raw)) return "ko";
  if (["spa", "spanish", "es"].includes(raw)) return "es";
  if (["fra", "fre", "french", "fr"].includes(raw)) return "fr";
  if (["deu", "ger", "german", "de"].includes(raw)) return "de";
  if (["rus", "russian", "ru"].includes(raw)) return "ru";
  if (["por", "portuguese", "pt", "pt-br"].includes(raw)) return "pt";
  if (["ita", "italian", "it"].includes(raw)) return "it";
  if (["ara", "arabic", "ar"].includes(raw)) return "ar";
  if (["tha", "thai", "th"].includes(raw)) return "th";
  if (["vie", "vietnamese", "vi"].includes(raw)) return "vi";
  return raw;
}

export function languageLabel(code: string): string {
  const map: Record<string, string> = {
    "zh-en": "中英双语",
    "zh-cn": "简体中文",
    "zh-tw": "繁体中文",
    en: "English",
    ja: "日本語",
    ko: "한국어",
    es: "Español",
    fr: "Français",
    de: "Deutsch",
    ru: "Русский",
    pt: "Português",
    it: "Italiano",
    ar: "العربية",
    th: "ไทย",
    vi: "Tiếng Việt",
    unknown: "未知",
  };
  return map[code] || code.toUpperCase();
}

export function languageRank(code: string): number {
  const normalized = normalizeLanguage(code);
  if (normalized === "zh-en") return 0;
  if (normalized === "zh-cn") return 1;
  if (normalized === "zh-tw") return 2;
  if (normalized === "en") return 3;
  if (normalized === "ja" || normalized === "ko") return 4;
  return 5;
}

export function isChineseLanguage(code: string): boolean {
  const normalized = normalizeLanguage(code);
  return normalized.startsWith("zh");
}

export function detectFormatFromName(name: string): string {
  const ext = name.toLowerCase().split(".").pop() || "";
  if (["srt", "vtt", "ass", "ssa", "sub", "zip", "rar", "7z"].includes(ext)) return ext;
  return "unknown";
}

export function parseNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const n = Number(value.replace(/[^\d.-]/g, ""));
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

export function uniqueBy<T>(items: T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    const k = key(item);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(item);
  }
  return out;
}

export interface EpisodeInfo {
  season?: number;
  episode?: number;
  type?: "tv";
}

export function inferEpisodeInfo(text: string): EpisodeInfo {
  if (!text) return {};
  const sxxexx = text.match(/\bS(\d{1,2})[\s._-]?E(\d{1,4})\b/i);
  if (sxxexx) {
    return { season: Number(sxxexx[1]), episode: Number(sxxexx[2]), type: "tv" };
  }
  const cn = text.match(/第\s*(\d{1,3})\s*季(?:\s*第\s*(\d{1,4})\s*[集话話])?/);
  if (cn) {
    return {
      season: Number(cn[1]),
      episode: cn[2] ? Number(cn[2]) : undefined,
      type: "tv",
    };
  }
  const seasonOnly = text.match(/\b(?:Season|S)\s*(\d{1,3})\b/i);
  if (seasonOnly) {
    return { season: Number(seasonOnly[1]), type: "tv" };
  }
  const episodeOnly = text.match(/\b(?:Episode|Ep|E)\s*(\d{1,4})\b/i);
  if (episodeOnly) {
    return { episode: Number(episodeOnly[1]), type: "tv" };
  }
  return {};
}

export function inferYear(text: string): number | undefined {
  if (!text) return undefined;
  const match = text.match(/\b(19\d{2}|20\d{2})\b/);
  return match ? Number(match[1]) : undefined;
}
