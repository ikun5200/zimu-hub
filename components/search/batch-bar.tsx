"use client";

import { Package, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

const FORMAT_OPTIONS = [
  { id: "original", label: "原格式" },
  { id: "srt", label: "SRT" },
  { id: "vtt", label: "VTT" },
  { id: "ass", label: "ASS" },
];

export function BatchBar({
  count,
  format,
  onFormatChange,
  loading,
  onDownload,
  onClear,
}: {
  count: number;
  format: string;
  onFormatChange: (format: string) => void;
  loading: boolean;
  onDownload: () => void;
  onClear: () => void;
}) {
  if (!count) return null;

  return (
    <div className="fixed inset-x-3 bottom-[calc(0.75rem_+_env(safe-area-inset-bottom))] z-40 sm:left-1/2 sm:right-auto sm:w-auto sm:-translate-x-1/2">
      <div className="flex items-center gap-2 rounded-2xl border border-border bg-surface/95 p-2 pl-3 shadow-float backdrop-blur-xl">
        <div className="flex items-center gap-2 pr-1">
          <span className="flex h-7 min-w-7 items-center justify-center rounded-full bg-accent px-1.5 text-xs font-semibold tabular-nums text-white">
            {count}
          </span>
          <span className="text-xs text-muted">条已选</span>
        </div>
        <span className="hidden h-6 w-px bg-border sm:block" />
        <select
          value={format}
          onChange={(event) => onFormatChange(event.target.value)}
          aria-label="打包格式"
          className="h-9 rounded-lg border border-border bg-surface-2 px-2.5 text-xs text-text outline-none transition-colors focus:border-accent"
        >
          {FORMAT_OPTIONS.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
        <Button size="sm" onClick={onDownload} disabled={loading} className="flex-1 sm:flex-none">
          {loading ? <Spinner /> : <Package className="h-4 w-4" />}
          打包下载
        </Button>
        <Button variant="ghost" size="icon-sm" onClick={onClear} aria-label="清空选择">
          <X className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
