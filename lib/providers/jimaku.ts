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
import { extractSubtitleFromArchive } from "../subtitles/archive";

const BASE = "https://jimaku.cc/api";

interface JimakuEntry {
  id?: number;
  name?: string;
  english_name?: string;
  anilist_id?: number;
  tmdb_id?: number;
  flags?: { movie?: boolean; unverified?: boolean };
}

interface JimakuFile {
  name?: string;
  url?: string;
  size?: number;
}

function authHeaders(ctx: ProviderContext): Record<string, string> {
  return {
    Authorization: requireKey(ctx),
    Accept: "application/json",
    "Content-Type": "application/json",
  };
}

export const jimakuProvider: SubtitleProvider = {
  id: "jimaku",
  name: "Jimaku",
  requiresKey: true,
  freeQuota: "免费账号；按 IP 限速",
  docsUrl: "https://jimaku.cc/api/docs",
  keyUrl: "https://jimaku.cc/account",
  homepage: "https://jimaku.cc",
  category: "official",

  async search(query: ParsedQuery, ctx: ProviderContext): Promise<SubtitleResult[]> {
    const params = new URLSearchParams();
    if (query.tmdbId) params.set("tmdb_id", String(query.tmdbId));
    else params.set("query", query.title);

    const { data: entries } = await fetchJson<JimakuEntry[]>(
      `${BASE}/entries/search?${params.toString()}`,
      { headers: authHeaders(ctx), timeoutMs: ctx.timeoutMs, signal: ctx.signal }
    );
    if (!Array.isArray(entries) || !entries.length) return [];

    const wanted = query.title.toLowerCase();
    const ranked = [...entries].sort((a, b) => {
      const aName = `${a.name || ""} ${a.english_name || ""}`.toLowerCase();
      const bName = `${b.name || ""} ${b.english_name || ""}`.toLowerCase();
      const aScore = aName.includes(wanted) ? 2 : 0;
      const bScore = bName.includes(wanted) ? 2 : 0;
      return bScore - aScore;
    });

    const results: SubtitleResult[] = [];
    for (const entry of ranked.slice(0, 3)) {
      if (!entry.id) continue;
      const fileParams = new URLSearchParams();
      if (query.episode !== undefined) fileParams.set("episode", String(query.episode));
      const { data: files } = await fetchJson<JimakuFile[]>(
        `${BASE}/entries/${entry.id}/files?${fileParams.toString()}`,
        { headers: authHeaders(ctx), timeoutMs: ctx.timeoutMs, signal: ctx.signal }
      );
      if (!Array.isArray(files)) continue;
      for (const file of files) {
        if (!file.url || !file.name) continue;
        const format = guessFormatFromFilename(file.name);
        if (format === "zip" && !/\.(zip|rar|7z)$/i.test(file.name)) continue;
        results.push({
          id: `${entry.id}:${file.name}`,
          provider: "jimaku",
          providerName: "Jimaku",
          mediaTitle: entry.name || entry.english_name || query.title,
          mediaTitleEn: entry.english_name,
          year: query.year,
          type: query.type === "movie" ? "movie" : "anime",
          season: query.season,
          episode: query.episode,
          language: "ja",
          languageLabel: "日本語",
          format: format === "unknown" ? "srt" : format,
          release: file.name,
          sizeBytes: file.size,
          pageUrl: `https://jimaku.cc/entry/${entry.id}`,
          downloadId: file.url,
          raw: { entryId: entry.id, fileName: file.name },
        });
      }
    }
    return results;
  },

  async download(result: SubtitleResult, ctx: ProviderContext): Promise<DownloadedSubtitle> {
    const url = new URL(result.downloadId);
    if (!url.hostname.endsWith("jimaku.cc")) {
      throw new ProviderRequestError("Jimaku 下载地址无效");
    }
    const { buffer } = await fetchBuffer(url.toString(), {
      timeoutMs: Math.max(ctx.timeoutMs, 30_000),
      signal: ctx.signal,
    });
    const extracted = await extractSubtitleFromArchive(buffer, result.episode);
    const filename = extracted.filename || (result.raw?.fileName as string) || `${result.mediaTitle}.ja.srt`;
    return {
      buffer: extracted.buffer,
      filename,
      format: guessFormatFromFilename(filename),
    };
  },

  async test(ctx: ProviderContext): Promise<ProviderTestResult> {
    const start = Date.now();
    try {
      const params = new URLSearchParams({ query: "Frieren" });
      const { data } = await fetchJson<JimakuEntry[]>(
        `${BASE}/entries/search?${params.toString()}`,
        { headers: authHeaders(ctx), timeoutMs: 10_000 }
      );
      return {
        ok: Array.isArray(data),
        message: Array.isArray(data) ? `连接成功，找到 ${data.length} 个条目` : "返回格式异常",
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
