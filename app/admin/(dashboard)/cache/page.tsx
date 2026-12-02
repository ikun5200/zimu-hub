"use client";

import { Database, Download, HardDrive, RefreshCw, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";

interface CacheStats {
  searchEntries: number;
  subtitleEntries: number;
  subtitleBytes: number;
}

function formatBytes(value: number): string {
  if (!value) return "0 B";
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / 1024 / 1024).toFixed(2)} MB`;
}

export default function AdminCachePage() {
  const [stats, setStats] = useState<CacheStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [clearing, setClearing] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/cache", { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "加载失败");
      setStats(payload);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const clear = async (type: "search" | "subtitle" | "all") => {
    const labels = { search: "搜索缓存", subtitle: "字幕文件缓存", all: "全部缓存" };
    if (!window.confirm(`确定清理${labels[type]}？`)) return;
    setClearing(type);
    try {
      const response = await fetch("/api/admin/cache", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "清理失败");
      toast.success(`已清理：搜索 ${payload.removed.search} 条，字幕 ${payload.removed.subtitle} 条`);
      setStats(payload.stats);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "清理失败");
    } finally {
      setClearing(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">缓存与备份</h1>
          <p className="mt-1 text-sm text-muted">搜索缓存、字幕文件缓存和数据库备份</p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          {loading ? <Spinner /> : <RefreshCw className="h-3.5 w-3.5" />} 刷新
        </Button>
      </div>

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="card p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-muted">搜索缓存</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-2 text-muted">
                  <Database className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-2 text-3xl font-semibold tabular-nums leading-none tracking-tight">
                {stats?.searchEntries ?? 0}
              </div>
              <div className="mt-2 text-xs text-muted">条查询结果</div>
              <Button
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={() => clear("search")}
                disabled={clearing !== null}
              >
                {clearing === "search" ? <Spinner /> : <Trash2 className="h-3.5 w-3.5" />}
                清理搜索缓存
              </Button>
            </div>

            <div className="card p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-muted">字幕文件缓存</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-2 text-muted">
                  <HardDrive className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-2 text-3xl font-semibold tabular-nums leading-none tracking-tight">
                {stats?.subtitleEntries ?? 0}
              </div>
              <div className="mt-2 text-xs text-muted">占用 {formatBytes(stats?.subtitleBytes ?? 0)}</div>
              <Button
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={() => clear("subtitle")}
                disabled={clearing !== null}
              >
                {clearing === "subtitle" ? <Spinner /> : <Trash2 className="h-3.5 w-3.5" />}
                清理字幕缓存
              </Button>
            </div>
          </div>

          <div className="card p-5">
            <h2 className="text-sm font-semibold">数据库备份</h2>
            <p className="mt-1 text-xs leading-5 text-muted">
              下载 SQLite 数据库快照（包含字幕源配置、加密的 API Key、搜索日志和缓存）。建议在修改重要配置前备份。
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <a href="/api/admin/backup" className="btn btn-secondary btn-sm">
                <Download className="h-3.5 w-3.5" /> 下载数据库备份
              </a>
              <Button
                variant="danger"
                size="sm"
                onClick={() => clear("all")}
                disabled={clearing !== null}
              >
                {clearing === "all" ? <Spinner /> : <Trash2 className="h-3.5 w-3.5" />}
                清理全部缓存
              </Button>
            </div>
          </div>

          <div className="card p-5 text-xs leading-6 text-muted">
            <div className="font-semibold text-text">缓存说明</div>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>搜索缓存默认 10 分钟，减少对字幕源的重复请求。</li>
              <li>字幕文件缓存默认 24 小时，预览和重复下载不再消耗源站配额。</li>
              <li>清理缓存不会删除字幕源配置、API Key 或日志。</li>
              <li>
                数据库文件位于容器的 <code className="rounded bg-surface-2 px-1">/app/data/zimu-hub.db</code>，
                NAS 上映射到{" "}
                <code className="rounded bg-surface-2 px-1">/vol1/1000/字幕汇聚/data</code>。
              </li>
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
