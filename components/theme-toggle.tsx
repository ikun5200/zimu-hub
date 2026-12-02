"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme, type ThemePreference } from "./theme-provider";
import { cn } from "@/lib/cn";

const ORDER: ThemePreference[] = ["system", "dark", "light"];

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  const next = ORDER[(ORDER.indexOf(theme) + 1) % ORDER.length];
  const Icon = theme === "system" ? Monitor : theme === "dark" ? Moon : Sun;
  const label = theme === "system" ? "跟随系统" : theme === "dark" ? "深色" : "浅色";

  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      className={cn(
        "pressable focus-ring inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface/70 text-muted hover:text-text",
        className
      )}
      title={`主题：${label}（点击切换）`}
      aria-label={`主题：${label}，点击切换`}
    >
      <Icon className="h-4 w-4" />
    </button>
  );
}
