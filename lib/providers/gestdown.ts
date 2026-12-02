import type {
  DownloadedSubtitle,
  ParsedQuery,
  ProviderContext,
  ProviderTestResult,
  SubtitleProvider,
  SubtitleResult,
} from "../types";
import {
  ProviderRequestError,
  fetchBuffer,
  fetchJson,
} from "./base";
import { languageLabel, normalizeLanguage } from "../utils";

const BASE = "https://api.gestdown.info";

interface GestdownShow {
  id?: string;
  name?: string;
  tvDbId?: number;
  tmdbId?: number;
  seasons?: number[];
}

interface GestdownSearchResponse {
  shows?: GestdownShow[];
}

interface GestdownSubtitle {
  subtitleId?: string;
  version?: string;
  completed?: boolean;
  hearingImpaired?: boolean;
  downloadUri?: string;
  language?: string;
  downloadCount?: number;
  source?: string;
  release?: string;
}

interface GestdownSubsResponse {
  matchingSubtitles?: GestdownSubtitle[];
}

const LANGUAGES = ["English", "Chinese (Simplified)", "Chinese (Traditional)", "Japanese", "Korean"];

export const gestdownProvider: SubtitleProvider = {
  id: "gestdown",
  name: "Gestdown",
  requiresKey: false,
  freeQuota: "免费、无需 Key",
  docsUrl: "https://gestdown.readme.io/",
  homepage: "https://www.gestdown.info",
  category: "official",

  async search(query: ParsedQuery, ctx: ProviderContext): Promise<SubtitleResult[]> {
    if (query.season === undefined || query.episode === undefined) {
      throw new ProviderRequestError("Gestdown 只支持剧集，请带上季集信息，例如 Breaking Bad S01E01");
    }
    const searchTerm = query.title || query.raw;
    const { data } = await fetchJson<GestdownSearchResponse>(
      `${BASE}/shows/search/${encodeURIComponent(searchTerm)}`,
      { timeoutMs: ctx.timeoutMs, signal: ctx.signal }
    );
    const shows = (data.shows || []).filter((show) => show.id);
    if (!shows.length) return [];

    const wanted = searchTerm.toLowerCase();
    const ranked = [...shows].sort((a, b) => {
      const aName = (a.name || "").toLowerCase();
      const bName = (b.name || "").toLowerCase();
      const aScore = aName === wanted ? 3 : aName.includes(wanted) ? 2 : 1;
      const bScore = bName === wanted ? 3 : bName.includes(wanted) ? 2 : 1;
      return bScore - aScore;
    });

    const results: SubtitleResult[] = [];
    for (const show of ranked.slice(0, 2)) {
      if (!show.id) continue;
      const requests = LANGUAGES.map(async (language) => {
        const url = `${BASE}/subtitles/get/${encodeURIComponent(show.id!)}/${query.season}/${query.episode}/${encodeURIComponent(language)}`;
        const { data: subsData } = await fetchJson<GestdownSubsResponse>(url, {
          timeoutMs: ctx.timeoutMs,
          signal: ctx.signal,
        });
        const subs = (subsData.matchingSubtitles || []).filter((sub) => sub.completed && sub.downloadUri);
        return subs.map((sub) => {
          const lang = normalizeLanguage(sub.language || language);
          return {
            id: sub.subtitleId || sub.downloadUri!,
            provider: "gestdown",
            providerName: "Gestdown",
            mediaTitle: show.name || query.title,
            year: query.year,
            type: "tv" as const,
            season: query.season,
            episode: query.episode,
            language: lang,
            languageLabel: languageLabel(lang),
            format: "srt" as const,
            release: sub.version || sub.release,
            downloads: sub.downloadCount,
            hearingImpaired: Boolean(sub.hearingImpaired),
            pageUrl: "https://www.gestdown.info",
            downloadId: sub.downloadUri!,
            raw: { source: sub.source },
          };
        });
      });
      const settled = await Promise.allSettled(requests);
      for (const item of settled) {
        if (item.status === "fulfilled") results.push(...item.value);
      }
    }
    return results;
  },

  async download(result: SubtitleResult, ctx: ProviderContext): Promise<DownloadedSubtitle> {
    const url = new URL(result.downloadId, BASE);
    if (!url.hostname.endsWith("gestdown.info")) {
      throw new ProviderRequestError("Gestdown 下载地址无效");
    }
    const { buffer } = await fetchBuffer(url.toString(), {
      timeoutMs: Math.max(ctx.timeoutMs, 30_000),
      signal: ctx.signal,
    });
    return {
      buffer,
      filename: `${result.mediaTitle}.S${String(result.season || 0).padStart(2, "0")}E${String(result.episode || 0).padStart(2, "0")}.${result.language}.srt`,
      format: "srt",
    };
  },

  async test(ctx: ProviderContext): Promise<ProviderTestResult> {
    const start = Date.now();
    try {
      const { data } = await fetchJson<GestdownSearchResponse>(
        `${BASE}/shows/search/Breaking%20Bad`,
        { timeoutMs: 10_000 }
      );
      const count = data.shows?.length || 0;
      return {
        ok: count > 0,
        message: count > 0 ? `连接成功，找到 ${count} 部剧` : "连接成功，但未找到测试剧集",
        ms: Date.now() - start,
      };
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error ? error.message : "连接失败",
        ms: Date.now() - start,
      };
    }
  },
};
