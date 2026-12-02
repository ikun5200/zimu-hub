"use client";

import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Eye,
  ExternalLink,
  Film,
  KeyRound,
  Languages,
  Loader2,
  Package,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Tv,
  WifiOff,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { ThemeToggle } from "@/components/theme-toggle";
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

interface PreviewState {
  result: SubtitleResult;
  loading: boolean;
  error?: string;
  data?: {
    filename: string;
    format: string;
    encoding: string;
    totalCues: number;
    cues: { index: number; start: number; end: number; startText: string; endText: string; text: string }[];
  };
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

const FORMAT_OPTIONS = [
  { id: "original", label: "原格式" },
  { id: "srt", label: "SRT" },
  { id: "vtt", label: "VTT" },
  { id: "ass", label: "ASS" },
] as const;

function sourceStateLabel(state: SourceSearchStatus["state"]): string {
  switch (state) {
    case "ok":
      return "正常";
    case "empty":
      return "无结果";
    case "no-key":
      return "未配置 Key";
    case "disabled":
      return "已关闭";
    case "timeout":
      return "超时";
    default:
      return "错误";
  }
}

function sourceStateClass(state: SourceSearchStatus["state"]): string {
  switch (state) {
    case "ok":
      return "bg-emerald-500/15 text-emerald-400";
    case "empty":
      return "bg-surface-2 text-muted";
    case "no-key":
      return "bg-amber-500/15 text-amber-400";
    case "disabled":
      return "bg-surface-2 text-muted";
    default:
      return "bg-red-500/15 text-red-400";
  }
}

function typeIcon(type: MediaGroup["type"]) {
  if (type === "tv" || type === "anime") return <Tv className="h-3.5 w-3.5" />;
  return <Film className="h-3.5 w-3.5" />;
}

function typeLabel(type: MediaGroup["type"]): string {
  if (type === "tv") return "剧集";
  if (type === "anime") return "动漫";
  if (type === "movie") return "电影";
  return "影视";
}

function posterGradient(title: string): string {
  const palettes = [
    "linear-gradient(145deg,#7f1d1d,#1c1917 60%,#09090b)",
    "linear-gradient(145deg,#1e3a8a,#111827 60%,#09090b)",
    "linear-gradient(145deg,#065f46,#111827 60%,#09090b)",
    "linear-gradient(145deg,#7c2d12,#1c1917 60%,#09090b)",
    "linear-gradient(145deg,#581c87,#111827 60%,#09090b)",
    "linear-gradient(145deg,#9f1239,#1c1917 60%,#09090b)",
  ];
  let hash = 0;
  for (let i = 0; i < title.length; i++) hash = (hash * 31 + title.charCodeAt(i)) >>> 0;
  return palettes[hash % palettes.length];
}

function formatDownloads(value?: number): string {
  if (!value) return "";
  if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
  if (value >= 1000) return `${(value / 1000).toFixed(1)}k`;
  return String(value);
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
  const inputRef = useRef<HTMLInputElement>(null);

  const configuredCount = useMemo(
    () => sources.filter((source) => source.enabled && source.configured).length,
    [sources]
  );
  const enabledCount = useMemo(() => sources.filter((source) => source.enabled).length, [sources]);
  const needsSetup = sources.length > 0 && configuredCount === 0;

  useEffect(() => {
    fetch("/api/sources")
      .then((response) => response.json())
      .then((payload: { sources?: PublicSource[] }) => setSources(payload.sources || []))
      .catch(() => undefined);
  }, []);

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
        const url = `/search?${params.toString()}`;
        window.history.replaceState(null, "", url);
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
    inputRef.current?.blur();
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

  const downloadOne = (result: SubtitleResult) => {
    if (!result.downloadToken) {
      toast.error("下载链接缺失，请重新搜索");
      return;
    }
    const anchor = document.createElement("a");
    anchor.href = `/api/download?token=${encodeURIComponent(result.downloadToken)}&format=original`;
    anchor.rel = "noopener";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    toast.success(`开始下载：${result.mediaTitle}`);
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

  const aggregateLanguages = useMemo(() => {
    if (!data) return [];
    const map = new Map<string, { code: string; label: string; count: number }>();
    for (const group of data.groups) {
      for (const language of group.languages) {
        const existing = map.get(language.code);
        if (existing) existing.count += language.count;
        else map.set(language.code, { ...language });
      }
    }
    return [...map.values()].sort((a, b) => b.count - a.count).slice(0, 8);
  }, [data]);

  return (
    <div className="min-h-dvh bg-bg pb-28">
      <header className="sticky top-0 z-40 border-b border-border bg-bg/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-white shadow-[0_8px_24px_var(--ring)]">
              <Languages className="h-[18px] w-[18px]" />
            </span>
            <span className="hidden text-base font-semibold tracking-tight sm:block">字幕汇聚</span>
          </Link>
          <form onSubmit={onSubmit} className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜电影 / 剧集 / 动漫，支持 tt 开头的 IMDb ID"
              className="focus-ring h-11 w-full rounded-xl border border-border bg-surface pl-10 pr-20 text-sm text-text placeholder:text-muted"
              enterKeyHint="search"
            />
            <button
              type="submit"
              className="pressable absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg bg-accent px-3.5 py-1.5 text-xs font-semibold text-white"
            >
              搜索
            </button>
          </form>
          <ThemeToggle className="shrink-0" />
          <Link
            href="/admin"
            className="pressable focus-ring hidden h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface text-muted hover:text-text sm:inline-flex"
            title="管理后台"
          >
            <Settings className="h-4 w-4" />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6">
        {!data && !loading ? (
          <section className="hero-glow -mx-4 px-4 pb-10 pt-12 sm:-mx-6 sm:px-6 sm:pt-16">
            <div className="mx-auto max-w-3xl text-center">
              <Badge variant="accent" className="mb-5">
                <Sparkles className="h-3 w-3" /> 多源聚合 · 中文优先
              </Badge>
              <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-6xl">
                一次搜索，
                <span className="text-accent">找遍所有字幕源</span>
              </h1>
              <p className="mx-auto mt-4 max-w-xl text-sm leading-6 text-muted sm:text-base">
                聚合 OpenSubtitles、SubDL、SubSource、Wyzie、Assrt、Jimaku、Gestdown 等字幕库，
                自动去重、中文优先排序，支持在线预览、格式转换和批量打包。
              </p>

              <div className="mx-auto mt-7 max-w-2xl">
                <form onSubmit={onSubmit} className="flex flex-col gap-2 sm:flex-row">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
                    <input
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="例如：沙丘 2、Breaking Bad S01E01、tt1160419"
                      className="focus-ring h-14 w-full rounded-2xl border border-border bg-surface/90 pl-12 pr-4 text-base shadow-card backdrop-blur"
                    />
                  </div>
                  <Button type="submit" size="lg" className="h-14 rounded-2xl px-8">
                    <Search className="h-4 w-4" /> 开始搜索
                  </Button>
                </form>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <span className="text-xs text-muted">热门：</span>
                  {POPULAR.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => {
                        setQuery(item);
                        runSearch(item);
                      }}
                      className="pressable rounded-full border border-border bg-surface/60 px-3 py-1 text-xs text-muted hover:text-text"
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-10 grid gap-3 text-left sm:grid-cols-3">
                {[
                  {
                    icon: <Languages className="h-5 w-5" />,
                    title: "中文优先",
                    desc: "简体、繁体、中英双语排前面，再按匹配度排序。",
                  },
                  {
                    icon: <Package className="h-5 w-5" />,
                    title: "一次打包",
                    desc: "勾选多条字幕，统一转 SRT/VTT/ASS 后打包下载。",
                  },
                  {
                    icon: <Eye className="h-5 w-5" />,
                    title: "先看再下",
                    desc: "在线预览前 8 句，避免下错版本。",
                  },
                ].map((feature) => (
                  <div
                    key={feature.title}
                    className="rounded-2xl border border-border bg-surface/70 p-4 backdrop-blur"
                  >
                    <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl bg-accent/15 text-accent">
                      {feature.icon}
                    </div>
                    <div className="text-sm font-semibold">{feature.title}</div>
                    <div className="mt-1 text-xs leading-5 text-muted">{feature.desc}</div>
                  </div>
                ))}
              </div>

              {needsSetup ? (
                <div className="mt-6 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-left">
                  <div className="flex items-start gap-3">
                    <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
                    <div>
                      <div className="text-sm font-semibold text-amber-300">还没有配置字幕源 API Key</div>
                      <p className="mt-1 text-xs leading-5 text-amber-200/80">
                        当前只有 Gestdown 等无需 Key 的源可用。去管理后台填写 OpenSubtitles、SubDL、
                        SubSource、Wyzie、Assrt、Jimaku 的 Key，即可解锁全部源。
                      </p>
                      <Link
                        href="/admin/sources"
                        className="pressable mt-3 inline-flex items-center gap-1.5 rounded-lg bg-amber-500/20 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/30"
                      >
                        去配置 <ExternalLink className="h-3 w-3" />
                      </Link>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </section>
        ) : null}

        {loading ? (
          <section className="py-8">
            <div className="mb-5 flex items-center gap-2 text-sm text-muted">
              <Spinner /> 正在并行搜索 {enabledCount || ""} 个字幕源…
            </div>
            <div className="space-y-4">
              {[0, 1, 2].map((item) => (
                <div key={item} className="rounded-2xl border border-border bg-surface p-4">
                  <div className="flex gap-4">
                    <Skeleton className="h-28 w-20 shrink-0" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-5 w-1/2" />
                      <Skeleton className="h-4 w-1/3" />
                      <Skeleton className="h-4 w-2/3" />
                      <Skeleton className="h-9 w-full" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {error ? (
          <div className="my-8 flex items-start gap-3 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <div className="font-medium">搜索失败</div>
              <div className="mt-1 text-red-200/80">{error}</div>
            </div>
          </div>
        ) : null}

        {data && !loading ? (
          <section className="py-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <div className="text-xs text-muted">搜索结果</div>
                <h2 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
                  {data.parsed.title}
                  {data.parsed.year ? <span className="ml-2 text-muted">{data.parsed.year}</span> : null}
                </h2>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                  <span>
                    {data.groups.reduce((sum, group) => sum + group.subtitles.length, 0)} 条字幕 ·{" "}
                    {data.groups.length} 部影片
                  </span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" /> {(data.tookMs / 1000).toFixed(1)}s
                  </span>
                  {data.cached ? <Badge variant="muted">缓存</Badge> : null}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSourcePanelOpen((open) => !open)}
                >
                  <RefreshCw className="h-3.5 w-3.5" /> 源状态
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => runSearch(activeQuery, typeFilter, languageFilter)}
                >
                  <RefreshCw className="h-3.5 w-3.5" /> 重搜
                </Button>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {TYPE_FILTERS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTypeChange(item.id)}
                  className={cn(
                    "pressable rounded-full border px-3.5 py-1.5 text-xs font-medium",
                    typeFilter === item.id
                      ? "border-accent bg-accent text-white"
                      : "border-border bg-surface text-muted hover:text-text"
                  )}
                >
                  {item.label}
                </button>
              ))}
              <span className="mx-1 hidden h-6 w-px bg-border sm:block" />
              {LANGUAGE_FILTERS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onLanguageChange(item.id)}
                  className={cn(
                    "pressable rounded-full border px-3.5 py-1.5 text-xs font-medium",
                    languageFilter === item.id
                      ? "border-accent bg-accent/15 text-[color-mix(in_srgb,var(--accent)_85%,white)]"
                      : "border-border bg-surface text-muted hover:text-text"
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {sourcePanelOpen ? (
              <div className="mt-4 grid gap-2 rounded-2xl border border-border bg-surface p-3 sm:grid-cols-2 lg:grid-cols-3">
                {data.sources.map((source) => (
                  <div
                    key={source.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-surface-2/60 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium">{source.name}</div>
                      <div className="mt-0.5 truncate text-[11px] text-muted">
                        {source.error || `${source.count} 条 · ${source.ms}ms`}
                      </div>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium",
                        sourceStateClass(source.state)
                      )}
                    >
                      {sourceStateLabel(source.state)}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}

            {data.groups.length ? (
              <div className="mt-6 space-y-4">
                {data.groups.map((group, groupIndex) => (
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
              <div className="mt-8 rounded-2xl border border-border bg-surface p-8 text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-2 text-muted">
                  <Search className="h-5 w-5" />
                </div>
                <div className="text-base font-semibold">没有找到字幕</div>
                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
                  换个片名、去掉年份/季集再试，或直接搜索 IMDb ID（tt 开头）。也可以展开「源状态」查看哪些源出错。
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {data.sources
                    .filter((source) => source.state === "no-key")
                    .map((source) => (
                      <Link
                        key={source.id}
                        href="/admin/sources"
                        className="pressable rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-300"
                      >
                        {source.name} 未配置 Key
                      </Link>
                    ))}
                </div>
              </div>
            )}

            {aggregateLanguages.length > 1 ? (
              <div className="mt-6 flex flex-wrap items-center gap-2 text-xs text-muted">
                <Languages className="h-3.5 w-3.5" />
                {aggregateLanguages.map((language) => (
                  <span key={language.code} className="rounded-full bg-surface px-2.5 py-1">
                    {language.label} {language.count}
                  </span>
                ))}
              </div>
            ) : null}
          </section>
        ) : null}

        {!data && !loading && !error ? (
          <section className="pb-10">
            <div className="rounded-2xl border border-border bg-surface p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold">字幕源</div>
                  <div className="mt-0.5 text-xs text-muted">
                    {sources.length
                      ? `${enabledCount} 个已启用 · ${configuredCount} 个已配置`
                      : "正在读取字幕源状态…"}
                  </div>
                </div>
                <Link href="/admin/sources" className="text-xs text-accent hover:underline">
                  管理
                </Link>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {sources.map((source) => (
                  <span
                    key={source.id}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px]",
                      source.enabled && source.configured
                        ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-400"
                        : "border-border bg-surface-2 text-muted"
                    )}
                  >
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        source.enabled && source.configured ? "bg-emerald-400" : "bg-muted"
                      )}
                    />
                    {source.name}
                    {!source.requiresKey ? " · 免 Key" : ""}
                  </span>
                ))}
              </div>
            </div>

            <footer className="mt-8 flex flex-col items-center justify-between gap-3 border-t border-border pt-6 text-xs text-muted sm:flex-row">
              <div>
                字幕版权归原上传者/字幕组所有，本站仅聚合公开接口。请遵守各源服务条款。
              </div>
              <div className="flex items-center gap-3">
                <Link href="/admin" className="hover:text-text">
                  管理后台
                </Link>
                <span>·</span>
                <a
                  href="https://github.com/ikun5200/zimu-hub"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-text"
                >
                  GitHub
                </a>
              </div>
            </footer>
          </section>
        ) : null}
      </main>

      {selected.size ? (
        <div className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur-xl">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2">
            <div className="mr-auto flex items-center gap-2 text-sm">
              <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-accent px-1.5 text-xs font-semibold text-white">
                {selected.size}
              </span>
              <span className="text-muted">条已选</span>
            </div>
            <select
              value={batchFormat}
              onChange={(event) => setBatchFormat(event.target.value)}
              className="h-10 rounded-xl border border-border bg-surface-2 px-3 text-xs"
            >
              {FORMAT_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
            <Button size="sm" onClick={batchDownload} disabled={batchLoading}>
              {batchLoading ? <Spinner /> : <Package className="h-4 w-4" />}
              打包下载
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              <X className="h-4 w-4" /> 清空
            </Button>
          </div>
        </div>
      ) : null}

      <Modal
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title={preview ? `预览 · ${preview.result.mediaTitle}` : "预览"}
      >
        {preview?.loading ? (
          <div className="flex items-center gap-2 py-8 text-sm text-muted">
            <Spinner /> 正在拉取字幕并解析…
          </div>
        ) : preview?.error ? (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
            {preview.error}
          </div>
        ) : preview?.data ? (
          <div>
            <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-muted">
              <Badge variant="muted">{preview.data.format.toUpperCase()}</Badge>
              <Badge variant="muted">{preview.data.encoding}</Badge>
              <span>{preview.data.totalCues} 句</span>
              <span>·</span>
              <span className="truncate">{preview.data.filename}</span>
            </div>
            <div className="space-y-2">
              {preview.data.cues.map((cue) => (
                <div key={cue.index} className="rounded-xl bg-surface-2/60 p-3">
                  <div className="mb-1 font-mono text-[10px] text-muted">
                    {cue.startText} → {cue.endText}
                  </div>
                  <div className="whitespace-pre-wrap text-sm leading-6">{cue.text}</div>
                </div>
              ))}
            </div>
            <div className="mt-4 flex justify-end">
              <Button size="sm" onClick={() => downloadOne(preview.result)}>
                <Download className="h-4 w-4" /> 下载这条
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

function GroupCard({
  group,
  index,
  expanded,
  onToggle,
  selected,
  onToggleSelect,
  onDownload,
  onPreview,
}: {
  group: MediaGroup;
  index: number;
  expanded: boolean;
  onToggle: () => void;
  selected: Set<string>;
  onToggleSelect: (token: string) => void;
  onDownload: (result: SubtitleResult) => void;
  onPreview: (result: SubtitleResult) => void;
}) {
  return (
    <article
      className="stagger-item lift overflow-hidden rounded-2xl border border-border bg-surface"
      style={{ ["--i" as string]: index }}
    >
      <div className="flex gap-4 p-4">
        <div
          className="relative hidden h-32 w-24 shrink-0 overflow-hidden rounded-xl sm:block"
          style={{ background: group.posterUrl ? undefined : posterGradient(group.title) }}
        >
          {group.posterUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={group.posterUrl}
              alt={group.title}
              className="h-full w-full object-cover"
              loading="lazy"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-3xl font-black text-white/70">
              {group.title.slice(0, 1)}
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="truncate text-lg font-semibold tracking-tight">{group.title}</h3>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                <Badge variant="muted">
                  {typeIcon(group.type)} {typeLabel(group.type)}
                </Badge>
                {group.year ? <span>{group.year}</span> : null}
                {group.season !== undefined ? (
                  <span>
                    S{String(group.season).padStart(2, "0")}
                    {group.episode !== undefined
                      ? `E${String(group.episode).padStart(2, "0")}`
                      : ""}
                  </span>
                ) : null}
                <span>·</span>
                <span>{group.subtitles.length} 条字幕</span>
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={onToggle} className="shrink-0">
              {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              {expanded ? "收起" : "展开"}
            </Button>
          </div>

          {group.overview ? (
            <p className="mt-2 line-clamp-2 text-xs leading-5 text-muted">{group.overview}</p>
          ) : null}

          <div className="mt-3 flex flex-wrap gap-1.5">
            {group.languages.slice(0, 6).map((language) => (
              <Badge key={language.code} variant="outline">
                {language.label} {language.count}
              </Badge>
            ))}
            {group.sources.slice(0, 5).map((source) => (
              <Badge key={source.id} variant="muted">
                {source.name}
              </Badge>
            ))}
          </div>
        </div>
      </div>

      {expanded ? (
        <div className="border-t border-border">
          {group.subtitles.map((subtitle, subtitleIndex) => (
            <SubtitleRow
              key={`${subtitle.provider}:${subtitle.id}:${subtitle.language}:${subtitleIndex}`}
              result={subtitle}
              checked={subtitle.downloadToken ? selected.has(subtitle.downloadToken) : false}
              onToggle={() => subtitle.downloadToken && onToggleSelect(subtitle.downloadToken)}
              onDownload={() => onDownload(subtitle)}
              onPreview={() => onPreview(subtitle)}
            />
          ))}
        </div>
      ) : null}
    </article>
  );
}

function SubtitleRow({
  result,
  checked,
  onToggle,
  onDownload,
  onPreview,
}: {
  result: SubtitleResult;
  checked: boolean;
  onToggle: () => void;
  onDownload: () => void;
  onPreview: () => void;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-2 border-b border-border/60 px-4 py-3 last:border-b-0 sm:flex-row sm:items-center",
        checked ? "bg-accent/5" : ""
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <button
          type="button"
          onClick={onToggle}
          className={cn(
            "pressable mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border",
            checked ? "border-accent bg-accent text-white" : "border-border bg-surface-2 text-transparent"
          )}
          aria-label={checked ? "取消选择" : "选择"}
        >
          <Check className="h-3.5 w-3.5" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="accent">{result.languageLabel}</Badge>
            <Badge variant="muted">{result.providerName}</Badge>
            {result.format !== "unknown" ? (
              <Badge variant="outline">{result.format.toUpperCase()}</Badge>
            ) : null}
            {result.hearingImpaired ? <Badge variant="warning">HI</Badge> : null}
            {result.aiTranslated ? <Badge variant="outline">AI</Badge> : null}
            {result.machineTranslated ? <Badge variant="outline">机翻</Badge> : null}
            {result.forced ? <Badge variant="outline">强制</Badge> : null}
          </div>
          <div className="mt-1 truncate text-sm text-text/90" title={result.release || result.mediaTitle}>
            {result.release || result.mediaTitle}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted">
            {result.downloads ? (
              <span className="inline-flex items-center gap-1">
                <Download className="h-3 w-3" /> {formatDownloads(result.downloads)}
              </span>
            ) : null}
            {result.sizeBytes ? <span>{Math.round(result.sizeBytes / 1024)} KB</span> : null}
            {result.uploader ? <span>by {result.uploader}</span> : null}
            {result.pageUrl ? (
              <a
                href={result.pageUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-0.5 hover:text-text"
              >
                原页 <ExternalLink className="h-2.5 w-2.5" />
              </a>
            ) : null}
          </div>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5 self-end sm:self-center">
        <Button variant="outline" size="sm" onClick={onPreview}>
          <Eye className="h-3.5 w-3.5" /> 预览
        </Button>
        <Button size="sm" onClick={onDownload}>
          <Download className="h-3.5 w-3.5" /> 下载
        </Button>
      </div>
    </div>
  );
}
