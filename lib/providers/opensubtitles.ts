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
  normalizeFormat,
  requireKey,
} from "./base";
import { languageLabel, normalizeLanguage, parseNumber } from "../utils";

const BASE = "https://api.opensubtitles.com/api/v1";
const USER_AGENT = "ZimuHub v1.0";

interface OSFeatureDetails {
  movie_name?: string;
  title?: string;
  year?: number | string;
  season_number?: number;
  episode_number?: number;
  kind?: string;
  imdb_id?: number;
  tmdb_id?: number;
  parent_imdb_id?: number;
}

interface OSItem {
  id: string | number;
  attributes: {
    language?: string;
    download_count?: number;
    hearing_impaired?: boolean;
    foreign_parts_only?: boolean;
    format?: string;
    release?: string;
    url?: string;
    uploader?: { name?: string };
    feature_details?: OSFeatureDetails;
    files?: { file_id?: number; file_name?: string }[];
    ai_translated?: boolean;
    machine_translated?: boolean;
    ratings?: number;
  };
}

interface OSSearchResponse {
  data?: OSItem[];
  total_count?: number;
}

interface OSLoginResponse {
  token?: string;
  user?: { allowed_downloads?: number; remaining_downloads?: number };
}

interface OSDownloadResponse {
  link?: string;
  file_name?: string;
  requests?: number;
  remaining?: number;
  message?: string;
}

let cachedToken: { token: string; expiresAt: number } | null = null;

async function login(ctx: ProviderContext): Promise<string | null> {
  if (!ctx.config.username || !ctx.config.password) return null;
  if (cachedToken && cachedToken.expiresAt > Date.now()) return cachedToken.token;
  const { data } = await fetchJson<OSLoginResponse>(`${BASE}/login`, {
    method: "POST",
    headers: {
      "Api-Key": requireKey(ctx),
      "User-Agent": USER_AGENT,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ username: ctx.config.username, password: ctx.config.password }),
    timeoutMs: ctx.timeoutMs,
    signal: ctx.signal,
  });
  if (!data.token) return null;
  cachedToken = { token: data.token, expiresAt: Date.now() + 23 * 3600 * 1000 };
  return data.token;
}

function toResult(item: OSItem): SubtitleResult | null {
  const attrs = item.attributes || {};
  const details = attrs.feature_details || {};
  const fileId = attrs.files?.[0]?.file_id;
  if (!fileId) return null;
  const title = details.movie_name || details.title || "未知影片";
  const language = normalizeLanguage(attrs.language);
  const format = normalizeFormat(attrs.format || attrs.files?.[0]?.file_name);
  return {
    id: String(item.id),
    provider: "opensubtitles",
    providerName: "OpenSubtitles",
    mediaTitle: title,
    year: parseNumber(details.year),
    type: details.season_number !== undefined ? "tv" : details.kind === "tvshow" ? "tv" : "movie",
    season: details.season_number,
    episode: details.episode_number,
    language,
    languageLabel: languageLabel(language),
    format: format === "unknown" ? "srt" : format,
    release: attrs.release,
    downloads: attrs.download_count,
    rating: attrs.ratings,
    hearingImpaired: Boolean(attrs.hearing_impaired),
    forced: Boolean(attrs.foreign_parts_only),
    aiTranslated: Boolean(attrs.ai_translated),
    machineTranslated: Boolean(attrs.machine_translated),
    uploader: attrs.uploader?.name,
    pageUrl: attrs.url,
    downloadId: String(fileId),
    raw: {
      fileId,
      fileName: attrs.files?.[0]?.file_name,
      imdbId: details.imdb_id || details.parent_imdb_id,
      tmdbId: details.tmdb_id,
    },
  };
}

export const opensubtitlesProvider: SubtitleProvider = {
  id: "opensubtitles",
  name: "OpenSubtitles",
  requiresKey: true,
  freeQuota: "匿名 5 次下载/天；免费账号 20 次/天",
  docsUrl: "https://opensubtitles.stoplight.io/docs/opensubtitles-api",
  keyUrl: "https://www.opensubtitles.com/en/consumers",
  homepage: "https://www.opensubtitles.com",
  category: "official",

  async search(query: ParsedQuery, ctx: ProviderContext): Promise<SubtitleResult[]> {
    requireKey(ctx);
    const params = new URLSearchParams();
    if (query.imdbId) params.set("imdb_id", query.imdbId);
    else if (query.tmdbId) params.set("tmdb_id", String(query.tmdbId));
    else params.set("query", query.title);
    params.set("languages", "zh-cn,zh-tw,en,ja,ko");
    params.set("type", query.type === "movie" ? "movie" : "episode");
    if (query.year) params.set("year", String(query.year));
    if (query.season !== undefined) params.set("season_number", String(query.season));
    if (query.episode !== undefined) params.set("episode_number", String(query.episode));
    params.set("per_page", "50");
    params.set("order_by", "download_count");
    params.set("order_direction", "desc");
    params.set("ai_translated", "include");
    params.set("machine_translated", "include");

    const { data } = await fetchJson<OSSearchResponse>(`${BASE}/subtitles?${params.toString()}`, {
      headers: {
        "Api-Key": requireKey(ctx),
        "User-Agent": USER_AGENT,
        Accept: "application/json",
      },
      timeoutMs: ctx.timeoutMs,
      signal: ctx.signal,
    });
    return (data.data || []).map(toResult).filter((item): item is SubtitleResult => Boolean(item));
  },

  async download(result: SubtitleResult, ctx: ProviderContext): Promise<DownloadedSubtitle> {
    const apiKey = requireKey(ctx);
    const token = await login(ctx).catch(() => null);
    const headers: Record<string, string> = {
      "Api-Key": apiKey,
      "User-Agent": USER_AGENT,
      "Content-Type": "application/json",
      Accept: "application/json",
    };
    if (token) headers.Authorization = `Bearer ${token}`;

    const { data } = await fetchJson<OSDownloadResponse>(`${BASE}/download`, {
      method: "POST",
      headers,
      body: JSON.stringify({ file_id: Number(result.downloadId), sub_format: "srt" }),
      timeoutMs: ctx.timeoutMs,
      signal: ctx.signal,
    });
    if (!data.link) {
      throw new ProviderRequestError(data.message || "OpenSubtitles 未返回下载链接");
    }
    const { buffer } = await fetchBuffer(data.link, {
      headers: { "User-Agent": USER_AGENT },
      timeoutMs: Math.max(ctx.timeoutMs, 30_000),
      signal: ctx.signal,
    });
    const filename =
      data.file_name ||
      (result.raw?.fileName as string) ||
      `${result.mediaTitle}.${result.language}.srt`;
    return { buffer, filename, format: "srt" };
  },

  async test(ctx: ProviderContext): Promise<ProviderTestResult> {
    const start = Date.now();
    try {
      requireKey(ctx);
      const { data } = await fetchJson<OSSearchResponse>(
        `${BASE}/subtitles?query=Inception&languages=en&per_page=1`,
        {
          headers: {
            "Api-Key": requireKey(ctx),
            "User-Agent": USER_AGENT,
            Accept: "application/json",
          },
          timeoutMs: 10_000,
        }
      );
      const count = data.data?.length || 0;
      return {
        ok: true,
        message: count > 0 ? `连接成功，返回 ${count} 条结果` : "连接成功，但测试查询无结果",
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
