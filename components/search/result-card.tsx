"use client";

import {
  Check,
  ChevronDown,
  Download,
  ExternalLink,
  Eye,
  Film,
  Tv,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import type { MediaGroup, SubtitleResult } from "@/lib/types";

function typeIcon(type: MediaGroup["type"]) {
  if (type === "tv" || type === "anime") return <Tv className="h-3 w-3" />;
  return <Film className="h-3 w-3" />;
}

function typeLabel(type: MediaGroup["type"]): string {
  if (type === "tv") return "剧集";
  if (type === "anime") return "动漫";
  if (type === "movie") return "电影";
  return "影视";
}

function posterGradient(title: string): string {
  const palettes = [
    "linear-gradient(145deg,#7f1d1d,#1c1917 62%,#09090b)",
    "linear-gradient(145deg,#1e3a8a,#111827 62%,#09090b)",
    "linear-gradient(145deg,#065f46,#111827 62%,#09090b)",
    "linear-gradient(145deg,#7c2d12,#1c1917 62%,#09090b)",
    "linear-gradient(145deg,#581c87,#111827 62%,#09090b)",
    "linear-gradient(145deg,#9f1239,#1c1917 62%,#09090b)",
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

function Dot() {
  return <span className="text-border-strong">·</span>;
}

export function GroupCard({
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
  const extraLanguages = Math.max(0, group.languages.length - 4);
  const sourceNames = group.sources.slice(0, 3).map((source) => source.name).join(" · ");

  return (
    <article
      className="stagger-item card card-hover overflow-hidden"
      style={{ ["--i" as string]: index }}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="flex w-full items-start gap-3.5 p-3.5 text-left sm:items-center sm:gap-5 sm:p-5"
      >
        <div className="relative h-[96px] w-[68px] shrink-0 overflow-hidden rounded-xl bg-surface-2 ring-1 ring-white/10 sm:h-[124px] sm:w-[88px]">
          {group.posterUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={group.posterUrl}
              alt={group.title}
              className="h-full w-full object-cover"
              loading="lazy"
            />
          ) : (
            <>
              <div className="absolute inset-0" style={{ background: posterGradient(group.title) }} />
              <div className="absolute inset-0 flex items-center justify-center text-[28px] font-black text-white/70 sm:text-4xl">
                {group.title.slice(0, 1)}
              </div>
            </>
          )}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent px-1.5 pb-1.5 pt-4 text-[9px] font-medium tracking-wide text-white/85">
            {typeLabel(group.type)}
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="truncate text-[17px] font-semibold tracking-tight sm:text-xl">
                {group.title}
              </h2>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted">
                <span className="inline-flex items-center gap-1">
                  {typeIcon(group.type)}
                  {typeLabel(group.type)}
                </span>
                {group.year ? (
                  <>
                    <Dot />
                    <span className="tabular-nums">{group.year}</span>
                  </>
                ) : null}
                {group.season !== undefined ? (
                  <>
                    <Dot />
                    <span className="tabular-nums">
                      S{String(group.season).padStart(2, "0")}
                      {group.episode !== undefined
                        ? `E${String(group.episode).padStart(2, "0")}`
                        : ""}
                    </span>
                  </>
                ) : null}
                <Dot />
                <span className="tabular-nums">{group.subtitles.length} 条字幕</span>
              </div>
            </div>

            <span
              className={cn(
                "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-surface-2 text-muted transition-transform duration-200 ease-out",
                expanded ? "rotate-180" : ""
              )}
              aria-hidden="true"
            >
              <ChevronDown className="h-4 w-4" />
            </span>
          </div>

          {group.overview ? (
            <p className="mt-2 line-clamp-2 text-xs leading-5 text-muted">{group.overview}</p>
          ) : null}

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {group.languages.slice(0, 4).map((language) => (
              <Badge key={language.code} variant="accent" className="rounded-full">
                {language.label}
                <span className="tabular-nums opacity-60">{language.count}</span>
              </Badge>
            ))}
            {extraLanguages > 0 ? (
              <span className="text-[11px] text-muted">+{extraLanguages}</span>
            ) : null}
            {sourceNames ? (
              <span className="ml-0.5 hidden truncate text-[11px] text-muted sm:inline">
                {sourceNames}
              </span>
            ) : null}
          </div>
        </div>
      </button>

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

export function SubtitleRow({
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
        "border-b border-border-soft transition-colors last:border-b-0",
        checked ? "bg-[var(--accent-soft)]" : ""
      )}
    >
      <div className="flex gap-3 px-3.5 pb-3 pt-4 sm:px-5 sm:py-4">
        <button
          type="button"
          role="checkbox"
          aria-checked={checked}
          aria-label={checked ? "取消选择这条字幕" : "选择这条字幕"}
          onClick={onToggle}
          className="checkbox mt-0.5"
          data-checked={checked}
        >
          <Check
            className={cn("h-3.5 w-3.5 transition-opacity duration-150", checked ? "opacity-100" : "opacity-0")}
            strokeWidth={3}
          />
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Badge variant="accent" className="rounded-full">
              {result.languageLabel}
            </Badge>
            <span className="text-[11px] font-medium text-soft">{result.providerName}</span>
            {result.format !== "unknown" ? (
              <span className="text-[10px] font-medium uppercase tracking-[0.08em] text-muted">
                {result.format}
              </span>
            ) : null}
            {result.hearingImpaired ? <Badge variant="warning">HI</Badge> : null}
            {result.aiTranslated ? <Badge variant="outline">AI</Badge> : null}
            {result.machineTranslated ? <Badge variant="outline">机翻</Badge> : null}
            {result.forced ? <Badge variant="outline">强制</Badge> : null}
          </div>

          <div
            className="mt-1.5 line-clamp-1 text-sm font-medium text-text/95"
            title={result.release || result.mediaTitle}
          >
            {result.release || result.mediaTitle}
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
            {result.downloads ? (
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Download className="h-3 w-3" />
                {formatDownloads(result.downloads)}
              </span>
            ) : null}
            {result.sizeBytes ? (
              <span className="tabular-nums">{Math.round(result.sizeBytes / 1024)} KB</span>
            ) : null}
            {result.uploader ? <span>by {result.uploader}</span> : null}
            {result.pageUrl ? (
              <a
                href={result.pageUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-0.5 transition-colors hover:text-text"
              >
                原页 <ExternalLink className="h-2.5 w-2.5" />
              </a>
            ) : null}
          </div>
        </div>

        <div className="hidden shrink-0 items-center gap-1.5 self-center sm:flex">
          <Button variant="outline" size="sm" onClick={onPreview}>
            <Eye className="h-3.5 w-3.5" /> 预览
          </Button>
          <Button size="sm" onClick={onDownload}>
            <Download className="h-3.5 w-3.5" /> 下载
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 px-3.5 pb-4 sm:hidden">
        <Button variant="outline" onClick={onPreview}>
          <Eye className="h-4 w-4" /> 预览
        </Button>
        <Button onClick={onDownload}>
          <Download className="h-4 w-4" /> 下载
        </Button>
      </div>
    </div>
  );
}
