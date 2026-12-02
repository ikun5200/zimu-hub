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
import { languageLabel, normalizeLanguage, parseNumber, uniqueBy } from "../utils";

const BASE = "https://api.assrt.net/v1";

interface AssrtLangEntry {
  desc?: string;
  [key: string]: unknown;
}

interface AssrtSub {
  id?: number | string;
  native_name?: string | string[];
  videoname?: string;
  lang?: { langlist?: Record<string, AssrtLangEntry> };
  score?: number;
  subtype?: string;
  upload_time?: string;
  downloads?: number;
  download_count?: number;
}

interface AssrtSearchResponse {
  status?: number;
  errmsg?: string;
  sub?: { subs?: AssrtSub[] };
}

interface AssrtFile {
  f?: string;
  url?: string;
}

interface AssrtDetailSub {
  url?: string;
  filelist?: AssrtFile[];
}

interface AssrtDetailResponse {
  status?: number;
  errmsg?: string;
  sub?: { subs?: AssrtDetailSub[] };
}

interface AssrtQuotaResponse {
  status?: number;
  errmsg?: string;
  user?: { quota?: number };
}

function pickTitle(sub: AssrtSub, query: ParsedQuery): string {
  const native = sub.native_name;
  if (Array.isArray(native) && native.length) return native[0];
  if (typeof native === "string" && native.trim()) return native.trim();
  if (sub.videoname) return sub.videoname;
  return query.title;
}

function languageEntries(sub: AssrtSub): { code: string; label: string }[] {
  const langlist = sub.lang?.langlist || {};
  const entries: { code: string; label: string }[] = [];
  for (const [key, value] of Object.entries(langlist)) {
    const match = key.match(/^lang(\w+)$/i);
    if (!match) continue;
    const raw = match[1];
    const desc = value?.desc || "";
    const normalized = normalizeLanguage(raw);
    entries.push({
      code: normalized,
      label: desc || languageLabel(normalized),
    });
  }
  if (!entries.length) entries.push({ code: "unknown", label: "未知" });
  return entries;
}

export const assrtProvider: SubtitleProvider = {
  id: "assrt",
  name: "Assrt（射手网伪）",
  requiresKey: true,
  freeQuota: "20 次/分钟",
  docsUrl: "https://assrt.net/api/doc",
  keyUrl: "https://assrt.net/usercp.php",
  homepage: "https://assrt.net",
  category: "official",

  async search(query: ParsedQuery, ctx: ProviderContext): Promise<SubtitleResult[]> {
    const token = requireKey(ctx, "API Token");
    const keywords = [query.title];
    if (query.season !== undefined && query.episode !== undefined) {
      keywords.push(`S${String(query.season).padStart(2, "0")}E${String(query.episode).padStart(2, "0")}`);
    } else if (query.episode !== undefined) {
      keywords.push(`E${String(query.episode).padStart(2, "0")}`);
    }
    const params = new URLSearchParams({
      token,
      q: keywords.join(" "),
      is_file: "1",
      cnt: "15",
      pos: "0",
    });
    const { data } = await fetchJson<AssrtSearchResponse>(`${BASE}/sub/search?${params.toString()}`, {
      timeoutMs: ctx.timeoutMs,
      signal: ctx.signal,
    });
    if (data.status !== undefined && data.status !== 0) {
      throw new ProviderRequestError(data.errmsg || `Assrt 返回状态 ${data.status}`);
    }
    const subs = data.sub?.subs || [];
    const results: SubtitleResult[] = [];
    for (const sub of subs) {
      if (!sub.id) continue;
      const title = pickTitle(sub, query);
      for (const lang of languageEntries(sub)) {
        results.push({
          id: String(sub.id),
          provider: "assrt",
          providerName: "Assrt",
          mediaTitle: title,
          year: query.year,
          type: query.type || "movie",
          season: query.season,
          episode: query.episode,
          language: lang.code,
          languageLabel: lang.label,
          format: "unknown",
          release: sub.videoname,
          downloads: sub.downloads ?? sub.download_count,
          rating: sub.score,
          pageUrl: "https://assrt.net",
          downloadId: String(sub.id),
          raw: { subtype: sub.subtype },
        });
      }
    }
    return uniqueBy(results, (item) => `${item.id}:${item.language}`);
  },

  async download(result: SubtitleResult, ctx: ProviderContext): Promise<DownloadedSubtitle> {
    const token = requireKey(ctx, "API Token");
    const params = new URLSearchParams({ token, id: result.downloadId });
    const { data } = await fetchJson<AssrtDetailResponse>(`${BASE}/sub/detail?${params.toString()}`, {
      timeoutMs: ctx.timeoutMs,
      signal: ctx.signal,
    });
    if (data.status !== undefined && data.status !== 0) {
      throw new ProviderRequestError(data.errmsg || `Assrt 返回状态 ${data.status}`);
    }
    const sub = data.sub?.subs?.[0];
    if (!sub) throw new ProviderRequestError("Assrt 未返回字幕详情");

    let url = sub.url;
    if (!url && sub.filelist?.length) {
      const preferred = sub.filelist.find((file) => {
        const name = (file.f || "").toLowerCase();
        return name.endsWith(".srt") || name.endsWith(".ass") || name.endsWith(".ssa");
      });
      url = preferred?.url || sub.filelist[0]?.url;
    }
    if (!url) throw new ProviderRequestError("Assrt 未返回下载链接");

    const { buffer } = await fetchBuffer(url, {
      timeoutMs: Math.max(ctx.timeoutMs, 30_000),
      signal: ctx.signal,
    });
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
      const token = requireKey(ctx, "API Token");
      const params = new URLSearchParams({ token });
      const { data } = await fetchJson<AssrtQuotaResponse>(`${BASE}/user/quota?${params.toString()}`, {
        timeoutMs: 10_000,
      });
      if (data.status !== undefined && data.status !== 0) {
        return { ok: false, message: data.errmsg || `状态 ${data.status}`, ms: Date.now() - start };
      }
      return {
        ok: true,
        message: `连接成功，配额 ${parseNumber(data.user?.quota) ?? "未知"} 次/分钟`,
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
