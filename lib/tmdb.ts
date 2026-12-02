import type { ParsedQuery } from "./types";
import { fetchJson } from "./providers/base";
import { parseNumber } from "./utils";

const BASE = "https://api.themoviedb.org/3";

export interface TmdbMatch {
  tmdbId: number;
  mediaType: "movie" | "tv";
  title: string;
  titleEn?: string;
  year?: number;
  posterUrl?: string;
  overview?: string;
}

interface TmdbSearchResult {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string | null;
  overview?: string;
}

interface TmdbSearchResponse {
  results?: TmdbSearchResult[];
}

interface TmdbFindResponse {
  movie_results?: TmdbSearchResult[];
  tv_results?: TmdbSearchResult[];
}

function toMatch(item: TmdbSearchResult, mediaType: "movie" | "tv"): TmdbMatch {
  const date = item.release_date || item.first_air_date || "";
  return {
    tmdbId: item.id,
    mediaType,
    title: item.title || item.name || "",
    titleEn: item.original_title || item.original_name,
    year: date ? Number(date.slice(0, 4)) : undefined,
    posterUrl: item.poster_path ? `https://image.tmdb.org/t/p/w500${item.poster_path}` : undefined,
    overview: item.overview,
  };
}

export async function resolveTmdb(
  query: ParsedQuery,
  apiKey: string | undefined,
  timeoutMs = 10_000
): Promise<TmdbMatch | null> {
  if (!apiKey) return null;
  try {
    if (query.imdbId) {
      const { data } = await fetchJson<TmdbFindResponse>(
        `${BASE}/find/${encodeURIComponent(query.imdbId)}?external_source=imdb_id&language=zh-CN&api_key=${encodeURIComponent(apiKey)}`,
        { timeoutMs }
      );
      const movie = data.movie_results?.[0];
      const tv = data.tv_results?.[0];
      if (query.type === "movie" && movie) return toMatch(movie, "movie");
      if (tv) return toMatch(tv, "tv");
      if (movie) return toMatch(movie, "movie");
      return null;
    }

    const params = new URLSearchParams({
      api_key: apiKey,
      query: query.title,
      language: "zh-CN",
      include_adult: "false",
    });
    const { data } = await fetchJson<TmdbSearchResponse>(`${BASE}/search/multi?${params.toString()}`, {
      timeoutMs,
    });
    const results = (data.results || []).filter(
      (item) => item.media_type === "movie" || item.media_type === "tv"
    );
    if (!results.length) return null;

    const wantTv = query.type === "tv" || query.type === "anime";
    const preferred = results.find((item) =>
      wantTv ? item.media_type === "tv" : item.media_type === "movie"
    );
    const chosen = preferred || results[0];
    const mediaType = chosen.media_type === "tv" ? "tv" : "movie";

    if (query.year) {
      const withYear = results.find((item) => {
        const date = item.release_date || item.first_air_date || "";
        return date.startsWith(String(query.year)) && item.media_type === chosen.media_type;
      });
      if (withYear) return toMatch(withYear, mediaType);
    }
    return toMatch(chosen, mediaType);
  } catch {
    return null;
  }
}

export function tmdbYear(item: TmdbSearchResult): number | undefined {
  return parseNumber((item.release_date || item.first_air_date || "").slice(0, 4));
}
