import { NextRequest, NextResponse } from "next/server";
import { getClientIp } from "@/lib/auth";
import { getSetting } from "@/lib/db";
import { verifyDownloadToken } from "@/lib/download-token";
import { prepareDownload, type RequestedFormat } from "@/lib/provider-runtime";
import { ProviderConfigError } from "@/lib/providers/base";
import { rateLimit, cleanupRateLimits } from "@/lib/rate-limit";
import { hashKey } from "@/lib/utils";
import type { SubtitleFormat } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseFormat(value: string | null): RequestedFormat {
  const allowed: SubtitleFormat[] = ["srt", "vtt", "ass", "ssa", "sub"];
  if (value === "original") return "original";
  if (value && allowed.includes(value as SubtitleFormat)) return value as SubtitleFormat;
  return "original";
}

export async function GET(request: NextRequest) {
  const ip = getClientIp(request);
  const limit = Number(getSetting("download_rate_limit", "20")) || 20;
  const rl = rateLimit(`download:${hashKey(ip)}`, limit);
  if (!rl.ok) {
    return NextResponse.json({ error: "下载过于频繁，请稍后再试" }, { status: 429 });
  }
  cleanupRateLimits();

  const token = request.nextUrl.searchParams.get("token");
  const result = verifyDownloadToken(token);
  if (!result) {
    return NextResponse.json({ error: "下载链接无效或已过期" }, { status: 400 });
  }

  try {
    const prepared = await prepareDownload(result, parseFormat(request.nextUrl.searchParams.get("format")));
    const asciiName = prepared.filename.replace(/[^\x20-\x7E]/g, "_") || "subtitle.srt";
    return new Response(new Uint8Array(prepared.buffer), {
      headers: {
        "Content-Type": prepared.contentType,
        "Content-Disposition": `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(prepared.filename)}`,
        "Content-Length": String(prepared.buffer.length),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    const raw = error instanceof Error ? error.message : "下载失败";
    const message = /<html|<!doctype/i.test(raw)
      ? "字幕源返回了异常响应，可能触发了反爬限制。请换一条字幕或稍后重试。"
      : raw;
    const status = error instanceof ProviderConfigError ? 400 : 502;
    return NextResponse.json({ error: message, provider: result.provider }, { status });
  }
}
