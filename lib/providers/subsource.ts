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
import { languageLabel, normalizeLanguage, parseNumber, uniqueBy } from "../utils";

const BASE = "https://api.subsource.net/api/v1";

interface SubsourceSearchResponse {
  success?: boolean;
  data?: {
    movieId?: number;
    title?: string;
    releaseYear?: number | string;
    alternateTitle?: string;
    link?: string;
  }[];
}

interface SubsourceSubtitleItem {
  subtitleId?: number | string;
  language?: string;
  releaseInfo?: string;
  link?: string;
  hearingImpaired?: boolean;
  commentary?: string;
  downloads?: number;
  rating?: number;
  uploader?: string;
}

interface SubsourceSubtitleResponse {
  success?: boolean;
  data?: SubsourceSubtitleItem[];
}

const LANGUAGES = [
  "chinese (simplified)",
  "chinese (traditional)",
  "english",
  "japanese",
  "korean",
];

async function findMovieId(query: ParsedQuery, ctx: ProviderContext): Promise<{ id: number; title: string; year?: number } | null> {
  const params = new URLSearchParams();
  params.set("api_key", requireKey(ctx));
  if (query.imdbId) {
    params.set("searchType", "imdb");
    params.set("imdb", query.imdbId);
  } else {
    params.set("searchType", "text");
    params.set("q", query.title.toLowerCase());
  }
  if (query.season !== undefined) params.set("season", String(query.season));

  const { data } = await fetchJson<SubsourceSearchResponse>(`${BASE}/movies/search?${params.toString()}`, {
    timeoutMs: ctx.timeoutMs,
    signal: ctx.signal,
  });
  const results = data.data || [];
  if (!results.length) return null;
  const exact =
    results.find((item) => {
      const title = (item.title || "").toLowerCase();
      const wanted = query.title.toLowerCase();
      return title === wanted || title.includes(wanted) || wanted.includes(title);
    }) || results[0];
  if (!exact.movieId) return null;
  return {
    id: exact.movieId,
    title: exact.title || query.title,
    year: parseNumber(exact.releaseYear),
  };
}

function toResult(item: SubsourceSubtitleItem, query: ParsedQuery, movieTitle: string): SubtitleResult | null {
  if (!item.subtitleId) return null;
  const language = normalizeLanguage(item.language);
  const format = guessFormatFromFilename(item.releaseInfo || "");
  return {
    id: String(item.subtitleId),
    provider: "subsource",
    providerName: "SubSource",
    mediaTitle: movieTitle,
    year: query.year,
    type: query.type || "movie",
    season: query.season,
    episode: query.episode,
    language,
    languageLabel: languageLabel(language),
    format: format === "unknown" ? "srt" : format,
    release: item.releaseInfo,
    downloads: item.downloads,
    rating: item.rating,
    hearingImpaired: Boolean(item.hearingImpaired),
    uploader: item.uploader,
    pageUrl: toAbsolute("https://subsource.net", item.link),
    downloadId: String(item.subtitleId),
  };
}

export const subsourceProvider: SubtitleProvider = {
  id: "subsource",
  name: "SubSource",
  requiresKey: true,
  freeQuota: "60/分钟、1,800/小时、7,200/天",
  docsUrl: "https://subsource.net/api-docs",
  homepage: "https://subsource.net",
  category: "official",

  async search(query: ParsedQuery, ctx: ProviderContext): Promise<SubtitleResult[]> {
    const key = requireKey(ctx);
    const movie = await findMovieId(query, ctx);
    if (!movie) return [];

    const requests = LANGUAGES.map(async (language) => {
      const params = new URLSearchParams();
      params.set("api_key", key);
      params.set("language", language);
      params.set("limit", "100");
      params.set("movieId", String(movie.id));
      if (query.season !== undefined) params.set("seasonNumber", String(query.season));
      if (query.episode !== undefined) params.set("episodeNumber", String(query.episode));
      const { data } = await fetchJson<SubsourceSubtitleResponse>(
        `${BASE}/subtitles?${params.toString()}`,
        { timeoutMs: ctx.timeoutMs, signal: ctx.signal }
      );
      if (data.success === false) return [];
      return (data.data || [])
        .map((item) => toResult(item, query, movie.title))
        .filter((item): item is SubtitleResult => Boolean(item));
    });

    const settled = await Promise.allSettled(requests);
    const merged = settled.flatMap((result) => (result.status === "fulfilled" ? result.value : []));
    if (!merged.length) {
      const firstError = settled.find((result) => result.status === "rejected");
      if (firstError && firstError.status === "rejected") {
        const message = firstError.reason instanceof Error ? firstError.reason.message : "";
        if (/api key|unauthorized|401/i.test(message)) throw firstError.reason;
      }
    }
    return uniqueBy(merged, (item) => `${item.provider}:${item.id}`);
  },

  async download(result: SubtitleResult, ctx: ProviderContext): Promise<DownloadedSubtitle> {
    const key = requireKey(ctx);
    const params = new URLSearchParams({ api_key: key });
    const { buffer } = await fetchBuffer(
      `${BASE}/subtitles/${encodeURIComponent(result.downloadId)}/download?${params.toString()}`,
      { timeoutMs: Math.max(ctx.timeoutMs, 30_000), signal: ctx.signal }
    );
    const extracted = await extractSubtitleFromArchive(buffer, result.episode);
    const filename = extracted.filename || `${result.mediaTitle}.${result.language}.srt`;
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
        searchType: "text",
        q: "inception",
      });
      const { data } = await fetchJson<SubsourceSearchResponse>(
        `${BASE}/movies/search?${params.toString()}`,
        { timeoutMs: 10_000 }
      );
      const count = data.data?.length || 0;
      return {
        ok: data.success !== false,
        message: data.success === false ? "返回错误" : `连接成功，找到 ${count} 个影片`,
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
