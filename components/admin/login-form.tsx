"use client";

import { LockKeyhole, LogIn, User } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

export function LoginForm() {
  const router = useRouter();
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "登录失败");
      toast.success("登录成功");
      router.push("/admin");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "登录失败");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="hero-glow flex min-h-dvh items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent text-white shadow-[0_12px_32px_var(--ring)]">
            <LockKeyhole className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">管理后台</h1>
          <p className="mt-1 text-sm text-muted">字幕汇聚 · Zimu Hub</p>
        </div>

        <form
          onSubmit={onSubmit}
          className="rounded-3xl border border-border bg-surface p-6 shadow-card"
        >
          <label className="block text-xs font-medium text-muted" htmlFor="username">
            用户名
          </label>
          <div className="relative mt-1.5">
            <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              id="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
              className="focus-ring h-11 w-full rounded-xl border border-border bg-surface-2 pl-10 pr-3 text-sm"
              required
            />
          </div>

          <label className="mt-4 block text-xs font-medium text-muted" htmlFor="password">
            密码
          </label>
          <div className="relative mt-1.5">
            <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              id="password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              className="focus-ring h-11 w-full rounded-xl border border-border bg-surface-2 pl-10 pr-3 text-sm"
              required
            />
          </div>

          {error ? (
            <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {error}
            </div>
          ) : null}

          <Button type="submit" className="mt-5 w-full" disabled={loading}>
            {loading ? <Spinner /> : <LogIn className="h-4 w-4" />}
            登录
          </Button>
        </form>

        <div className="mt-5 text-center text-xs text-muted">
          <a href="/" className="hover:text-text">
            ← 返回网站
          </a>
        </div>
      </div>
    </div>
  );
}
