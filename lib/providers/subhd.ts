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
  fetchJson,
  guessFormatFromFilename,
  httpRequest,
} from "./base";
import { extractSubtitleFromArchive } from "../subtitles/archive";
import { inferEpisodeInfo, inferYear, languageLabel, normalizeLanguage } from "../utils";

const BASES = ["https://subhd.tv", "https://subhd.me", "https://subhdtw.com"];
const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const HEADERS = {
  "User-Agent": UA,
  Accept: "text/html,application/xhtml+xml",
  "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
};

function mapLanguageTag(tag: string): string {
  const text = tag.trim();
  if (/双语|中英|雙語/.test(text)) return "zh-en";
  if (/简体|简中|簡體/.test(text)) return "zh-cn";
  if (/繁体|繁中|繁體/.test(text)) return "zh-tw";
  if (/英语|英文|English/i.test(text)) return "en";
  if (/日语|日文|日本語/.test(text)) return "ja";
  if (/韩语|韩文|한국어/.test(text)) return "ko";
  return normalizeLanguage(text);
}

function parseSid(href: string | undefined): string | null {
  if (!href) return null;
  const match = href.match(/^\/a\/([A-Za-z0-9]+)/);
  return match ? match[1] : null;
}

export const subhdProvider: SubtitleProvider = {
  id: "subhd",
  name: "SubHD",
  requiresKey: false,
  freeQuota: "免费；抓取源，下载可能需要微信验证",
  docsUrl: "https://subhd.tv",
  homepage: "https://subhd.tv",
  category: "scraper",

  async search(query: ParsedQuery, ctx: ProviderContext): Promise<SubtitleResult[]> {
    for (const base of BASES) {
      try {
        const searchUrl = `${base}/search/${encodeURIComponent(query.title)}`;
        const response = await httpRequest(searchUrl, {
          headers: { ...HEADERS, Referer: `${base}/` },
          timeoutMs: ctx.timeoutMs,
          signal: ctx.signal,
        });
        if (!response.ok) continue;
        const html = await response.text();
        const $ = load(html);
        const results: SubtitleResult[] = [];

        $(".bg-white.shadow-sm.rounded-3.mb-4").each((_, element) => {
          const card = $(element);
          const link = card.find(".float-start.f16.fw-bold a").first();
          const sid = parseSid(link.attr("href"));
          if (!sid) return;
          const title = link.text().trim() || query.title;
          const release = card.find(".view-text.text-secondary a").first().text().trim();
          const tags = card
            .find(".text-truncate.py-2.f11 .fw-bold")
            .map((_, tag) => $(tag).text().trim())
            .get()
            .filter(Boolean);
          const formatText = card
            .find(".text-truncate.py-2.f11 .text-secondary")
            .first()
            .text()
            .trim();
          const format = guessFormatFromFilename(`x.${formatText.toLowerCase()}`);
          const languages = tags.length ? tags.map(mapLanguageTag) : ["zh-cn"];
          const uniqueLanguages = [...new Set(languages)];
          const episodeInfo = inferEpisodeInfo(`${title} ${release}`);
          const year = inferYear(`${title} ${release}`);

          for (const language of uniqueLanguages) {
            results.push({
              id: `${sid}:${language}`,
              provider: "subhd",
              providerName: "SubHD",
              mediaTitle: title,
              year: year ?? query.year,
              type: episodeInfo.type ? (query.type === "anime" ? "anime" : "tv") : "movie",
              season: episodeInfo.season,
              episode: episodeInfo.episode,
              language,
              languageLabel: languageLabel(language),
              format: format === "unknown" ? "srt" : format,
              release,
              pageUrl: `${base}/a/${sid}`,
              downloadId: sid,
              raw: { sid, tags, formatText, base },
            });
          }
        });

        if (results.length) return results.slice(0, 40);
      } catch {
        // 换下一个镜像域名
      }
    }
    return [];
  },

  async download(result: SubtitleResult, ctx: ProviderContext): Promise<DownloadedSubtitle> {
    const sid = result.downloadId;
    if (!/^[A-Za-z0-9]+$/.test(sid)) throw new ProviderRequestError("SubHD 字幕 ID 无效");
    const base = (result.raw?.base as string) || BASES[0];
    const referer = `${base}/a/${sid}`;
    const prepare = await fetchJson<{ success?: boolean; url?: string; msg?: string }>(
      `${base}/api/sub/prepare-download`,
      {
        method: "POST",
        headers: {
          ...HEADERS,
          "Content-Type": "application/json",
          Referer: referer,
          Accept: "application/json",
        },
        body: JSON.stringify({ sid }),
        timeoutMs: ctx.timeoutMs,
        signal: ctx.signal,
      }
    );
    if (!prepare.data.success || !prepare.data.url || !prepare.data.url.startsWith("/down/")) {
      throw new ProviderRequestError(prepare.data.msg || "SubHD 准备下载失败");
    }
    const { buffer } = await fetchBuffer(`${base}${prepare.data.url}`, {
      headers: { ...HEADERS, Referer: referer, Accept: "*/*" },
      timeoutMs: Math.max(ctx.timeoutMs, 30_000),
      signal: ctx.signal,
    });
    if (buffer.length > 20 && buffer.subarray(0, 15).toString("utf8").toLowerCase().includes("<!doctype")) {
      throw new ProviderRequestError("SubHD 需要微信验证或今日下载次数已达上限，请明天再试");
    }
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
    for (const base of BASES) {
      try {
        const response = await httpRequest(`${base}/search/${encodeURIComponent("沙丘")}`, {
          headers: { ...HEADERS, Referer: `${base}/` },
          timeoutMs: 10_000,
        });
        const html = await response.text();
        const count = load(html)(".bg-white.shadow-sm.rounded-3.mb-4").length;
        if (response.ok && count > 0) {
          return {
            ok: true,
            message: `连接成功（${base}），找到 ${count} 个结果卡片`,
            ms: Date.now() - start,
          };
        }
      } catch {
        // 尝试下一个域名
      }
    }
    return {
      ok: false,
      message: "所有 SubHD 镜像域名均未返回有效结果",
      ms: Date.now() - start,
    };
  },
};
