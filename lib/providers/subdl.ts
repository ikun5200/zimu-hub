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
  toAbsolute,
} from "./base";
import { extractSubtitleFromArchive } from "../subtitles/archive";
import { languageLabel, normalizeLanguage, parseNumber } from "../utils";

const BASE = "https://api.subdl.com/api/v1";
const DOWNLOAD_BASE = "https://dl.subdl.com";

interface SubdlItem {
  language?: string;
  name?: string;
  url?: string;
  release?: string;
  downloads?: number;
  subtitlePage?: string;
  season?: number | string;
  episode?: number | string;
  author?: string;
  ai_translated?: boolean;
  hearing_impaired?: boolean;
  hi?: boolean;
  forced?: boolean;
  format?: string;
  size?: number;
}

interface SubdlResponse {
  status?: boolean;
  error?: string;
  subtitles?: SubdlItem[];
  totalPages?: number;
}

function toResult(item: SubdlItem, query: ParsedQuery): SubtitleResult | null {
  if (!item.url) return null;
  const language = normalizeLanguage(item.language);
  const format = item.format
    ? guessFormatFromFilename(`x.${item.format}`)
    : guessFormatFromFilename(item.name || item.url);
  return {
    id: item.subtitlePage || item.name || item.url,
    provider: "subdl",
    providerName: "SubDL",
    mediaTitle: query.title,
    year: query.year,
    type: query.type || "movie",
    season: parseNumber(item.season) ?? query.season,
    episode: parseNumber(item.episode) ?? query.episode,
    language,
    languageLabel: languageLabel(language),
    format: format === "unknown" ? "srt" : format,
    release: item.release || item.name,
    downloads: item.downloads,
    hearingImpaired: Boolean(item.hearing_impaired || item.hi),
    forced: Boolean(item.forced),
    aiTranslated: Boolean(item.ai_translated),
    uploader: item.author,
    pageUrl: toAbsolute("https://subdl.com", item.subtitlePage),
    downloadId: item.url,
    sizeBytes: item.size,
    raw: { name: item.name },
  };
}

export const subdlProvider: SubtitleProvider = {
  id: "subdl",
  name: "SubDL",
  requiresKey: true,
  freeQuota: "2,000 搜索 + 50 下载/天",
  docsUrl: "https://subdl.com/api-doc",
  keyUrl: "https://subdl.com/panel/api",
  homepage: "https://subdl.com",
  category: "official",

  async search(query: ParsedQuery, ctx: ProviderContext): Promise<SubtitleResult[]> {
    const params = new URLSearchParams();
    params.set("api_key", requireKey(ctx));
    if (query.imdbId) params.set("imdb_id", query.imdbId);
    else if (query.tmdbId) params.set("tmdb_id", String(query.tmdbId));
    else params.set("film_name", query.title);
    params.set("languages", "ZH,EN,JA,KO");
    params.set("type", query.type === "movie" ? "movie" : "tv");
    if (query.year) params.set("year", String(query.year));
    if (query.season !== undefined) params.set("season_number", String(query.season));
    if (query.episode !== undefined) params.set("episode_number", String(query.episode));
    params.set("subs_per_page", "30");
    params.set("comment", "1");
    params.set("releases", "1");

    const { data } = await fetchJson<SubdlResponse>(`${BASE}/subtitles?${params.toString()}`, {
      timeoutMs: ctx.timeoutMs,
      signal: ctx.signal,
    });
    if (data.status === false && data.error) {
      throw new ProviderRequestError(data.error);
    }
    return (data.subtitles || [])
      .map((item) => toResult(item, query))
      .filter((item): item is SubtitleResult => Boolean(item));
  },

  async download(result: SubtitleResult, ctx: ProviderContext): Promise<DownloadedSubtitle> {
    const apiKey = requireKey(ctx);
    const relative = result.downloadId;
    if (!relative.startsWith("/")) {
      throw new ProviderRequestError("SubDL 下载路径无效");
    }
    const url = new URL(relative, DOWNLOAD_BASE);
    if (!url.searchParams.has("api_key")) url.searchParams.set("api_key", apiKey);

    const { buffer } = await fetchBuffer(url.toString(), {
      timeoutMs: Math.max(ctx.timeoutMs, 30_000),
      signal: ctx.signal,
    });
    const extracted = await extractSubtitleFromArchive(buffer, result.episode);
    const filename =
      extracted.filename ||
      result.raw?.name?.toString() ||
      `${result.mediaTitle}.${result.language}.srt`;
    return {
      buffer: extracted.buffer,
      filename,
      format: guessFormatFromFilename(filename),
    };
  },

  async test(ctx: ProviderContext): Promise<ProviderTestResult> {
    const start = Date.now();
    try {
      const key = requireKey(ctx);
      const params = new URLSearchParams({
        api_key: key,
        film_name: "Inception",
        languages: "EN",
        subs_per_page: "1",
      });
      const { data } = await fetchJson<SubdlResponse>(`${BASE}/subtitles?${params.toString()}`, {
        timeoutMs: 10_000,
      });
      const count = data.subtitles?.length || 0;
      return {
        ok: data.status !== false,
        message: data.status === false ? data.error || "返回错误" : `连接成功，返回 ${count} 条结果`,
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
