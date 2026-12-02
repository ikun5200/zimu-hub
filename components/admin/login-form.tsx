"use client";

import { ArrowLeft, LockKeyhole, LogIn, User } from "lucide-react";
import Link from "next/link";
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
    <div className="relative isolate flex min-h-dvh items-center justify-center overflow-hidden px-4 py-12">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute left-1/2 top-[-260px] h-[560px] w-[820px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(229,9,20,.2),transparent)] blur-2xl" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,.03)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,.03)_1px,transparent_1px)] [background-size:64px_64px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_72%)]" />
      </div>

      <div className="w-full max-w-[400px]">
        <div className="mb-7 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-white shadow-[inset_0_1px_0_rgba(255,255,255,.2),0_16px_40px_-16px_rgba(229,9,20,.9)]">
            <LockKeyhole className="h-5 w-5" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">管理后台</h1>
          <p className="mt-1.5 text-sm text-muted">字幕汇聚 · Zimu Hub</p>
        </div>

        <form onSubmit={onSubmit} className="card p-6 shadow-float sm:p-7">
          <label className="block text-[11px] font-medium text-muted" htmlFor="username">
            用户名
          </label>
          <div className="relative mt-1.5">
            <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              id="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
              className="input pl-10"
              required
            />
          </div>

          <label className="mt-4 block text-[11px] font-medium text-muted" htmlFor="password">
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
              className="input pl-10"
              required
            />
          </div>

          {error ? (
            <div className="mt-4 rounded-xl bg-[var(--danger-soft)] px-3 py-2.5 text-xs leading-5 text-danger">
              {error}
            </div>
          ) : null}

          <Button type="submit" size="lg" className="mt-5 w-full" disabled={loading}>
            {loading ? <Spinner /> : <LogIn className="h-4 w-4" />}
            登录
          </Button>

          <p className="mt-4 text-center text-[11px] text-muted">仅限管理员访问</p>
        </form>

        <div className="mt-5 text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs text-muted transition-colors hover:text-text"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> 返回网站
          </Link>
        </div>
      </div>
    </div>
  );
}
