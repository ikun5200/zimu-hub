"use client";

import { AlertCircle, Download, FileText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Spinner } from "@/components/ui/spinner";
import type { SubtitleResult } from "@/lib/types";

export interface PreviewState {
  result: SubtitleResult;
  loading: boolean;
  error?: string;
  data?: {
    filename: string;
    format: string;
    encoding: string;
    totalCues: number;
    cues: { index: number; start: number; end: number; startText: string; endText: string; text: string }[];
  };
}

function friendlyError(message?: string): string {
  if (!message) return "预览失败，请稍后重试。";
  const status = message.match(/HTTP\s+(\d{3})/i)?.[1];
  if (message.length > 140 || message.includes("<") || status) {
    return `字幕源返回异常响应${status ? `（HTTP ${status}）` : ""}，可能触发了反爬限制或链接已失效。可以换一条字幕，或直接下载试试。`;
  }
  return message;
}

export function PreviewModal({
  preview,
  onClose,
  onDownload,
}: {
  preview: PreviewState | null;
  onClose: () => void;
  onDownload: (result: SubtitleResult) => void;
}) {
  return (
    <Modal
      open={Boolean(preview)}
      onClose={onClose}
      title={preview ? `字幕预览 · ${preview.result.languageLabel}` : "字幕预览"}
    >
      {preview?.loading ? (
        <div className="flex items-center gap-2.5 py-10 text-sm text-muted">
          <Spinner className="text-accent" /> 正在拉取字幕并解析…
        </div>
      ) : preview?.error ? (
        <div>
          <div className="rounded-xl bg-[var(--danger-soft)] p-4">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
              <div>
                <div className="text-sm font-medium text-danger">无法预览这条字幕</div>
                <p className="mt-1 text-xs leading-5 text-muted">{friendlyError(preview.error)}</p>
              </div>
            </div>
          </div>
          <div className="safe-bottom sticky bottom-0 -mx-5 -mb-5 mt-4 border-t border-border bg-surface/95 px-5 pt-3 backdrop-blur">
            <Button className="w-full sm:w-auto" onClick={() => onDownload(preview.result)}>
              <Download className="h-4 w-4" /> 直接下载这条字幕
            </Button>
          </div>
        </div>
      ) : preview?.data ? (
        <div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
            <Badge variant="muted">{preview.data.format.toUpperCase()}</Badge>
            <Badge variant="muted">{preview.data.encoding}</Badge>
            <span className="tabular-nums">{preview.data.totalCues} 句</span>
            <span className="inline-flex min-w-0 items-center gap-1">
              <FileText className="h-3 w-3 shrink-0" />
              <span className="truncate">{preview.data.filename}</span>
            </span>
          </div>

          <div className="mt-3 line-clamp-1 text-sm font-medium" title={preview.result.release || preview.result.mediaTitle}>
            {preview.result.release || preview.result.mediaTitle}
          </div>
          <div className="mt-0.5 text-[11px] text-muted">
            {preview.result.providerName}
            {preview.result.uploader ? ` · by ${preview.result.uploader}` : ""}
          </div>

          <div className="mt-4 space-y-2">
            {preview.data.cues.map((cue) => (
              <div key={cue.index} className="rounded-xl border border-border-soft bg-surface-2/45 p-3">
                <div className="mb-1 font-mono text-[10px] tabular-nums text-muted">
                  {cue.startText} → {cue.endText}
                </div>
                <div className="whitespace-pre-wrap text-sm leading-6">{cue.text}</div>
              </div>
            ))}
          </div>

          <div className="safe-bottom sticky bottom-0 -mx-5 -mb-5 mt-4 border-t border-border bg-surface/95 px-5 pt-3 backdrop-blur">
            <Button className="w-full sm:w-auto" onClick={() => onDownload(preview.result)}>
              <Download className="h-4 w-4" /> 下载这条字幕
            </Button>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
