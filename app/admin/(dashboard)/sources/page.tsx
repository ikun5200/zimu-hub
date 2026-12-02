"use client";

import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
  TestTube2,
  Trash2,
  XCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/cn";

interface AdminSource {
  id: string;
  name: string;
  description: string;
  category: "official" | "aggregator" | "scraper";
  requiresKey: boolean;
  enabled: boolean;
  configured: boolean;
  hasApiKey: boolean;
  apiKeyMasked: string;
  hasUsername: boolean;
  usernameMasked: string;
  hasPassword: boolean;
  passwordMasked: string;
  freeQuota: string;
  docsUrl: string;
  keyUrl?: string;
  homepage?: string;
  supports: string[];
  priority: number;
  health: { ok: boolean; message: string; ms: number; checkedAt: string } | null;
  usage: { requests: number; downloads: number; errors: number };
}

const CATEGORY_LABELS: Record<string, string> = {
  official: "官方 API",
  aggregator: "聚合 API",
  scraper: "抓取源",
};

function Switch({
  checked,
  onChange,
  disabled,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "pressable relative h-6 w-11 shrink-0 rounded-full border transition-colors",
        checked ? "border-accent bg-accent" : "border-border bg-surface-2",
        disabled ? "opacity-50" : ""
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 h-4.5 w-4.5 rounded-full bg-white shadow transition-transform",
          checked ? "translate-x-[22px]" : "translate-x-0.5"
        )}
        style={{ height: 18, width: 18 }}
      />
    </button>
  );
}

export default function AdminSourcesPage() {
  const [sources, setSources] = useState<AdminSource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [testingAll, setTestingAll] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/sources", { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "加载失败");
      setSources(payload.sources || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const updateLocal = (id: string, patch: Partial<AdminSource>) => {
    setSources((current) => current.map((source) => (source.id === id ? { ...source, ...patch } : source)));
  };

  const testAll = async () => {
    const targets = sources.filter((source) => source.enabled && source.configured);
    if (!targets.length) {
      toast.error("没有可测试的已配置源");
      return;
    }
    setTestingAll(true);
    let ok = 0;
    let failed = 0;
    for (const source of targets) {
      try {
        const response = await fetch(`/api/admin/sources/${source.id}/test`, { method: "POST" });
        const payload = await response.json();
        if (response.ok && payload.ok) ok++;
        else failed++;
      } catch {
        failed++;
      }
    }
    setTestingAll(false);
    toast.success(`测试完成：${ok} 个正常，${failed} 个异常`);
    load();
  };

  const grouped = ["official", "aggregator", "scraper"].map((category) => ({
    category,
    label: CATEGORY_LABELS[category],
    items: sources.filter((source) => source.category === category),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">字幕源</h1>
          <p className="mt-1 text-sm text-muted">
            开关字幕源、填写 API Key、测试连通性。Key 加密存储在 NAS 的 SQLite 中，不会写入仓库或镜像。
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={load}>
            <RefreshCw className="h-3.5 w-3.5" /> 刷新
          </Button>
          <Button size="sm" onClick={testAll} disabled={testingAll}>
            {testingAll ? <Spinner /> : <TestTube2 className="h-3.5 w-3.5" />}
            测试已配置源
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {[0, 1, 2, 3].map((item) => (
            <Skeleton key={item} className="h-64" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-5 text-sm text-red-300">
          {error}
          <Button variant="outline" size="sm" className="ml-3" onClick={load}>
            重试
          </Button>
        </div>
      ) : (
        grouped.map((group) =>
          group.items.length ? (
            <section key={group.category} className="space-y-3">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold">{group.label}</h2>
                <Badge variant="muted">{group.items.length}</Badge>
                {group.category === "scraper" ? (
                  <span className="text-[11px] text-amber-400">
                    抓取源默认关闭，可能受反爬/改版影响，建议只作兜底
                  </span>
                ) : null}
              </div>
              <div className="grid gap-3 lg:grid-cols-2">
                {group.items.map((source) => (
                  <SourceCard
                    key={source.id}
                    source={source}
                    onLocalUpdate={(patch) => updateLocal(source.id, patch)}
                    onChanged={load}
                  />
                ))}
              </div>
            </section>
          ) : null
        )
      )}
    </div>
  );
}

function SourceCard({
  source,
  onLocalUpdate,
  onChanged,
}: {
  source: AdminSource;
  onLocalUpdate: (patch: Partial<AdminSource>) => void;
  onChanged: () => Promise<void> | void;
}) {
  const [apiKey, setApiKey] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    setApiKey("");
    setUsername("");
    setPassword("");
  }, [source.id, source.apiKeyMasked, source.usernameMasked, source.passwordMasked]);

  const save = async (extra: Record<string, unknown> = {}) => {
    setSaving(true);
    try {
      const body: Record<string, unknown> = { id: source.id, enabled: source.enabled, ...extra };
      if (apiKey.trim()) body.apiKey = apiKey.trim();
      if (username.trim()) body.username = username.trim();
      if (password.trim()) body.password = password.trim();
      const response = await fetch("/api/admin/sources", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "保存失败");
      toast.success(`${source.name} 已保存`);
      setApiKey("");
      setUsername("");
      setPassword("");
      await onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (enabled: boolean) => {
    onLocalUpdate({ enabled });
    try {
      const response = await fetch("/api/admin/sources", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: source.id, enabled }),
      });
      if (!response.ok) {
        const payload = await response.json();
        throw new Error(payload.error || "保存失败");
      }
      toast.success(`${source.name} 已${enabled ? "启用" : "关闭"}`);
      await onChanged();
    } catch (err) {
      onLocalUpdate({ enabled: !enabled });
      toast.error(err instanceof Error ? err.message : "保存失败");
    }
  };

  const test = async () => {
    setTesting(true);
    try {
      const response = await fetch(`/api/admin/sources/${source.id}/test`, { method: "POST" });
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.error || payload.message || "测试失败");
      toast.success(`${source.name}：${payload.message}`);
      await onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "测试失败");
    } finally {
      setTesting(false);
    }
  };

  const clearKey = async () => {
    if (!window.confirm(`确定清除 ${source.name} 的 API Key？`)) return;
    await save({ apiKey: "__CLEAR__" });
  };

  const health = source.health;
  const status = !source.enabled
    ? { label: "已关闭", className: "bg-surface-2 text-muted" }
    : source.configured
      ? { label: "已就绪", className: "bg-emerald-500/15 text-emerald-400" }
      : source.requiresKey
        ? { label: "缺少 Key", className: "bg-amber-500/15 text-amber-400" }
        : { label: "免 Key", className: "bg-sky-500/15 text-sky-400" };

  return (
    <article className="rounded-2xl border border-border bg-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold">{source.name}</h3>
            <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", status.className)}>
              {status.label}
            </span>
            {source.category === "scraper" ? <Badge variant="warning">实验性</Badge> : null}
          </div>
          <p className="mt-1 text-xs leading-5 text-muted">{source.description}</p>
        </div>
        <Switch checked={source.enabled} onChange={toggle} />
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {source.supports.map((item) => (
          <Badge key={item} variant="muted">
            {item}
          </Badge>
        ))}
      </div>

      <div className="mt-3 rounded-xl bg-surface-2/60 p-3 text-[11px] leading-5 text-muted">
        <div>
          <span className="text-text">免费额度：</span>
          {source.freeQuota}
        </div>
        <div className="mt-1 flex flex-wrap gap-3">
          <a href={source.docsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent hover:underline">
            文档 <ExternalLink className="h-2.5 w-2.5" />
          </a>
          {source.keyUrl ? (
            <a href={source.keyUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent hover:underline">
              申请 Key <ExternalLink className="h-2.5 w-2.5" />
            </a>
          ) : null}
          {source.homepage ? (
            <a href={source.homepage} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent hover:underline">
              官网 <ExternalLink className="h-2.5 w-2.5" />
            </a>
          ) : null}
        </div>
      </div>

      {source.requiresKey ? (
        <div className="mt-3 space-y-2">
          <label className="block text-[11px] font-medium text-muted">
            {source.id === "assrt" ? "API Token" : "API Key"}
          </label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
              <input
                type="password"
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                placeholder={source.hasApiKey ? `已配置 ${source.apiKeyMasked}` : "粘贴 API Key"}
                className="focus-ring h-10 w-full rounded-xl border border-border bg-surface-2 pl-9 pr-3 text-xs"
                autoComplete="off"
              />
            </div>
            {source.hasApiKey ? (
              <Button variant="ghost" size="icon" onClick={clearKey} title="清除 Key">
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            ) : null}
          </div>
          {source.id === "opensubtitles" ? (
            <>
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  placeholder={source.hasUsername ? `账号 ${source.usernameMasked}` : "OpenSubtitles 用户名（可选）"}
                  className="focus-ring h-10 rounded-xl border border-border bg-surface-2 px-3 text-xs"
                  autoComplete="off"
                />
                <input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={source.hasPassword ? `密码 ${source.passwordMasked}` : "OpenSubtitles 密码（可选）"}
                  className="focus-ring h-10 rounded-xl border border-border bg-surface-2 px-3 text-xs"
                  autoComplete="off"
                />
              </div>
              <div className="text-[10px] text-muted">
                填写账号密码后，OpenSubtitles 下载会计入账号配额（免费 20 次/天），比匿名 5 次/天更多。
              </div>
            </>
          ) : null}
        </div>
      ) : (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-dashed border-border px-3 py-2 text-[11px] text-muted">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          该源无需 API Key，启用后可直接使用。
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-muted">
        <span>今日请求 {source.usage.requests}</span>
        <span>下载 {source.usage.downloads}</span>
        <span className={source.usage.errors ? "text-red-400" : ""}>错误 {source.usage.errors}</span>
        {health ? (
          <span className="inline-flex items-center gap-1">
            {health.ok ? (
              <CheckCircle2 className="h-3 w-3 text-emerald-400" />
            ) : (
              <XCircle className="h-3 w-3 text-red-400" />
            )}
            {health.ok ? "健康" : "异常"} · {health.ms}ms
          </span>
        ) : (
          <span className="inline-flex items-center gap-1">
            <AlertTriangle className="h-3 w-3 text-muted" /> 未测试
          </span>
        )}
      </div>
      {health && !health.ok ? (
        <div className="mt-1 line-clamp-2 text-[11px] text-red-300/80">{health.message}</div>
      ) : null}

      <div className="mt-4 flex items-center justify-end gap-2">
        <Button variant="outline" size="sm" onClick={test} disabled={testing || (source.requiresKey && !source.hasApiKey)}>
          {testing ? <Spinner /> : <TestTube2 className="h-3.5 w-3.5" />}
          测试
        </Button>
        <Button size="sm" onClick={() => save()} disabled={saving}>
          {saving ? <Spinner /> : <Loader2 className={saving ? "h-3.5 w-3.5 animate-spin" : "hidden"} />}
          保存
        </Button>
      </div>
    </article>
  );
}
