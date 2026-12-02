import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import {
  getPopularSearches,
  getRecentDownloads,
  getRecentSearches,
  getSourceHealth,
  getStats,
  getTodayUsage,
} from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  return NextResponse.json({
    stats: getStats(),
    usage: getTodayUsage(),
    health: getSourceHealth(),
    popular: getPopularSearches(8),
    recentSearches: getRecentSearches(10),
    recentDownloads: getRecentDownloads(10),
    uptimeSeconds: Math.round(process.uptime()),
  });
}
