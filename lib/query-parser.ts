import type { ParsedQuery } from "./types";

const IMDB_RE = /\b(tt\d{7,10})\b/i;
const TMDB_RE = /\btmdb[:/\s-]?(\d{1,10})\b/i;
const SXXEXX_RE = /\bS(\d{1,2})[\s._-]?E(\d{1,4})\b/i;
const CN_SEASON_EP_RE = /第\s*(\d{1,3})\s*季\s*第\s*(\d{1,4})\s*[集话話]/;
const SEASON_EP_RE = /\bseason\s*(\d{1,3})\s*episode\s*(\d{1,4})\b/i;
const SEASON_RE = /\b(?:season|s)\s*(\d{1,3})\b/i;
const EPISODE_RE = /\b(?:episode|ep|e)\s*(\d{1,4})\b/i;
const YEAR_RE = /\b(19\d{2}|20\d{2})\b/;

export function parseQuery(rawInput: string): ParsedQuery {
  const raw = rawInput.trim().replace(/\s+/g, " ");
  let title = raw;
  let year: number | undefined;
  let season: number | undefined;
  let episode: number | undefined;
  let imdbId: string | undefined;
  let tmdbId: number | undefined;
  let type: ParsedQuery["type"] = "movie";

  const imdb = raw.match(IMDB_RE);
  if (imdb) {
    imdbId = imdb[1];
    title = title.replace(imdb[1], " ");
  }

  const tmdb = raw.match(TMDB_RE);
  if (tmdb) {
    tmdbId = Number(tmdb[1]);
    title = title.replace(tmdb[0], " ");
  }

  const sxxexx = raw.match(SXXEXX_RE);
  if (sxxexx) {
    season = Number(sxxexx[1]);
    episode = Number(sxxexx[2]);
    title = title.replace(sxxexx[0], " ");
  } else {
    const cn = raw.match(CN_SEASON_EP_RE);
    if (cn) {
      season = Number(cn[1]);
      episode = Number(cn[2]);
      title = title.replace(cn[0], " ");
    } else {
      const en = raw.match(SEASON_EP_RE);
      if (en) {
        season = Number(en[1]);
        episode = Number(en[2]);
        title = title.replace(en[0], " ");
      } else {
        const cnSeason = raw.match(/第\s*(\d{1,3})\s*季/);
        if (cnSeason) {
          season = Number(cnSeason[1]);
          title = title.replace(cnSeason[0], " ");
        }
        const cnEpisode = raw.match(/第\s*(\d{1,4})\s*[集话話]/);
        if (cnEpisode) {
          episode = Number(cnEpisode[1]);
          title = title.replace(cnEpisode[0], " ");
        }
        const seasonOnly = raw.match(SEASON_RE);
        if (seasonOnly && season === undefined) {
          season = Number(seasonOnly[1]);
          title = title.replace(seasonOnly[0], " ");
        }
        const episodeOnly = raw.match(EPISODE_RE);
        if (episodeOnly && episode === undefined) {
          episode = Number(episodeOnly[1]);
          title = title.replace(episodeOnly[0], " ");
        }
      }
    }
  }

  const yearMatch = title.match(YEAR_RE);
  if (yearMatch) {
    year = Number(yearMatch[1]);
    title = title.replace(yearMatch[0], " ");
  }

  if (season !== undefined || episode !== undefined) {
    type = "tv";
  }
  if (/(动漫|动画|anime|アニメ)/i.test(raw)) {
    type = "anime";
  }

  title = title
    .replace(/[\[\](){}（）【】「」《》]/g, " ")
    .replace(/\b(电影|movie|剧集|tv|series|字幕|subtitles?|sub)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!title) title = raw;

  return { raw, title, year, type, season, episode, imdbId, tmdbId };
}

export function queryNeedsTmdb(query: ParsedQuery): boolean {
  return !query.imdbId && !query.tmdbId;
}
