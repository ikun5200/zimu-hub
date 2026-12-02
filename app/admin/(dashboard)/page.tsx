"use client";

import {
  Activity,
  CheckCircle2,
  Clock,
  Download,
  RefreshCw,
  Search,
  Server,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { SOURCE_MAP } from "@/lib/source-definitions";
import { cn } from "@/lib/cn";

interface StatsPayload {
  stats: {
    totalSearches: number;
    todaySearches: number;
    totalDownloads: number;
    todayDownloads: number;
    enabledSources: number;
    totalSources: number;
  };
  usage: Record<string, { requests: number; downloads: number; errors: number }>;
  health: Record<string, { ok: boolean; message: string; ms: number; checkedAt: string }>;
  popular: { query: string; count: number }[];
  recentSearches: { id: number; query: string; result_count: number; duration_ms: number; created_at: string }[];
  recentDownloads: {
    id: number;
    provider: string;
    title: string;
    language: string;
    format: string;
    bytes: number;
    created_at: string;
  }[];
  uptimeSeconds: number;
}

function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days) return `${days} 天 ${hours} 小时`;
  if (hours) return `${hours} 小时 ${minutes} 分钟`;
  return `${minutes} 分钟`;
}

function formatTime(value: string): string {
  try {
    return new Date(value).toLocaleString("zh-CN", { hour12: false });
  } catch {
    return value;
  }
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<StatsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/stats", { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "加载失败");
      setData(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-40" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <Skeleton key={item} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="card p-5 text-sm text-danger">
        {error || "加载失败"}
        <Button variant="outline" size="sm" className="ml-3" onClick={load}>
          重试
        </Button>
      </div>
    );
  }

  const cards = [
    {
      label: "今日搜索",
      value: data.stats.todaySearches,
      sub: `累计 ${data.stats.totalSearches}`,
      icon: Search,
    },
    {
      label: "今日下载",
      value: data.stats.todayDownloads,
      sub: `累计 ${data.stats.totalDownloads}`,
      icon: Download,
    },
    {
      label: "启用字幕源",
      value: data.stats.enabledSources,
      sub: `共 ${data.stats.totalSources} 个`,
      icon: Server,
    },
    {
      label: "运行时间",
      value: formatUptime(data.uptimeSeconds),
      sub: "容器进程",
      icon: Clock,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">概览</h1>
          <p className="mt-1 text-sm text-muted">搜索、下载与字幕源健康状态</p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          {loading ? <Spinner /> : <RefreshCw className="h-3.5 w-3.5" />} 刷新
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="card p-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-muted">{card.label}</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-2 text-muted">
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-2 text-[26px] font-semibold tabular-nums leading-none tracking-tight">
                {card.value}
              </div>
              <div className="mt-2 text-[11px] text-muted">{card.sub}</div>
            </div>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold">字幕源健康</h2>
            <Badge variant="muted">{Object.keys(data.health).length} 个已测试</Badge>
          </div>
          {Object.keys(data.health).length ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {Object.entries(data.health).map(([id, health]) => (
                <div
                  key={id}
                  className="flex items-start justify-between gap-2 rounded-xl bg-surface-2/60 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-medium">
                      {health.ok ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5 text-danger" />
                      )}
                      {SOURCE_MAP[id]?.name || id}
                    </div>
                    <div className="mt-0.5 line-clamp-2 text-[11px] text-muted">{health.message}</div>
                  </div>
                  <span className="shrink-0 text-[10px] tabular-nums text-muted">{health.ms}ms</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted">
              还没有测试记录，去「字幕源」页面点一下「测试」。
            </div>
          )}
        </section>

        <section className="card p-5">
          <div className="mb-4 flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-accent-fg" />
            <h2 className="text-sm font-semibold">热门搜索</h2>
          </div>
          {data.popular.length ? (
            <div className="flex flex-wrap gap-1.5">
              {data.popular.map((item, index) => (
                <span
                  key={item.query}
                  className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-2.5 py-1 text-xs"
                >
                  <span className="tabular-nums text-muted">{index + 1}</span>
                  {item.query}
                  <span className="text-[10px] tabular-nums text-muted">{item.count}</span>
                </span>
              ))}
            </div>
          ) : (
            <div className="text-xs text-muted">还没有搜索记录。</div>
          )}
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-5">
          <div className="mb-4 flex items-center gap-2">
            <Activity className="h-4 w-4 text-accent-fg" />
            <h2 className="text-sm font-semibold">最近搜索</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[10px] uppercase tracking-[0.1em] text-muted">
                <tr>
                  <th className="pb-2 font-medium">关键词</th>
                  <th className="pb-2 font-medium">结果</th>
                  <th className="pb-2 font-medium">耗时</th>
                  <th className="pb-2 font-medium">时间</th>
                </tr>
              </thead>
              <tbody>
                {data.recentSearches.map((row) => (
                  <tr key={row.id} className="border-t border-border-soft transition-colors hover:bg-surface-2/40">
                    <td className="max-w-[180px] truncate py-2.5 pr-2">{row.query}</td>
                    <td className="py-2.5 pr-2 tabular-nums text-muted">{row.result_count}</td>
                    <td className="py-2.5 pr-2 tabular-nums text-muted">{row.duration_ms}ms</td>
                    <td className="whitespace-nowrap py-2.5 text-muted">{formatTime(row.created_at)}</td>
                  </tr>
                ))}
                {!data.recentSearches.length ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-muted">
                      暂无记录
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card p-5">
          <div className="mb-4 flex items-center gap-2">
            <Download className="h-4 w-4 text-accent-fg" />
            <h2 className="text-sm font-semibold">最近下载</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[10px] uppercase tracking-[0.1em] text-muted">
                <tr>
                  <th className="pb-2 font-medium">字幕</th>
                  <th className="pb-2 font-medium">源</th>
                  <th className="pb-2 font-medium">语言</th>
                  <th className="pb-2 font-medium">时间</th>
                </tr>
              </thead>
              <tbody>
                {data.recentDownloads.map((row) => (
                  <tr key={row.id} className="border-t border-border-soft transition-colors hover:bg-surface-2/40">
                    <td className="max-w-[200px] truncate py-2.5 pr-2">{row.title || "—"}</td>
                    <td className="py-2.5 pr-2 text-muted">{SOURCE_MAP[row.provider]?.name || row.provider}</td>
                    <td className="py-2.5 pr-2 text-muted">{row.language || "—"}</td>
                    <td className="whitespace-nowrap py-2.5 text-muted">{formatTime(row.created_at)}</td>
                  </tr>
                ))}
                {!data.recentDownloads.length ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-muted">
                      暂无记录
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="card p-5">
        <div className="mb-4 flex items-center gap-2">
          <Server className="h-4 w-4 text-accent-fg" />
          <h2 className="text-sm font-semibold">今日各源用量</h2>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {Object.entries(data.usage).length ? (
            Object.entries(data.usage).map(([id, usage]) => (
              <div key={id} className="rounded-xl bg-surface-2/60 px-3 py-2.5">
                <div className="text-xs font-medium">{SOURCE_MAP[id]?.name || id}</div>
                <div className="mt-1.5 flex gap-3 text-[11px] tabular-nums text-muted">
                  <span>请求 {usage.requests}</span>
                  <span>下载 {usage.downloads}</span>
                  <span className={cn(usage.errors ? "text-danger" : "")}>错误 {usage.errors}</span>
                </div>
              </div>
            ))
          ) : (
            <div className="text-xs text-muted">今天还没有用量。</div>
          )}
        </div>
      </section>
    </div>
  );
}
