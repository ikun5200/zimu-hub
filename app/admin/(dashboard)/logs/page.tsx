"use client";

import { RefreshCw, ScrollText } from "lucide-react";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { SOURCE_MAP } from "@/lib/source-definitions";

interface LogsPayload {
  recentSearches: { id: number; query: string; result_count: number; duration_ms: number; created_at: string }[];
  popularSearches: { query: string; count: number }[];
  recentDownloads: {
    id: number;
    provider: string;
    title: string;
    language: string;
    format: string;
    bytes: number;
    created_at: string;
  }[];
  auditLogs: { id: number; action: string; detail: string; created_at: string }[];
}

const TABS = [
  { id: "searches", label: "搜索日志" },
  { id: "downloads", label: "下载日志" },
  { id: "audit", label: "审计日志" },
  { id: "popular", label: "热门词" },
] as const;

function formatTime(value: string): string {
  try {
    return new Date(value).toLocaleString("zh-CN", { hour12: false });
  } catch {
    return value;
  }
}

function formatBytes(value: number): string {
  if (!value) return "—";
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}

export default function AdminLogsPage() {
  const [data, setData] = useState<LogsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("searches");

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/logs?limit=100", { cache: "no-store" });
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

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">日志</h1>
          <p className="mt-1 text-sm text-muted">搜索、下载与后台操作记录</p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className="h-3.5 w-3.5" /> 刷新
        </Button>
      </div>

      <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className="chip"
            data-active={tab === item.id}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <Skeleton className="h-72" />
      ) : error || !data ? (
        <div className="card p-5 text-sm text-danger">
          {error || "加载失败"}
          <Button variant="outline" size="sm" className="ml-3" onClick={load}>
            重试
          </Button>
        </div>
      ) : (
        <div className="card p-5">
          <div className="mb-4 flex items-center gap-2 text-xs text-muted">
            <ScrollText className="h-4 w-4" />
            最多显示最近 100 条
          </div>

          {tab === "searches" ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-[10px] uppercase tracking-[0.1em] text-muted">
                  <tr>
                    <th className="pb-2 font-medium">关键词</th>
                    <th className="pb-2 font-medium">结果数</th>
                    <th className="pb-2 font-medium">耗时</th>
                    <th className="pb-2 font-medium">时间</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentSearches.map((row) => (
                    <tr key={row.id} className="border-t border-border-soft transition-colors hover:bg-surface-2/40">
                      <td className="max-w-[280px] truncate py-2.5 pr-3">{row.query}</td>
                      <td className="py-2.5 pr-3 tabular-nums text-muted">{row.result_count}</td>
                      <td className="py-2.5 pr-3 tabular-nums text-muted">{row.duration_ms}ms</td>
                      <td className="whitespace-nowrap py-2.5 text-muted">{formatTime(row.created_at)}</td>
                    </tr>
                  ))}
                  {!data.recentSearches.length ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-muted">
                        暂无搜索记录
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          ) : null}

          {tab === "downloads" ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-[10px] uppercase tracking-[0.1em] text-muted">
                  <tr>
                    <th className="pb-2 font-medium">字幕</th>
                    <th className="pb-2 font-medium">源</th>
                    <th className="pb-2 font-medium">语言</th>
                    <th className="pb-2 font-medium">格式</th>
                    <th className="pb-2 font-medium">大小</th>
                    <th className="pb-2 font-medium">时间</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentDownloads.map((row) => (
                    <tr key={row.id} className="border-t border-border-soft transition-colors hover:bg-surface-2/40">
                      <td className="max-w-[220px] truncate py-2.5 pr-3">{row.title || "—"}</td>
                      <td className="py-2.5 pr-3 text-muted">{SOURCE_MAP[row.provider]?.name || row.provider}</td>
                      <td className="py-2.5 pr-3 text-muted">{row.language || "—"}</td>
                      <td className="py-2.5 pr-3 uppercase text-muted">{row.format || "—"}</td>
                      <td className="py-2.5 pr-3 tabular-nums text-muted">{formatBytes(row.bytes)}</td>
                      <td className="whitespace-nowrap py-2.5 text-muted">{formatTime(row.created_at)}</td>
                    </tr>
                  ))}
                  {!data.recentDownloads.length ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-muted">
                        暂无下载记录
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          ) : null}

          {tab === "audit" ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-[10px] uppercase tracking-[0.1em] text-muted">
                  <tr>
                    <th className="pb-2 font-medium">操作</th>
                    <th className="pb-2 font-medium">详情</th>
                    <th className="pb-2 font-medium">时间</th>
                  </tr>
                </thead>
                <tbody>
                  {data.auditLogs.map((row) => (
                    <tr key={row.id} className="border-t border-border-soft transition-colors hover:bg-surface-2/40">
                      <td className="whitespace-nowrap py-2.5 pr-3 font-mono text-[11px]">{row.action}</td>
                      <td className="max-w-[360px] truncate py-2.5 pr-3 text-muted">{row.detail || "—"}</td>
                      <td className="whitespace-nowrap py-2.5 text-muted">{formatTime(row.created_at)}</td>
                    </tr>
                  ))}
                  {!data.auditLogs.length ? (
                    <tr>
                      <td colSpan={3} className="py-8 text-center text-muted">
                        暂无审计记录
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          ) : null}

          {tab === "popular" ? (
            <div className="flex flex-wrap gap-2">
              {data.popularSearches.map((item, index) => (
                <div
                  key={item.query}
                  className="flex items-center gap-2 rounded-xl border border-border bg-surface-2/60 px-3 py-2 text-xs"
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[10px] tabular-nums text-accent-fg">
                    {index + 1}
                  </span>
                  <span>{item.query}</span>
                  <Badge variant="muted">{item.count}</Badge>
                </div>
              ))}
              {!data.popularSearches.length ? (
                <div className="py-8 text-center text-xs text-muted">暂无热门搜索</div>
              ) : null}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
