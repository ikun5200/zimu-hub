import { NextRequest, NextResponse } from "next/server";
import { getClientIp } from "@/lib/auth";
import { getSetting } from "@/lib/db";
import { verifyDownloadToken } from "@/lib/download-token";
import { prepareDownload } from "@/lib/provider-runtime";
import { rateLimit } from "@/lib/rate-limit";
import { previewSubtitle } from "@/lib/subtitles/format";
import { hashKey } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const ip = getClientIp(request);
  const limit = Number(getSetting("download_rate_limit", "20")) || 20;
  const rl = rateLimit(`preview:${hashKey(ip)}`, limit * 2);
  if (!rl.ok) {
    return NextResponse.json({ error: "预览过于频繁，请稍后再试" }, { status: 429 });
  }

  const token = request.nextUrl.searchParams.get("token");
  const result = verifyDownloadToken(token);
  if (!result) {
    return NextResponse.json({ error: "预览链接无效或已过期" }, { status: 400 });
  }

  try {
    const prepared = await prepareDownload(result, "original", { log: false });
    const preview = previewSubtitle(prepared.buffer, prepared.filename, 8);
    return NextResponse.json({
      filename: prepared.filename,
      format: preview.format,
      encoding: preview.encoding,
      totalCues: preview.totalCues,
      cues: preview.cues,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "预览失败" },
      { status: 500 }
    );
  }
}
