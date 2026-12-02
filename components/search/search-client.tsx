"use client";

import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Clock,
  ExternalLink,
  KeyRound,
  Languages,
  Package,
  RefreshCw,
  Search,
  SearchX,
  Settings,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { ThemeToggle } from "@/components/theme-toggle";
import { BatchBar } from "@/components/search/batch-bar";
import { HeroPreview } from "@/components/search/hero-preview";
import { PreviewModal, type PreviewState } from "@/components/search/preview-modal";
import { GroupCard } from "@/components/search/result-card";
import { cn } from "@/lib/cn";
import type { MediaGroup, SearchResponse, SourceSearchStatus, SubtitleResult } from "@/lib/types";

interface PublicSource {
  id: string;
  name: string;
  description: string;
  category: string;
  requiresKey: boolean;
  enabled: boolean;
  configured: boolean;
  freeQuota: string;
  docsUrl: string;
  keyUrl?: string;
  homepage?: string;
  health: { ok: boolean; message: string; ms: number; checkedAt: string } | null;
  usage: { requests: number; downloads: number; errors: number };
}

const TYPE_FILTERS = [
  { id: "all", label: "全部" },
  { id: "movie", label: "电影" },
  { id: "tv", label: "剧集" },
  { id: "anime", label: "动漫" },
] as const;

const LANGUAGE_FILTERS = [
  { id: "all", label: "全部语言" },
  { id: "zh", label: "中文" },
  { id: "zh-en", label: "中英" },
  { id: "en", label: "英文" },
  { id: "ja", label: "日文" },
  { id: "ko", label: "韩文" },
] as const;

const POPULAR = ["沙丘", "奥本海默", "权力的游戏", "进击的巨人", "老友记", "The Last of Us"];

function sourceStateLabel(state: SourceSearchStatus["state"]): string {
  switch (state) {
    case "ok":
      return "正常";
    case "empty":
      return "无结果";
    case "no-key":
      return "未配置";
    case "disabled":
      return "已禁用";
    case "timeout":
      return "超时";
    default:
      return "错误";
  }
}

function sourceStateVariant(state: SourceSearchStatus["state"]): "success" | "muted" | "warning" | "danger" {
  switch (state) {
    case "ok":
      return "success";
    case "no-key":
    case "timeout":
      return "warning";
    case "error":
      return "danger";
    default:
      return "muted";
  }
}

function sourceStatus(source: PublicSource) {
  if (!source.enabled) return { label: "已禁用", variant: "muted" as const, dot: "bg-muted" };
  if (source.configured) return { label: "已就绪", variant: "success" as const, dot: "bg-success" };
  if (source.requiresKey) return { label: "待配置", variant: "warning" as const, dot: "bg-warning" };
  return { label: "免 Key", variant: "default" as const, dot: "bg-success" };
}

function Dot() {
  return <span className="text-border-strong">·</span>;
}

function filterDisabledProviders(groups: MediaGroup[], disabled: Set<string>): MediaGroup[] {
  if (!disabled.size) return groups;

  return groups.flatMap((group) => {
    const subtitles = group.subtitles.filter((subtitle) => !disabled.has(subtitle.provider));
    if (subtitles.length === group.subtitles.length) return [group];
    if (!subtitles.length) return [];

    const languages = new Map<string, { code: string; label: string; count: number }>();
    const sources = new Map<string, { id: string; name: string; count: number }>();
    for (const subtitle of subtitles) {
      const language = languages.get(subtitle.language) || {
        code: subtitle.language,
        label: subtitle.languageLabel,
        count: 0,
      };
      language.count += 1;
      languages.set(subtitle.language, language);

      const source = sources.get(subtitle.provider) || {
        id: subtitle.provider,
        name: subtitle.providerName,
        count: 0,
      };
      source.count += 1;
      sources.set(subtitle.provider, source);
    }

    return [
      {
        ...group,
        subtitles,
        languages: [...languages.values()].sort((a, b) => b.count - a.count),
        sources: [...sources.values()].sort((a, b) => b.count - a.count),
      },
    ];
  });
}

function filenameFromDisposition(value: string | null): string | undefined {
  if (!value) return undefined;
  const utf8 = value.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8) {
    try {
      return decodeURIComponent(utf8[1]);
    } catch {
      // 回退到 ASCII filename
    }
  }
  const plain = value.match(/filename="([^"]+)"/i);
  return plain?.[1];
}

export function SearchClient({
  initialQuery = "",
  initialType = "all",
}: {
  initialQuery?: string;
  initialType?: string;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [activeQuery, setActiveQuery] = useState(initialQuery);
  const [typeFilter, setTypeFilter] = useState<string>(
    TYPE_FILTERS.some((item) => item.id === initialType) ? initialType : "all"
  );
  const [languageFilter, setLanguageFilter] = useState<string>("all");
  const [data, setData] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sources, setSources] = useState<PublicSource[]>([]);
  const [sourcePanelOpen, setSourcePanelOpen] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [batchFormat, setBatchFormat] = useState<string>("original");
  const [batchLoading, setBatchLoading] = useState(false);
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const initialRan = useRef(false);
  const downloadingRef = useRef<Set<string>>(new Set());

  const configuredCount = useMemo(
    () => sources.filter((source) => source.enabled && source.configured).length,
    [sources]
  );
  const enabledCount = useMemo(() => sources.filter((source) => source.enabled).length, [sources]);
  const needsSetup = sources.length > 0 && configuredCount === 0;

  const showHero = !data && !loading && !error;
  const showHeaderSearch = !showHero;

  const disabledProviders = useMemo(
    () => new Set(sources.filter((source) => !source.enabled).map((source) => source.id)),
    [sources]
  );
  const displayGroups = useMemo(
    () => (data ? filterDisabledProviders(data.groups, disabledProviders) : []),
    [data, disabledProviders]
  );

  const totalSubtitles = useMemo(
    () => displayGroups.reduce((sum, group) => sum + group.subtitles.length, 0),
    [displayGroups]
  );
  const languageCount = useMemo(() => {
    const codes = new Set<string>();
    for (const group of displayGroups) {
      for (const language of group.languages) codes.add(language.code);
    }
    return codes.size;
  }, [displayGroups]);

  const configChanged = useMemo(() => {
    if (!data || !sources.length) return false;
    const liveEnabled = new Map(sources.map((source) => [source.id, source.enabled]));
    return data.sources.some((source) => {
      const enabledNow = liveEnabled.get(source.id);
      if (enabledNow === undefined) return false;
      return enabledNow !== (source.state !== "disabled");
    });
  }, [data, sources]);

  const loadSources = useCallback(async () => {
    try {
      const response = await fetch("/api/sources", { cache: "no-store" });
      const payload = (await response.json()) as { sources?: PublicSource[] };
      setSources(payload.sources || []);
    } catch {
      // 忽略网络错误，保留上一次状态
    }
  }, []);

  useEffect(() => {
    void loadSources();
  }, [loadSources]);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") void loadSources();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [loadSources]);

  const runSearch = useCallback(
    async (rawQuery: string, nextType = typeFilter, nextLanguage = languageFilter) => {
      const trimmed = rawQuery.trim();
      if (trimmed.length < 2) {
        toast.error("请输入至少 2 个字符");
        return;
      }
      setLoading(true);
      setError(null);
      setActiveQuery(trimmed);
      setSelected(new Set());
      setSourcePanelOpen(false);
      window.scrollTo({ top: 0, behavior: "auto" });

      const params = new URLSearchParams({ q: trimmed });
      if (nextType !== "all") params.set("type", nextType);
      if (nextLanguage !== "all") params.set("languages", nextLanguage);
      try {
        const response = await fetch(`/api/search?${params.toString()}`, { cache: "no-store" });
        const payload = (await response.json()) as SearchResponse & { error?: string };
        if (!response.ok) {
          throw new Error(payload.error || "搜索失败");
        }
        setData(payload);
        if (payload.groups.length) {
          setExpanded(new Set([payload.groups[0].key]));
        }
        window.history.replaceState(null, "", `/search?${params.toString()}`);
      } catch (err) {
        setError(err instanceof Error ? err.message : "搜索失败");
        setData(null);
      } finally {
        setLoading(false);
      }
    },
    [languageFilter, typeFilter]
  );

  useEffect(() => {
    if (initialRan.current) return;
    initialRan.current = true;
    if (initialQuery.trim().length >= 2) {
      runSearch(initialQuery);
    }
  }, [initialQuery, runSearch]);

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    runSearch(query);
    (document.activeElement as HTMLElement | null)?.blur();
  };

  const onTypeChange = (next: string) => {
    setTypeFilter(next);
    if (activeQuery) runSearch(activeQuery, next, languageFilter);
  };

  const onLanguageChange = (next: string) => {
    setLanguageFilter(next);
    if (activeQuery) runSearch(activeQuery, typeFilter, next);
  };

  const toggleGroup = (key: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleSelected = (token: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(token)) next.delete(token);
      else next.add(token);
      return next;
    });
  };

  const downloadOne = async (result: SubtitleResult) => {
    if (!result.downloadToken) {
      toast.error("下载链接缺失，请重新搜索");
      return;
    }
    const token = result.downloadToken;
    if (downloadingRef.current.has(token)) return;
    downloadingRef.current.add(token);
    const loadingId = toast.loading(`正在下载：${result.providerName} · ${result.languageLabel}`);

    try {
      const response = await fetch(
        `/api/download?token=${encodeURIComponent(token)}&format=original`,
        { cache: "no-store" }
      );
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(payload.error || `下载失败（HTTP ${response.status}）`);
      }
      const blob = await response.blob();
      if (!blob.size) throw new Error("字幕源返回了空文件");

      const filename =
        filenameFromDisposition(response.headers.get("content-disposition")) ||
        `${result.mediaTitle || "subtitle"}.${result.format === "unknown" ? "srt" : result.format}`;
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      toast.success(`已下载：${result.providerName} · ${result.languageLabel}`, { id: loadingId });
    } catch (err) {
      const message = err instanceof Error ? err.message : "未知错误";
      toast.error(`${result.providerName} 下载失败：${message}`, {
        id: loadingId,
        duration: 8000,
      });
    } finally {
      downloadingRef.current.delete(token);
    }
  };

  const openPreview = async (result: SubtitleResult) => {
    if (!result.downloadToken) {
      toast.error("预览链接缺失，请重新搜索");
      return;
    }
    setPreview({ result, loading: true });
    try {
      const response = await fetch(`/api/preview?token=${encodeURIComponent(result.downloadToken)}`);
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "预览失败");
      setPreview({ result, loading: false, data: payload });
    } catch (err) {
      setPreview({
        result,
        loading: false,
        error: err instanceof Error ? err.message : "预览失败",
      });
    }
  };

  const batchDownload = async () => {
    if (!selected.size) return;
    setBatchLoading(true);
    try {
      const response = await fetch("/api/download/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tokens: [...selected], format: batchFormat }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || "打包下载失败");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `zimu-hub-subtitles-${Date.now()}.zip`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.success(`已打包 ${selected.size} 条字幕`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "打包下载失败");
    } finally {
      setBatchLoading(false);
    }
  };

  return (
    <div className={cn("min-h-dvh bg-bg", selected.size ? "pb-28" : "")}>
      <header className="sticky top-0 z-40 border-b border-border bg-bg/75 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
          <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label="字幕汇聚首页">
            <span className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-accent text-white shadow-[inset_0_1px_0_rgba(255,255,255,.2),0_8px_20px_-10px_rgba(229,9,20,.9)]">
              <Languages className="h-[18px] w-[18px]" strokeWidth={2.2} />
            </span>
            <span
              className={cn(
                "flex-col leading-none",
                showHeaderSearch ? "hidden sm:flex" : "flex"
              )}
            >
              <span className="text-[15px] font-semibold tracking-tight">字幕汇聚</span>
              <span className="mt-1 text-[9px] font-medium uppercase tracking-[0.24em] text-muted">
                Zimu Hub
              </span>
            </span>
          </Link>

          {showHeaderSearch ? (
            <form
              onSubmit={onSubmit}
              className="ml-1 flex h-10 min-w-0 flex-1 items-center gap-1 rounded-xl border border-border bg-surface/70 pl-3 pr-1 transition-[border-color,background-color] duration-200 focus-within:border-[var(--accent-border)] focus-within:bg-surface"
            >
              <Search className="h-4 w-4 shrink-0 text-muted" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="片名 / S01E01 / IMDb ID"
                aria-label="搜索字幕"
                enterKeyHint="search"
                className="h-full min-w-0 flex-1 bg-transparent px-2 text-sm text-text outline-none placeholder:text-muted"
              />
              <button type="submit" className="btn btn-primary btn-sm h-9 shrink-0 px-3">
                搜索
              </button>
            </form>
          ) : (
            <div className="flex-1" />
          )}

          <ThemeToggle />
          <Link
            href="/admin"
            className="btn btn-outline btn-icon hidden shrink-0 sm:inline-flex"
            aria-label="管理后台"
            title="管理后台"
          >
            <Settings className="h-4 w-4" />
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        {showHero ? (
          <>
            <section className="relative isolate overflow-hidden pb-14 pt-10 sm:pt-16 lg:pb-20 lg:pt-20">
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
                <div className="absolute left-1/2 top-[-220px] h-[520px] w-[860px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(229,9,20,.2),transparent)] blur-2xl" />
                <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,.032)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,.032)_1px,transparent_1px)] [background-size:72px_72px] [mask-image:radial-gradient(ellipse_at_top,black,transparent_72%)]" />
              </div>

              <div className="grid items-center gap-12 lg:grid-cols-[1.04fr_.96fr] lg:gap-16">
                <div>
                  <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface/55 px-3 py-1.5 text-[11px] font-medium text-soft backdrop-blur">
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="absolute inline-flex h-full w-full rounded-full bg-accent opacity-40" />
                      <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
                    </span>
                    {enabledCount ? `${enabledCount} 个字幕源实时聚合` : "多源字幕聚合"}
                    <span className="text-muted">·</span>
                    <span className="text-muted">中文优先</span>
                  </div>

                  <h1 className="mt-6 text-[clamp(2.6rem,6.2vw,4.7rem)] font-semibold leading-[0.98] tracking-[-0.035em]">
                    一次搜索，
                    <span className="text-gradient mt-1 block">找遍所有字幕源</span>
                  </h1>

                  <p className="mt-5 max-w-xl text-pretty text-sm leading-7 text-muted sm:text-[15px]">
                    聚合 OpenSubtitles、SubDL、SubSource、Wyzie、Assrt、Jimaku、Gestdown
                    等字幕库，自动去重、中文优先排序，支持在线预览、格式转换和批量打包。
                  </p>

                  <form onSubmit={onSubmit} className="mt-8 max-w-xl">
                    <div className="flex h-14 items-center gap-2 rounded-2xl border border-border bg-surface/80 p-1.5 pl-4 shadow-[0_24px_60px_-40px_rgba(0,0,0,.9)] backdrop-blur transition-[border-color,box-shadow] duration-200 focus-within:border-[var(--accent-border)] focus-within:ring-4 focus-within:ring-[var(--ring)]">
                      <Search className="h-5 w-5 shrink-0 text-muted" />
                      <input
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder="片名 / S01E01 / IMDb ID"
                        aria-label="搜索字幕"
                        enterKeyHint="search"
                        className="h-full min-w-0 flex-1 bg-transparent text-base text-text outline-none placeholder:text-muted"
                      />
                      <button type="submit" className="btn btn-primary h-11 shrink-0 rounded-xl px-5">
                        搜索
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  </form>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <span className="text-xs text-muted">试试</span>
                    {POPULAR.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => {
                          setQuery(item);
                          runSearch(item);
                        }}
                        className="chip chip-soft"
                      >
                        {item}
                      </button>
                    ))}
                  </div>

                  {needsSetup ? (
                    <div className="mt-6 max-w-xl rounded-2xl border border-[color:var(--warning-soft)] bg-[var(--warning-soft)] p-4">
                      <div className="flex items-start gap-3">
                        <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                        <div>
                          <div className="text-sm font-medium text-warning">还没有配置字幕源 API Key</div>
                          <p className="mt-1 text-xs leading-5 text-muted">
                            当前只有 Gestdown 等无需 Key 的源可用。填入 OpenSubtitles、SubDL、
                            SubSource、Wyzie、Assrt、Jimaku 的 Key 后即可解锁全部源。
                          </p>
                          <Link href="/admin/sources" className="btn btn-secondary btn-sm mt-3">
                            去配置 <ExternalLink className="h-3 w-3" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  ) : null}

                  <div className="mt-8 grid grid-cols-2 gap-2 border-t border-border-soft pt-5 text-[11px] text-muted sm:flex sm:flex-wrap sm:items-center sm:gap-x-5 sm:gap-y-2">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5 text-success" /> 官方 API 优先
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Languages className="h-3.5 w-3.5 text-accent-fg" /> 中文优先排序
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Package className="h-3.5 w-3.5 text-soft" /> SRT / VTT / ASS
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-warning" /> 自动去重
                    </span>
                  </div>
                </div>

                <HeroPreview />
              </div>
            </section>

            <section className="border-t border-border py-12 sm:py-16">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold tracking-tight">已接入的字幕源</h2>
                  <p className="mt-1 text-xs text-muted">
                    {sources.length
                      ? `${enabledCount} 个已启用 · ${configuredCount} 个已配置`
                      : "正在读取字幕源状态…"}
                  </p>
                </div>
                <Link
                  href="/admin/sources"
                  className="text-xs font-medium text-muted transition-colors hover:text-text"
                >
                  管理字幕源 →
                </Link>
              </div>

              <div className="mt-5 grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
                {sources.length
                  ? sources.map((source) => {
                      const status = sourceStatus(source);
                      return (
                        <div key={source.id} className="flex items-start justify-between gap-3 bg-surface p-4">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-sm font-medium">
                              <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", status.dot)} />
                              <span className="truncate">{source.name}</span>
                            </div>
                            <p className="mt-1 line-clamp-1 text-[11px] text-muted">{source.freeQuota}</p>
                          </div>
                          <Badge variant={status.variant} className="shrink-0">
                            {status.label}
                          </Badge>
                        </div>
                      );
                    })
                  : Array.from({ length: 6 }).map((_, index) => (
                      <div key={index} className="space-y-2 bg-surface p-4">
                        <Skeleton className="h-4 w-28" />
                        <Skeleton className="h-3 w-40" />
                      </div>
                    ))}
              </div>
            </section>
          </>
        ) : null}

        {loading ? (
          <section className="py-8 sm:py-10">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface">
                <Spinner className="text-accent" />
              </span>
              <div>
                <div className="text-sm font-medium">正在并行搜索…</div>
                <div className="mt-0.5 text-xs text-muted">
                  同时查询 {enabledCount || 9} 个字幕源，通常 1–3 秒
                </div>
              </div>
            </div>
            <div className="mt-6 space-y-4">
              {[0, 1, 2].map((item) => (
                <div key={item} className="card p-3.5 sm:p-5">
                  <div className="flex gap-4">
                    <Skeleton className="h-[96px] w-[68px] shrink-0 sm:h-[124px] sm:w-[88px]" />
                    <div className="flex-1 space-y-2.5 py-1">
                      <Skeleton className="h-5 w-1/2" />
                      <Skeleton className="h-3.5 w-1/3" />
                      <Skeleton className="h-3.5 w-2/3" />
                      <Skeleton className="h-6 w-40 rounded-full" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {error ? (
          <div className="my-8 card p-5">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--danger-soft)] text-danger">
                <AlertCircle className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-medium">搜索失败</div>
                <p className="mt-1 text-sm leading-6 text-muted">{error}</p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  onClick={() => runSearch(activeQuery || query)}
                >
                  <RefreshCw className="h-3.5 w-3.5" /> 重试
                </Button>
              </div>
            </div>
          </div>
        ) : null}

        {data && !loading ? (
          <section className="py-7 sm:py-9">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.2em] text-muted">
                  <span>搜索结果</span>
                  <span className="text-border-strong">·</span>
                  <span>{displayGroups.length} 部影片</span>
                </div>
                <h1 className="mt-2 truncate text-3xl font-semibold tracking-tight sm:text-4xl">
                  {data.parsed.title || activeQuery}
                  {data.parsed.year ? (
                    <span className="ml-2 font-normal text-muted">{data.parsed.year}</span>
                  ) : null}
                </h1>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                  <span className="tabular-nums">{totalSubtitles} 条字幕</span>
                  <Dot />
                  <span className="tabular-nums">{languageCount} 种语言</span>
                  <Dot />
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Clock className="h-3 w-3" /> {(data.tookMs / 1000).toFixed(1)}s
                  </span>
                  {data.cached ? <Badge variant="muted">缓存</Badge> : null}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSourcePanelOpen((open) => !open)}
                  aria-expanded={sourcePanelOpen}
                >
                  <Activity className="h-3.5 w-3.5" /> 源状态
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => runSearch(activeQuery, typeFilter, languageFilter)}
                >
                  <RefreshCw className="h-3.5 w-3.5" /> 重新搜索
                </Button>
              </div>
            </div>

            {configChanged ? (
              <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-[var(--warning-soft)] px-3 py-2 text-[11px] text-warning">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span className="flex-1">字幕源配置已更新，已按最新配置隐藏禁用源的结果。</span>
                <button
                  type="button"
                  onClick={() => runSearch(activeQuery, typeFilter, languageFilter)}
                  className="font-medium underline underline-offset-2 transition-opacity hover:opacity-80"
                >
                  重新搜索
                </button>
              </div>
            ) : null}

            <div className="mt-5 flex flex-col gap-2 border-y border-border-soft py-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="no-scrollbar -mx-4 flex items-center gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:px-0">
                {TYPE_FILTERS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onTypeChange(item.id)}
                    className="chip"
                    data-active={typeFilter === item.id}
                    aria-pressed={typeFilter === item.id}
                  >
                    {item.label}
                  </button>
                ))}
                <span className="mx-1 h-5 w-px shrink-0 bg-border" />
                {LANGUAGE_FILTERS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onLanguageChange(item.id)}
                    className="chip"
                    data-active={languageFilter === item.id}
                    data-tone="accent"
                    aria-pressed={languageFilter === item.id}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <div className="hidden shrink-0 items-center gap-1.5 text-[11px] text-muted lg:flex">
                <Languages className="h-3.5 w-3.5" /> 中文优先排序
              </div>
            </div>

            {sourcePanelOpen ? (
              <div className="mt-3 grid gap-1 rounded-2xl border border-border bg-surface p-2 sm:grid-cols-2 lg:grid-cols-3">
                {data.sources.map((source) => (
                  <div
                    key={source.id}
                    className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 transition-colors hover:bg-surface-2"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium">{source.name}</div>
                      <div className="mt-0.5 truncate text-[10px] text-muted">
                        {source.state === "disabled"
                          ? "不参与搜索"
                          : source.error || `${source.count} 条 · ${source.ms}ms`}
                      </div>
                    </div>
                    <Badge variant={sourceStateVariant(source.state)} className="shrink-0">
                      {sourceStateLabel(source.state)}
                    </Badge>
                  </div>
                ))}
              </div>
            ) : null}

            {displayGroups.length ? (
              <div className="mt-6 space-y-4">
                {displayGroups.map((group, groupIndex) => (
                  <GroupCard
                    key={group.key}
                    group={group}
                    index={groupIndex}
                    expanded={expanded.has(group.key)}
                    onToggle={() => toggleGroup(group.key)}
                    selected={selected}
                    onToggleSelect={toggleSelected}
                    onDownload={downloadOne}
                    onPreview={openPreview}
                  />
                ))}
              </div>
            ) : (
              <div className="mt-6 card px-6 py-10 text-center sm:px-10 sm:py-14">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-2 text-muted">
                  <SearchX className="h-5 w-5" />
                </div>
                <h2 className="mt-4 text-lg font-semibold tracking-tight">没有找到字幕</h2>
                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
                  换个片名、去掉年份/季集再试，或直接搜索 IMDb ID（tt 开头）。也可以展开「源状态」查看哪些源出错。
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {data.sources
                    .filter((source) => source.state === "no-key")
                    .map((source) => (
                      <Link
                        key={source.id}
                        href="/admin/sources"
                        className="chip border-[color:var(--warning-soft)] bg-[var(--warning-soft)] text-warning"
                      >
                        {source.name} 未配置 Key
                      </Link>
                    ))}
                </div>
              </div>
            )}
          </section>
        ) : null}
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="max-w-xl leading-5">
            字幕版权归原上传者/字幕组所有。本站仅聚合公开接口，请遵守各源服务条款。
          </p>
          <div className="flex items-center gap-5">
            <Link href="/admin" className="transition-colors hover:text-text">
              管理后台
            </Link>
            <a
              href="https://github.com/ikun5200/zimu-hub"
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-text"
            >
              GitHub
            </a>
          </div>
        </div>
      </footer>

      <BatchBar
        count={selected.size}
        format={batchFormat}
        onFormatChange={setBatchFormat}
        loading={batchLoading}
        onDownload={batchDownload}
        onClear={() => setSelected(new Set())}
      />

      <PreviewModal preview={preview} onClose={() => setPreview(null)} onDownload={downloadOne} />
    </div>
  );
}
