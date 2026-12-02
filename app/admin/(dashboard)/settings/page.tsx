"use client";

import { KeyRound, Save, Settings, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";

interface SettingsPayload {
  siteName: string;
  defaultLanguages: string;
  tmdbApiKeyMasked: string;
  searchCacheTtl: number;
  subtitleCacheTtl: number;
  searchRateLimit: number;
  downloadRateLimit: number;
  adminUsername: string;
}

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<SettingsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [tmdbApiKey, setTmdbApiKey] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/settings", { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "加载失败");
      setSettings(payload);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const save = async () => {
    if (!settings) return;
    setSaving(true);
    try {
      const body: Record<string, unknown> = {
        siteName: settings.siteName,
        defaultLanguages: settings.defaultLanguages,
        searchCacheTtl: settings.searchCacheTtl,
        subtitleCacheTtl: settings.subtitleCacheTtl,
        searchRateLimit: settings.searchRateLimit,
        downloadRateLimit: settings.downloadRateLimit,
      };
      if (tmdbApiKey.trim()) body.tmdbApiKey = tmdbApiKey.trim();
      const response = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "保存失败");
      toast.success("设置已保存");
      setTmdbApiKey("");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  const clearTmdb = async () => {
    if (!window.confirm("确定清除 TMDB API Key？")) return;
    try {
      const response = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tmdbApiKey: "__CLEAR__" }),
      });
      if (!response.ok) throw new Error("清除失败");
      toast.success("已清除 TMDB API Key");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "清除失败");
    }
  };

  const changePassword = async () => {
    if (!newPassword || newPassword !== confirmPassword) {
      toast.error("两次输入的新密码不一致");
      return;
    }
    setPasswordSaving(true);
    try {
      const response = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminPassword: newPassword, currentPassword }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "修改失败");
      toast.success("管理员密码已更新");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "修改失败");
    } finally {
      setPasswordSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  if (!settings) {
    return (
      <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-5 text-sm text-red-300">
        加载失败
        <Button variant="outline" size="sm" className="ml-3" onClick={load}>
          重试
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">设置</h1>
        <p className="mt-1 text-sm text-muted">站点信息、元数据、缓存、限流与管理员密码</p>
      </div>

      <section className="rounded-2xl border border-border bg-surface p-5">
        <div className="mb-4 flex items-center gap-2">
          <Settings className="h-4 w-4 text-accent" />
          <h2 className="text-sm font-semibold">站点</h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="站点名称">
            <input
              value={settings.siteName}
              onChange={(event) => setSettings({ ...settings, siteName: event.target.value })}
              className="focus-ring h-10 w-full rounded-xl border border-border bg-surface-2 px-3 text-sm"
            />
          </Field>
          <Field label="默认语言（逗号分隔）">
            <input
              value={settings.defaultLanguages}
              onChange={(event) => setSettings({ ...settings, defaultLanguages: event.target.value })}
              className="focus-ring h-10 w-full rounded-xl border border-border bg-surface-2 px-3 text-sm"
            />
          </Field>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-5">
        <div className="mb-4 flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-accent" />
          <h2 className="text-sm font-semibold">TMDB 元数据</h2>
          <Badge variant="muted">可选</Badge>
        </div>
        <p className="mb-3 text-xs leading-5 text-muted">
          TMDB 用于补全海报、年份、类型，并让 Wyzie 按 TMDB ID 搜索。免费申请：
          <a
            href="https://www.themoviedb.org/settings/api"
            target="_blank"
            rel="noreferrer"
            className="ml-1 text-accent hover:underline"
          >
            themoviedb.org/settings/api
          </a>
        </p>
        <div className="flex gap-2">
          <input
            type="password"
            value={tmdbApiKey}
            onChange={(event) => setTmdbApiKey(event.target.value)}
            placeholder={settings.tmdbApiKeyMasked ? `已配置 ${settings.tmdbApiKeyMasked}` : "粘贴 TMDB API Key"}
            className="focus-ring h-10 flex-1 rounded-xl border border-border bg-surface-2 px-3 text-sm"
            autoComplete="off"
          />
          {settings.tmdbApiKeyMasked ? (
            <Button variant="ghost" size="sm" onClick={clearTmdb}>
              清除
            </Button>
          ) : null}
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-5">
        <div className="mb-4 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-accent" />
          <h2 className="text-sm font-semibold">缓存与限流</h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="搜索缓存（秒）">
            <input
              type="number"
              min={60}
              max={86400}
              value={settings.searchCacheTtl}
              onChange={(event) => setSettings({ ...settings, searchCacheTtl: Number(event.target.value) })}
              className="focus-ring h-10 w-full rounded-xl border border-border bg-surface-2 px-3 text-sm"
            />
          </Field>
          <Field label="字幕缓存（秒）">
            <input
              type="number"
              min={300}
              max={604800}
              value={settings.subtitleCacheTtl}
              onChange={(event) => setSettings({ ...settings, subtitleCacheTtl: Number(event.target.value) })}
              className="focus-ring h-10 w-full rounded-xl border border-border bg-surface-2 px-3 text-sm"
            />
          </Field>
          <Field label="搜索限流（次/分钟/IP）">
            <input
              type="number"
              min={1}
              max={300}
              value={settings.searchRateLimit}
              onChange={(event) => setSettings({ ...settings, searchRateLimit: Number(event.target.value) })}
              className="focus-ring h-10 w-full rounded-xl border border-border bg-surface-2 px-3 text-sm"
            />
          </Field>
          <Field label="下载限流（次/分钟/IP）">
            <input
              type="number"
              min={1}
              max={300}
              value={settings.downloadRateLimit}
              onChange={(event) => setSettings({ ...settings, downloadRateLimit: Number(event.target.value) })}
              className="focus-ring h-10 w-full rounded-xl border border-border bg-surface-2 px-3 text-sm"
            />
          </Field>
        </div>
        <div className="mt-4 flex justify-end">
          <Button size="sm" onClick={save} disabled={saving}>
            {saving ? <Spinner /> : <Save className="h-3.5 w-3.5" />}
            保存设置
          </Button>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-5">
        <div className="mb-4 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-accent" />
          <h2 className="text-sm font-semibold">管理员密码</h2>
          <Badge variant="muted">{settings.adminUsername}</Badge>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="当前密码">
            <input
              type="password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              className="focus-ring h-10 w-full rounded-xl border border-border bg-surface-2 px-3 text-sm"
              autoComplete="current-password"
            />
          </Field>
          <Field label="新密码">
            <input
              type="password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              className="focus-ring h-10 w-full rounded-xl border border-border bg-surface-2 px-3 text-sm"
              autoComplete="new-password"
            />
          </Field>
          <Field label="确认新密码">
            <input
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className="focus-ring h-10 w-full rounded-xl border border-border bg-surface-2 px-3 text-sm"
              autoComplete="new-password"
            />
          </Field>
        </div>
        <div className="mt-4 flex justify-end">
          <Button
            size="sm"
            variant="outline"
            onClick={changePassword}
            disabled={passwordSaving || !currentPassword || !newPassword}
          >
            {passwordSaving ? <Spinner /> : <KeyRound className="h-3.5 w-3.5" />}
            修改密码
          </Button>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-5 text-xs leading-6 text-muted">
        <div className="font-semibold text-text">部署信息</div>
        <div className="mt-2">
          管理员：<span className="text-text">{settings.adminUsername}</span>
          <br />
          数据目录：<code className="rounded bg-surface-2 px-1">/app/data</code>（NAS：
          <code className="rounded bg-surface-2 px-1">/vol1/1000/字幕汇聚/data</code>）
          <br />
          镜像：<code className="rounded bg-surface-2 px-1">ghcr.io/ikun5200/zimu-hub:latest</code>
          <br />
          更新：<code className="rounded bg-surface-2 px-1">cd /vol1/1000/字幕汇聚 && ./deploy.sh</code>
        </div>
      </section>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[11px] font-medium text-muted">{label}</span>
      {children}
    </label>
  );
}
