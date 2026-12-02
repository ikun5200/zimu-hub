import { NextRequest, NextResponse } from "next/server";
import { getClientIp } from "@/lib/auth";
import { getSetting } from "@/lib/db";
import { rateLimit, cleanupRateLimits } from "@/lib/rate-limit";
import { searchAll } from "@/lib/search";
import type { MediaType } from "@/lib/types";
import { hashKey } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseType(value: string | null): MediaType | undefined {
  if (value === "movie" || value === "tv" || value === "anime") return value;
  return undefined;
}

function parsePositiveInt(value: string | null): number | undefined {
  if (!value) return undefined;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0 || n > 10000) return undefined;
  return Math.floor(n);
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const q = (params.get("q") || "").trim();
  if (q.length < 2) {
    return NextResponse.json({ error: "请输入至少 2 个字符" }, { status: 400 });
  }
  if (q.length > 200) {
    return NextResponse.json({ error: "搜索词过长" }, { status: 400 });
  }

  const ip = getClientIp(request);
  const limit = Number(getSetting("search_rate_limit", "30")) || 30;
  const result = rateLimit(`search:${hashKey(ip)}`, limit);
  if (!result.ok) {
    return NextResponse.json(
      { error: "搜索过于频繁，请稍后再试" },
      {
        status: 429,
        headers: { "Retry-After": String(Math.max(1, Math.ceil((result.resetAt - Date.now()) / 1000))) },
      }
    );
  }
  cleanupRateLimits();

  const languages = (params.get("languages") || "")
    .split(",")
    .map((language) => language.trim())
    .filter(Boolean);

  try {
    const response = await searchAll(q, {
      type: parseType(params.get("type")),
      year: parsePositiveInt(params.get("year")),
      season: parsePositiveInt(params.get("season")),
      episode: parsePositiveInt(params.get("episode")),
      languages: languages.length ? languages : undefined,
      ipHash: hashKey(ip),
    });
    return NextResponse.json(response, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "搜索失败" },
      { status: 500 }
    );
  }
}
