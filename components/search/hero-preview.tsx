"use client";

import { Download, Languages, Package, Sparkles } from "lucide-react";

const ROWS = [
  { language: "简", title: "Dune.Part.Two.2024.2160p.WEB-DL", meta: "Assrt · SRT · 2.1k", tone: "accent" },
  { language: "中英", title: "Dune.Part.Two.2024.BluRay.x264", meta: "SubDL · ASS · 1.8k", tone: "soft" },
  { language: "EN", title: "Dune Part Two (2024) 1080p", meta: "OpenSubtitles · SRT · 986", tone: "muted" },
];

export function HeroPreview() {
  return (
    <div aria-hidden="true" className="relative hidden select-none lg:block">
      <div className="absolute -inset-12 -z-10 rounded-full bg-[radial-gradient(closest-side,rgba(229,9,20,.16),transparent)] blur-2xl" />

      <div className="absolute inset-x-6 top-7 h-full rounded-[26px] border border-border bg-surface/40" />

      <div className="relative rounded-[26px] border border-border bg-surface/90 p-4 shadow-float backdrop-blur-xl">
        <div className="flex items-center justify-between border-b border-border-soft pb-3">
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-white/15" />
            <span className="h-2 w-2 rounded-full bg-white/10" />
            <span className="h-2 w-2 rounded-full bg-white/10" />
          </div>
          <span className="text-[9px] font-medium uppercase tracking-[0.22em] text-muted">
            Live search
          </span>
        </div>

        <div className="mt-4 flex gap-4">
          <div className="poster-fallback relative flex h-[104px] w-[74px] shrink-0 items-center justify-center overflow-hidden rounded-xl ring-1 ring-white/10">
            <span className="text-3xl font-black text-white/80">沙</span>
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-1.5 pb-1.5 pt-4 text-[8px] font-medium text-white/80">
              电影
            </span>
          </div>
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-[0.18em] text-muted">搜索结果</div>
            <div className="mt-1 truncate text-lg font-semibold tracking-tight">沙丘 2</div>
            <div className="mt-1 text-[11px] text-muted">2024 · 128 条字幕 · 6 种语言</div>
            <div className="mt-2 flex flex-wrap gap-1">
              <span className="badge badge-accent rounded-full">简体中文</span>
              <span className="badge badge-default rounded-full">中英双语</span>
              <span className="badge badge-outline rounded-full">English</span>
            </div>
          </div>
        </div>

        <div className="mt-4 space-y-1.5">
          {ROWS.map((row) => (
            <div
              key={row.title}
              className="flex items-center gap-3 rounded-xl border border-border-soft bg-surface-2/50 px-3 py-2"
            >
              <span
                className={
                  row.tone === "accent"
                    ? "flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[var(--accent-soft)] text-[9px] font-semibold text-accent-fg"
                    : row.tone === "soft"
                      ? "flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-surface-3 text-[9px] font-semibold text-soft"
                      : "flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-surface-3 text-[8px] font-semibold text-muted"
                }
              >
                {row.language}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[11px] font-medium">{row.title}</div>
                <div className="truncate text-[10px] text-muted">{row.meta}</div>
              </div>
              <Download className="h-3.5 w-3.5 shrink-0 text-muted" />
            </div>
          ))}
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-border-soft pt-3 text-[10px] text-muted">
          <span className="inline-flex items-center gap-1">
            <Languages className="h-3 w-3" /> 已去重 · 中文优先
          </span>
          <span className="inline-flex items-center gap-1">
            <Package className="h-3 w-3" /> ZIP 打包
          </span>
        </div>
      </div>

      <div className="absolute -right-3 top-16 hidden items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-[11px] shadow-float xl:inline-flex">
        <Sparkles className="h-3 w-3 text-accent" /> 7 个源命中
      </div>
      <div className="absolute -bottom-5 left-8 inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-[11px] shadow-float">
        <span className="h-1.5 w-1.5 rounded-full bg-success" /> 中文优先排序
      </div>
    </div>
  );
}
