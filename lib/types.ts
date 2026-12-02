export type SubtitleFormat = "srt" | "vtt" | "ass" | "ssa" | "sub" | "zip" | "unknown";

export type MediaType = "movie" | "tv" | "anime" | "unknown";

export interface ParsedQuery {
  raw: string;
  title: string;
  titleEn?: string;
  year?: number;
  type?: MediaType;
  season?: number;
  episode?: number;
  imdbId?: string;
  tmdbId?: number;
}

export interface SubtitleResult {
  id: string;
  provider: string;
  providerName: string;
  mediaTitle: string;
  mediaTitleEn?: string;
  year?: number;
  type: MediaType;
  season?: number;
  episode?: number;
  language: string;
  languageLabel: string;
  format: SubtitleFormat;
  release?: string;
  downloads?: number;
  rating?: number;
  hearingImpaired?: boolean;
  forced?: boolean;
  aiTranslated?: boolean;
  machineTranslated?: boolean;
  uploader?: string;
  pageUrl?: string;
  downloadId: string;
  sizeBytes?: number;
  score?: number;
  downloadToken?: string;
  raw?: Record<string, unknown>;
}

export interface LanguageFacet {
  code: string;
  label: string;
  count: number;
}

export interface SourceFacet {
  id: string;
  name: string;
  count: number;
}

export interface MediaGroup {
  key: string;
  title: string;
  titleEn?: string;
  year?: number;
  type: MediaType;
  season?: number;
  episode?: number;
  posterUrl?: string;
  overview?: string;
  subtitles: SubtitleResult[];
  languages: LanguageFacet[];
  sources: SourceFacet[];
}

export type SourceSearchState =
  | "ok"
  | "empty"
  | "error"
  | "timeout"
  | "disabled"
  | "no-key";

export interface SourceSearchStatus {
  id: string;
  name: string;
  state: SourceSearchState;
  count: number;
  ms: number;
  error?: string;
}

export interface SearchResponse {
  query: string;
  parsed: ParsedQuery;
  groups: MediaGroup[];
  sources: SourceSearchStatus[];
  tookMs: number;
  cached?: boolean;
}

export interface SourceConfig {
  id: string;
  enabled: boolean;
  apiKey?: string;
  username?: string;
  password?: string;
  config?: Record<string, string>;
}

export interface DownloadedSubtitle {
  buffer: Buffer;
  filename: string;
  format: SubtitleFormat;
}

export interface ProviderTestResult {
  ok: boolean;
  message: string;
  ms: number;
}

export interface ProviderContext {
  config: SourceConfig;
  timeoutMs: number;
  signal?: AbortSignal;
}

export interface SubtitleProvider {
  id: string;
  name: string;
  requiresKey: boolean;
  freeQuota?: string;
  docsUrl: string;
  keyUrl?: string;
  homepage?: string;
  category: "official" | "aggregator" | "scraper";
  search(query: ParsedQuery, ctx: ProviderContext): Promise<SubtitleResult[]>;
  download(result: SubtitleResult, ctx: ProviderContext): Promise<DownloadedSubtitle>;
  test?(ctx: ProviderContext): Promise<ProviderTestResult>;
}

export interface SourceDefinition {
  id: string;
  name: string;
  description: string;
  requiresKey: boolean;
  keyLabel?: string;
  freeQuota: string;
  docsUrl: string;
  keyUrl?: string;
  homepage?: string;
  category: "official" | "aggregator" | "scraper";
  defaultEnabled: boolean;
  priority: number;
  supports: string[];
}
