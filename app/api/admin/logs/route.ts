import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import {
  getAuditLogs,
  getPopularSearches,
  getRecentDownloads,
  getRecentSearches,
} from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const limitParam = Number(request.nextUrl.searchParams.get("limit") || "50");
  const limit = Number.isFinite(limitParam) ? Math.min(200, Math.max(10, Math.floor(limitParam))) : 50;

  return NextResponse.json({
    recentSearches: getRecentSearches(limit),
    popularSearches: getPopularSearches(20),
    recentDownloads: getRecentDownloads(limit),
    auditLogs: getAuditLogs(limit),
  });
}
