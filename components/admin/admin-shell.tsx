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
      <header className="sticky top-0 z-40 border-b border-border bg-bg/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
          <Link href="/admin" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-white shadow-[0_8px_24px_var(--ring)]">
              <Languages className="h-[18px] w-[18px]" />
            </span>
            <div className="leading-tight">
              <div className="text-sm font-semibold">字幕汇聚</div>
              <div className="text-[10px] text-muted">管理后台</div>
            </div>
          </Link>

          <nav className="ml-6 hidden items-center gap-1 md:flex">
            {NAV.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "pressable flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium",
                    isActive(item.href)
                      ? "bg-accent/15 text-[color-mix(in_srgb,var(--accent)_85%,white)]"
                      : "text-muted hover:bg-surface-2 hover:text-text"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <span className="hidden text-xs text-muted sm:block">{username}</span>
            <ThemeToggle />
            <Link
              href="/"
              className="pressable focus-ring hidden h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface text-muted hover:text-text sm:inline-flex"
              title="查看网站"
            >
              <ExternalLink className="h-4 w-4" />
            </Link>
            <button
              type="button"
              onClick={logout}
              className="pressable focus-ring inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-xs text-muted hover:text-text"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">退出</span>
            </button>
          </div>
        </div>

        <nav className="scrollbar-none flex gap-1 overflow-x-auto border-t border-border px-4 py-2 md:hidden">
          {NAV.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "pressable flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium",
                  isActive(item.href)
                    ? "bg-accent/15 text-[color-mix(in_srgb,var(--accent)_85%,white)]"
                    : "text-muted"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
