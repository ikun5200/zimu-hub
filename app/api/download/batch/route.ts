import { NextRequest, NextResponse } from "next/server";
import JSZip from "jszip";
import { getClientIp } from "@/lib/auth";
import { verifyDownloadToken } from "@/lib/download-token";
import { prepareDownload, type RequestedFormat } from "@/lib/provider-runtime";
import { rateLimit } from "@/lib/rate-limit";
import { hashKey, sanitizeFilename } from "@/lib/utils";
import type { SubtitleFormat } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseFormat(value: unknown): RequestedFormat {
  const allowed: SubtitleFormat[] = ["srt", "vtt", "ass", "ssa", "sub"];
  if (value === "original") return "original";
  if (typeof value === "string" && allowed.includes(value as SubtitleFormat)) return value as SubtitleFormat;
  return "original";
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = rateLimit(`batch:${hashKey(ip)}`, 6);
  if (!rl.ok) {
    return NextResponse.json({ error: "打包过于频繁，请稍后再试" }, { status: 429 });
  }

  let body: { tokens?: unknown; format?: unknown };
  try {
    body = (await request.json()) as { tokens?: unknown; format?: unknown };
  } catch {
    return NextResponse.json({ error: "请求格式错误" }, { status: 400 });
  }

  const tokens = Array.isArray(body.tokens)
    ? body.tokens.filter((token): token is string => typeof token === "string").slice(0, 20)
    : [];
  if (!tokens.length) {
    return NextResponse.json({ error: "请至少选择一条字幕" }, { status: 400 });
  }

  const format = parseFormat(body.format);
  const zip = new JSZip();
  const usedNames = new Set<string>();
  const errors: string[] = [];

  for (const token of tokens) {
    const result = verifyDownloadToken(token);
    if (!result) {
      errors.push("有一条字幕链接无效或已过期");
      continue;
    }
    try {
      const prepared = await prepareDownload(result, format);
      let name = sanitizeFilename(prepared.filename);
      if (usedNames.has(name)) {
        const dot = name.lastIndexOf(".");
        const base = dot > 0 ? name.slice(0, dot) : name;
        const ext = dot > 0 ? name.slice(dot) : "";
        let index = 2;
        while (usedNames.has(`${base}-${index}${ext}`)) index++;
        name = `${base}-${index}${ext}`;
      }
      usedNames.add(name);
      zip.file(name, prepared.buffer);
    } catch (error) {
      errors.push(`${result.mediaTitle || result.provider}: ${error instanceof Error ? error.message : "下载失败"}`);
    }
  }

  if (!usedNames.size) {
    return NextResponse.json(
      { error: errors[0] || "没有可下载的字幕", details: errors },
      { status: 500 }
    );
  }

  if (errors.length) {
    zip.file("_errors.txt", `以下字幕下载失败：\n\n${errors.join("\n")}\n`);
  }

  const content = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
  const stamp = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 16);
  return new Response(new Uint8Array(content), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="zimu-hub-subtitles-${stamp}.zip"`,
      "Content-Length": String(content.length),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
