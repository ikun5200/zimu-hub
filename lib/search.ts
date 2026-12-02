import { getEncryptedSetting, getSourceConfigs, incrementSourceUsage, logSearch, getSearchCache, setSearchCache } from "./db";
import { createDownloadToken } from "./download-token";
import { PROVIDERS, isProviderConfigured } from "./providers";
import { ProviderConfigError } from "./providers/base";
import { SOURCE_MAP } from "./source-definitions";
import { resolveTmdb, type TmdbMatch } from "./tmdb";
import type {
  MediaGroup,
  MediaType,
  ParsedQuery,
  SearchResponse,
  SourceConfig,
  SourceSearchState,
  SourceSearchStatus,
  SubtitleResult,
} from "./types";
import {
  hashKey,
  inferEpisodeInfo,
  inferYear,
  languageLabel,
  languageRank,
  normalizeLanguage,
  normalizeTitle,
  truncate,
  uniqueBy,
  withTimeout,
} from "./utils";

export interface SearchOptions {
  languages?: string[];
  type?: MediaType;
  year?: number;
  season?: number;
  episode?: number;
  ipHash?: string;
  bypassCache?: boolean;
}

function redactError(message: string): string {
  return message
    .replace(/(api_key|token|key|apikey)=[^&\s]+/gi, "$1=***")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer ***")
    .slice(0, 240);
}

function providerTimeout(providerId: string): number {
  if (providerId === "subsource" || providerId === "gestdown") return 18_000;
  if (providerId === "subhd" || providerId === "subtitlecat") return 20_000;
  return 12_000;
}

function scoreResult(result: SubtitleResult, query: ParsedQuery): number {
  let score = (5 - languageRank(result.language)) * 10;
  if (result.downloads) score += Math.min(20, Math.log10(result.downloads + 1) * 6);
  if (result.format === "srt") score += 4;
  else if (result.format === "ass" || result.format === "ssa") score += 3;
  else if (result.format === "vtt") score += 2;
  const priority = SOURCE_MAP[result.provider]?.priority || 0;
  score += priority * 0.6;
  if (result.release) {
    const release = normalizeTitle(result.release);
    const title = normalizeTitle(query.title);
    if (title && release.includes(title)) score += 4;
  }
  if (result.year && query.year && result.year === query.year) score += 3;
  if (result.aiTranslated) score -= 2;
  if (result.machineTranslated) score -= 3;
  return score;
}

function groupKey(result: SubtitleResult, query: ParsedQuery): string {
  const title = normalizeTitle(result.mediaTitle || query.title) || normalizeTitle(query.title);
  const year = result.year || query.year || "";
  const type = result.type || "movie";
  const season = result.season ?? "";
  const episode = result.episode ?? "";
  return `${title}|${year}|${type}|${season}|${episode}`;
}

function buildGroup(
  key: string,
  results: SubtitleResult[],
  query: ParsedQuery,
  tmdb: TmdbMatch | null
): MediaGroup {
  const sorted = [...results].sort((a, b) => (b.score || 0) - (a.score || 0));
  const first = sorted[0];
  const title = first.mediaTitle || query.title;
  const normalized = normalizeTitle(title);
  const tmdbMatches =
    tmdb &&
    (normalizeTitle(tmdb.title) === normalized ||
      (tmdb.titleEn && normalizeTitle(tmdb.titleEn) === normalized) ||
      normalized.includes(normalizeTitle(tmdb.title)) ||
      normalizeTitle(tmdb.title).includes(normalized));

  const languageCounts = new Map<string, number>();
  const sourceCounts = new Map<string, number>();
  for (const result of sorted) {
    languageCounts.set(result.language, (languageCounts.get(result.language) || 0) + 1);
    sourceCounts.set(result.provider, (sourceCounts.get(result.provider) || 0) + 1);
  }

  return {
    key,
    title,
    titleEn: first.mediaTitleEn || (tmdbMatches ? tmdb?.titleEn : undefined),
    year: first.year || query.year,
    type: first.type || "movie",
    season: first.season,
    episode: first.episode,
    posterUrl: tmdbMatches ? tmdb?.posterUrl : undefined,
    overview: tmdbMatches ? tmdb?.overview : undefined,
    subtitles: sorted,
    languages: [...languageCounts.entries()]
      .map(([code, count]) => ({ code, label: languageLabel(code), count }))
      .sort((a, b) => languageRank(a.code) - languageRank(b.code)),
    sources: [...sourceCounts.entries()]
      .map(([id, count]) => ({ id, name: SOURCE_MAP[id]?.name || id, count }))
      .sort((a, b) => b.count - a.count),
  };
}

function normalizeResult(result: SubtitleResult, config: SourceConfig, query: ParsedQuery): SubtitleResult {
  const language = normalizeLanguage(result.language);
  const text = `${result.mediaTitle || ""} ${result.release || ""}`;
  const inferred = inferEpisodeInfo(text);
  const isScraper = config.id === "subhd" || config.id === "subtitlecat";

  let type = result.type;
  if (inferred.type === "tv") {
    type = query.type === "anime" ? "anime" : "tv";
  } else if (isScraper) {
    type = "movie";
  } else if (!type || type === "unknown") {
    type = query.type === "anime" ? "anime" : "movie";
  }

  let season = result.season ?? inferred.season;
  let episode = result.episode ?? inferred.episode;
  if (type !== "movie") {
    if (season === undefined && !isScraper && query.season !== undefined) season = query.season;
    if (episode === undefined && !isScraper && query.episode !== undefined) episode = query.episode;
  }

  return {
    ...result,
    provider: result.provider || config.id,
    providerName: result.providerName || SOURCE_MAP[config.id]?.name || config.id,
    language,
    languageLabel: result.languageLabel || languageLabel(language),
    format: result.format || "unknown",
    type,
    season,
    episode,
    year: result.year ?? inferYear(text) ?? (type === "movie" ? undefined : query.year),
    score: result.score || 0,
  };
}

function matchesLanguageFilter(result: SubtitleResult, languages?: string[]): boolean {
  if (!languages?.length) return true;
  const resultLang = normalizeLanguage(result.language);
  return languages.some((language) => {
    const normalized = normalizeLanguage(language);
    if (normalized === "zh") return resultLang.startsWith("zh");
    return resultLang === normalized;
  });
}

function matchesEpisodeFilter(result: SubtitleResult, query: ParsedQuery): boolean {
  if (query.season === undefined && query.episode === undefined) return true;
  // 明确搜某一集时，电影/衍生片不混进来
  if (result.type === "movie") return false;
  if (query.season !== undefined && result.season !== undefined && result.season !== query.season) {
    return false;
  }
  if (query.episode !== undefined && result.episode !== undefined && result.episode !== query.episode) {
    return false;
  }
  return true;
}

function matchesTitleFilter(result: SubtitleResult, query: ParsedQuery, providerId: string): boolean {
  // 抓取源的搜索质量参差，要求标题或发布名至少包含查询词
  if (providerId !== "subhd" && providerId !== "subtitlecat") return true;
  const wanted = normalizeTitle(query.title);
  if (!wanted) return true;
  const text = normalizeTitle(`${result.mediaTitle || ""} ${result.release || ""}`);
  if (!text) return false;
  return text.includes(wanted) || wanted.includes(text);
}

export async function searchAll(rawQuery: string, options: SearchOptions = {}): Promise<SearchResponse> {
  const started = Date.now();

  // 延迟导入，避免把 query parser 的纯函数和数据库耦合
  const { parseQuery } = await import("./query-parser");
  const query: ParsedQuery = { ...parseQuery(rawQuery) };
  if (options.type !== undefined) query.type = options.type;
  if (options.year !== undefined) query.year = options.year;
  if (options.season !== undefined) query.season = options.season;
  if (options.episode !== undefined) query.episode = options.episode;
  if (!query.title) query.title = query.raw;

  const configs = getSourceConfigs();
  const enabled = configs.filter((config) => config.enabled && PROVIDERS[config.id]);

  const cacheKey = hashKey(
    JSON.stringify({
      q: query,
      options: { languages: options.languages, type: options.type, year: options.year, season: options.season, episode: options.episode },
      sources: enabled.map((config) => `${config.id}:${Boolean(config.apiKey)}`),
    })
  );
  if (!options.bypassCache) {
    const cached = getSearchCache(cacheKey);
    if (cached) {
      try {
        const payload = JSON.parse(cached) as SearchResponse;
        return { ...payload, cached: true };
      } catch {
        // ignore broken cache
      }
    }
  }

  // 元数据：TMDB（Wyzie 必须有 ID；其他源用于海报/年份/类型纠正）
  const tmdbKey = getEncryptedSetting("tmdb_api_key");
  let tmdb: TmdbMatch | null = null;
  if (tmdbKey && (query.imdbId || query.tmdbId || query.title)) {
    tmdb = await resolveTmdb(query, tmdbKey, 8_000);
    if (tmdb) {
      if (!query.tmdbId) query.tmdbId = tmdb.tmdbId;
      if (!query.year) query.year = tmdb.year;
      if (!query.imdbId && query.title === query.raw && tmdb.title) {
        // 保留用户输入作为标题，避免把中文名替换成英文
      }
      if (tmdb.mediaType === "tv" && query.type !== "anime") {
        query.type = "tv";
      } else if (tmdb.mediaType === "movie" && query.type !== "anime") {
        query.type = "movie";
      }
      if (!query.title && tmdb.title) query.title = tmdb.title;
    }
  }

  const statuses: SourceSearchStatus[] = [];
  const allResults: SubtitleResult[] = [];

  await Promise.all(
    configs.map(async (config) => {
      const provider = PROVIDERS[config.id];
      if (!provider) return;

      if (!config.enabled) {
        statuses.push({ id: config.id, name: provider.name, state: "disabled", count: 0, ms: 0 });
        return;
      }
      if (!isProviderConfigured(provider, config)) {
        statuses.push({
          id: config.id,
          name: provider.name,
          state: "no-key",
          count: 0,
          ms: 0,
          error: "未配置 API Key",
        });
        return;
      }

      const sourceStarted = Date.now();
      incrementSourceUsage(config.id, "requests");
      try {
        const results = await withTimeout(
          provider.search(query, {
            config,
            timeoutMs: providerTimeout(config.id),
          }),
          providerTimeout(config.id) + 2_000,
          provider.name
        );
        const normalized = results
          .map((result) => normalizeResult(result, config, query))
          .filter((result) => matchesTitleFilter(result, query, config.id))
          .filter((result) => matchesLanguageFilter(result, options.languages))
          .filter((result) => matchesEpisodeFilter(result, query))
          .map((result) => ({ ...result, score: scoreResult(result, query) }));
        allResults.push(...normalized);
        statuses.push({
          id: config.id,
          name: provider.name,
          state: normalized.length ? "ok" : "empty",
          count: normalized.length,
          ms: Date.now() - sourceStarted,
        });
      } catch (error) {
        incrementSourceUsage(config.id, "errors");
        const message = error instanceof Error ? error.message : "未知错误";
        const state: SourceSearchState = /timed out|timeout|aborted/i.test(message) ? "timeout" : "error";
        statuses.push({
          id: config.id,
          name: provider.name,
          state,
          count: 0,
          ms: Date.now() - sourceStarted,
          error: error instanceof ProviderConfigError ? "未配置 API Key" : redactError(message),
        });
      }
    })
  );

  // 去重：同 provider + 同语言 + 同 release + 同格式只保留一条
  const deduped = uniqueBy(
    allResults,
    (result) =>
      `${result.provider}|${result.id}|${result.language}|${normalizeTitle(result.release || "")}|${result.format}`
  ).map((result) => ({ ...result, downloadToken: createDownloadToken(result) }));

  const groupsMap = new Map<string, SubtitleResult[]>();
  for (const result of deduped) {
    const key = groupKey(result, query);
    if (!groupsMap.has(key)) groupsMap.set(key, []);
    groupsMap.get(key)!.push(result);
  }

  const groups = [...groupsMap.entries()]
    .map(([key, results]) => buildGroup(key, results, query, tmdb))
    .sort((a, b) => {
      const aMax = Math.max(...a.subtitles.map((subtitle) => subtitle.score || 0));
      const bMax = Math.max(...b.subtitles.map((subtitle) => subtitle.score || 0));
      if (bMax !== aMax) return bMax - aMax;
      return b.subtitles.length - a.subtitles.length;
    });

  const tookMs = Date.now() - started;
  const response: SearchResponse = {
    query: rawQuery,
    parsed: query,
    groups,
    sources: statuses.sort((a, b) => {
      const order = (state: SourceSearchState) =>
        state === "ok" ? 0 : state === "empty" ? 1 : state === "no-key" ? 2 : state === "disabled" ? 4 : 3;
      return order(a.state) - order(b.state);
    }),
    tookMs,
  };

  if (statuses.some((status) => status.state === "ok")) {
    try {
      setSearchCache(cacheKey, rawQuery, JSON.stringify(response));
    } catch {
      // 缓存失败不影响搜索
    }
  }

  try {
    logSearch({
      query: rawQuery,
      parsed: query,
      resultCount: deduped.length,
      durationMs: tookMs,
      sources: statuses,
      ipHash: options.ipHash,
    });
  } catch {
    // 日志失败不影响搜索
  }

  return response;
}

export function sourceStatusSummary(response: SearchResponse): string {
  return response.sources
    .map((source) => `${source.name}: ${source.state}${source.error ? ` (${truncate(source.error, 60)})` : ""}`)
    .join(" · ");
}
