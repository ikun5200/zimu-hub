import { load } from "cheerio";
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
  httpRequest,
} from "./base";
import { languageLabel, normalizeLanguage, inferEpisodeInfo, inferYear } from "../utils";

const BASE = "https://subtitlecat.com";
const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const HEADERS = {
  "User-Agent": UA,
  Accept: "text/html,application/xhtml+xml",
  "Accept-Language": "en-US,en;q=0.9",
  Referer: `${BASE}/`,
};

function languageFromFilename(filename: string): string {
  const decoded = safeDecode(filename);
  const match = decoded.match(/\.([a-z]{2,3}(?:-[A-Za-z]{2,4})?)\.srt$/i);
  if (!match) return "unknown";
  const token = match[1];
  const parts = token.split("-");
  const target = parts.length > 1 ? parts.slice(1).join("-") : parts[0];
  return normalizeLanguage(target);
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function normalizeDetailHref(href: string): string | null {
  if (!href) return null;
  let path = href.trim();
  if (path.startsWith("http")) {
    try {
      const url = new URL(path);
      if (!url.hostname.endsWith("subtitlecat.com")) return null;
      path = url.pathname;
    } catch {
      return null;
    }
  }
  if (!path.startsWith("/")) path = `/${path}`;
  if (!path.startsWith("/subs/") || !path.endsWith(".html")) return null;
  return path;
}

export const subtitlecatProvider: SubtitleProvider = {
  id: "subtitlecat",
  name: "SubtitleCat",
  requiresKey: false,
  freeQuota: "免费；抓取源，限速使用",
  docsUrl: "https://subtitlecat.com",
  homepage: "https://subtitlecat.com",
  category: "scraper",

  async search(query: ParsedQuery, ctx: ProviderContext): Promise<SubtitleResult[]> {
    const searchUrls = [
      `${BASE}/index.php?search=${encodeURIComponent(query.title)}`,
      `${BASE}/index.php?search=${encodeURIComponent(query.title)}&show=1000`,
    ];
    let html = "";
    for (const searchUrl of searchUrls) {
      try {
        const response = await httpRequest(searchUrl, {
          headers: HEADERS,
          timeoutMs: ctx.timeoutMs,
          signal: ctx.signal,
        });
        if (!response.ok) continue;
        html = await response.text();
        if (html.includes("/subs/") || html.includes('href="subs/')) break;
      } catch {
        // 尝试下一个搜索 URL
      }
    }
    if (!html) return [];

    const $ = load(html);
    const detailPaths: string[] = [];
    $("a[href]").each((_, element) => {
      const path = normalizeDetailHref($(element).attr("href") || "");
      if (path && !detailPaths.includes(path)) detailPaths.push(path);
    });

    const results: SubtitleResult[] = [];
    for (const detailPath of detailPaths.slice(0, 5)) {
      const detailUrl = `${BASE}${detailPath}`;
      try {
        const detailResponse = await httpRequest(detailUrl, {
          headers: HEADERS,
          timeoutMs: ctx.timeoutMs,
          signal: ctx.signal,
        });
        if (!detailResponse.ok) continue;
        const detailHtml = await detailResponse.text();
        const detail = load(detailHtml);
        const release = detail("title").text().split(" subtitles")[0].trim();
        detail("a.green-link[href$='.srt']").each((_, element) => {
          const href = detail(element).attr("href");
          if (!href) return;
          const path = href.startsWith("http") ? new URL(href).pathname : href.startsWith("/") ? href : `/${href}`;
          if (!path.endsWith(".srt")) return;
          const filename = safeDecode(path.split("/").pop() || "");
          const language = languageFromFilename(filename);
          const episodeInfo = inferEpisodeInfo(`${release} ${filename}`);
          const year = inferYear(`${release} ${filename}`);
          results.push({
            id: `${detailPath}:${path}`,
            provider: "subtitlecat",
            providerName: "SubtitleCat",
            mediaTitle: query.title,
            year: year ?? query.year,
            type: episodeInfo.type ? (query.type === "anime" ? "anime" : "tv") : "movie",
            season: episodeInfo.season,
            episode: episodeInfo.episode,
            language,
            languageLabel: languageLabel(language),
            format: "srt",
            release,
            pageUrl: detailUrl,
            downloadId: path,
            raw: { filename },
          });
        });
      } catch {
        // 单个详情页失败不影响其他结果
      }
    }
    return results.slice(0, 80);
  },

  async download(result: SubtitleResult, ctx: ProviderContext): Promise<DownloadedSubtitle> {
    if (!result.downloadId.startsWith("/subs/") || !result.downloadId.endsWith(".srt")) {
      throw new ProviderRequestError("SubtitleCat 下载地址无效");
    }
    const { buffer } = await fetchBuffer(`${BASE}${encodeURI(result.downloadId)}`, {
      headers: { ...HEADERS, Accept: "*/*" },
      timeoutMs: Math.max(ctx.timeoutMs, 30_000),
      signal: ctx.signal,
    });
    if (buffer.length > 20 && buffer.subarray(0, 15).toString("utf8").toLowerCase().includes("<!doctype")) {
      throw new ProviderRequestError("SubtitleCat 返回了网页而不是字幕文件");
    }
    const filename = (result.raw?.filename as string) || `${result.mediaTitle}.${result.language}.srt`;
    return { buffer, filename, format: "srt" };
  },

  async test(ctx: ProviderContext): Promise<ProviderTestResult> {
    const start = Date.now();
    try {
      const response = await httpRequest(`${BASE}/index.php?search=Dune`, {
        headers: HEADERS,
        timeoutMs: 10_000,
      });
      const html = await response.text();
      const count = load(html)("a[href*='/subs/']").length;
      return {
        ok: response.ok,
        message: response.ok ? `连接成功，找到 ${count} 个字幕链接` : `HTTP ${response.status}`,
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
