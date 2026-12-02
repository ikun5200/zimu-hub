"use client";

import {
  Database,
  ExternalLink,
  HardDrive,
  LayoutDashboard,
  Languages,
  LogOut,
  ScrollText,
  Settings,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/cn";

const NAV = [
  { href: "/admin", label: "概览", icon: LayoutDashboard },
  { href: "/admin/sources", label: "字幕源", icon: Database },
  { href: "/admin/logs", label: "日志", icon: ScrollText },
  { href: "/admin/cache", label: "缓存", icon: HardDrive },
  { href: "/admin/settings", label: "设置", icon: Settings },
];

export function AdminShell({
  username,
  children,
}: {
  username: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const isActive = (href: string) =>
    href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);

  const logout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    toast.success("已退出登录");
    router.push("/admin/login");
    router.refresh();
  };

  return (
    <div className="min-h-dvh bg-bg">
      <header className="sticky top-0 z-40 border-b border-border bg-bg/80 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6">
          <Link href="/admin" className="flex shrink-0 items-center gap-2.5" aria-label="管理后台首页">
            <span className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-accent text-white shadow-[inset_0_1px_0_rgba(255,255,255,.2),0_8px_20px_-10px_rgba(229,9,20,.9)]">
              <Languages className="h-[18px] w-[18px]" strokeWidth={2.2} />
            </span>
            <span className="flex flex-col leading-none">
              <span className="text-[15px] font-semibold tracking-tight">字幕汇聚</span>
              <span className="mt-1 text-[9px] font-medium uppercase tracking-[0.24em] text-muted">
                管理后台
              </span>
            </span>
          </Link>

          <nav className="hidden items-center gap-0.5 rounded-xl border border-border bg-surface/60 p-1 md:flex">
            {NAV.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                    isActive(item.href)
                      ? "bg-surface-3 text-text"
                      : "text-muted hover:text-text"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <span className="hidden text-[11px] text-muted sm:block">{username}</span>
            <ThemeToggle />
            <Link
              href="/"
              className="btn btn-outline btn-icon hidden sm:inline-flex"
              aria-label="查看网站"
              title="查看网站"
            >
              <ExternalLink className="h-4 w-4" />
            </Link>
            <button type="button" onClick={logout} className="btn btn-ghost btn-sm" aria-label="退出登录">
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">退出</span>
            </button>
          </div>
        </div>

        <nav className="no-scrollbar flex gap-1 overflow-x-auto border-t border-border px-4 py-2 md:hidden">
          {NAV.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                  isActive(item.href) ? "bg-surface-3 text-text" : "text-muted"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
    </div>
  );
}
