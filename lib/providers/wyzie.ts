import type {
  DownloadedSubtitle,
  ParsedQuery,
  ProviderContext,
  ProviderTestResult,
  SubtitleProvider,
  SubtitleResult,
} from "../types";
import {
  ProviderConfigError,
  ProviderRequestError,
  fetchBuffer,
  fetchJson,
  guessFormatFromFilename,
  requireKey,
} from "./base";
import { languageLabel, normalizeLanguage } from "../utils";

const BASE = "https://sub.wyzie.io";

interface WyzieItem {
  id?: string;
  url?: string;
  format?: string;
  encoding?: string;
  display?: string;
  language?: string;
  media?: string;
  isHearingImpaired?: boolean;
  source?: string;
  release?: string;
  releases?: string[];
  fileName?: string;
  downloadCount?: number;
  origin?: string;
  matchedRelease?: string;
  ai?: boolean;
  machine?: boolean;
}

function toResult(item: WyzieItem, query: ParsedQuery): SubtitleResult | null {
  if (!item.url) return null;
  const language = normalizeLanguage(item.language);
  const format = guessFormatFromFilename(item.fileName || `.${item.format || "srt"}`);
  return {
    id: item.id || item.url,
    provider: "wyzie",
    providerName: "Wyzie Subs",
    mediaTitle: item.media || query.title,
    year: query.year,
    type: query.type || "movie",
    season: query.season,
    episode: query.episode,
    language,
    languageLabel: languageLabel(language),
    format: format === "unknown" ? "srt" : format,
    release: item.release || item.matchedRelease,
    downloads: item.downloadCount,
    hearingImpaired: Boolean(item.isHearingImpaired),
    aiTranslated: Boolean(item.ai),
    machineTranslated: Boolean(item.machine),
    pageUrl: "https://sub.wyzie.io",
    downloadId: item.url,
    raw: { source: item.source, fileName: item.fileName },
  };
}

function assertWyzieUrl(value: string): URL {
  const url = new URL(value);
  if (!url.hostname.endsWith("wyzie.io")) {
    throw new ProviderRequestError("Wyzie 下载地址无效");
  }
  return url;
}

export const wyzieProvider: SubtitleProvider = {
  id: "wyzie",
  name: "Wyzie Subs",
  requiresKey: true,
  freeQuota: "1,000 请求/天（免费 4 个源）",
  docsUrl: "https://docs.wyzie.io/subs/intro",
  keyUrl: "https://sub.wyzie.io/redeem",
  homepage: "https://sub.wyzie.io",
  category: "aggregator",

  async search(query: ParsedQuery, ctx: ProviderContext): Promise<SubtitleResult[]> {
    const key = requireKey(ctx);
    const id = query.imdbId || (query.tmdbId ? String(query.tmdbId) : "");
    if (!id) {
      throw new ProviderConfigError("Wyzie 需要 IMDb/TMDB ID；请在后台配置 TMDB API Key，或直接搜索 tt 开头的 IMDb ID");
    }
    const params = new URLSearchParams();
    params.set("id", id);
    if (query.season !== undefined) params.set("season", String(query.season));
    if (query.episode !== undefined) params.set("episode", String(query.episode));
    params.set("language", "zh,zh-TW,en,ja,ko");
    params.set("key", key);

    const { data } = await fetchJson<WyzieItem[]>(`${BASE}/search?${params.toString()}`, {
      timeoutMs: ctx.timeoutMs,
      signal: ctx.signal,
    });
    if (!Array.isArray(data)) return [];
    return data
      .map((item) => toResult(item, query))
      .filter((item): item is SubtitleResult => Boolean(item));
  },

  async download(result: SubtitleResult, ctx: ProviderContext): Promise<DownloadedSubtitle> {
    const url = assertWyzieUrl(result.downloadId);
    const { buffer } = await fetchBuffer(url.toString(), {
      timeoutMs: Math.max(ctx.timeoutMs, 30_000),
      signal: ctx.signal,
    });
    const filename =
      (result.raw?.fileName as string) ||
      `${result.mediaTitle}.${result.language}.${result.format === "unknown" ? "srt" : result.format}`;
    return {
      buffer,
      filename,
      format: guessFormatFromFilename(filename),
    };
  },

  async test(ctx: ProviderContext): Promise<ProviderTestResult> {
    const start = Date.now();
    try {
      const key = requireKey(ctx);
      const params = new URLSearchParams({
        id: "tt0133093",
        language: "en",
        key,
      });
      const { data } = await fetchJson<WyzieItem[]>(`${BASE}/search?${params.toString()}`, {
        timeoutMs: 10_000,
      });
      return {
        ok: Array.isArray(data),
        message: Array.isArray(data) ? `连接成功，返回 ${data.length} 条结果` : "返回格式异常",
        ms: Date.now() - start,
      };
    } catch (error) {
      if (error instanceof ProviderConfigError) throw error;
      return {
        ok: false,
        message: error instanceof Error ? error.message : "连接失败",
        ms: Date.now() - start,
      };
    }
  },
};
