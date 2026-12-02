import { NextRequest, NextResponse } from "next/server";
import { assertSameOrigin, requireAdmin } from "@/lib/admin-guard";
import {
  clearSearchCache,
  clearSubtitleCache,
  getCacheStats,
  logAudit,
} from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  return NextResponse.json(getCacheStats());
}

export async function DELETE(request: NextRequest) {
  const originError = assertSameOrigin(request);
  if (originError) return originError;
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  let type = "all";
  try {
    const body = (await request.json()) as { type?: unknown };
    if (body.type === "search" || body.type === "subtitle" || body.type === "all") {
      type = body.type;
    }
  } catch {
    // 默认全部清理
  }

  const removed: { search: number; subtitle: number } = { search: 0, subtitle: 0 };
  if (type === "search" || type === "all") removed.search = clearSearchCache();
  if (type === "subtitle" || type === "all") removed.subtitle = clearSubtitleCache();
  logAudit("cache.clear", { type, removed });
  return NextResponse.json({ ok: true, removed, stats: getCacheStats() });
}
