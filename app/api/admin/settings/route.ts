import { NextRequest, NextResponse } from "next/server";
import { assertSameOrigin, requireAdmin } from "@/lib/admin-guard";
import { maskSecret, verifyPassword } from "@/lib/crypto";
import {
  changeAdminPassword,
  getSetting,
  logAudit,
  setEncryptedSetting,
  setSetting,
} from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  return NextResponse.json({
    siteName: getSetting("site_name", "字幕汇聚"),
    defaultLanguages: getSetting("default_languages", "zh-cn,zh-tw,zh-en,en"),
    tmdbApiKeyMasked: maskSecret(getSetting("tmdb_api_key")),
    searchCacheTtl: Number(getSetting("search_cache_ttl", "600")),
    subtitleCacheTtl: Number(getSetting("subtitle_cache_ttl", "86400")),
    searchRateLimit: Number(getSetting("search_rate_limit", "30")),
    downloadRateLimit: Number(getSetting("download_rate_limit", "20")),
    adminUsername: getSetting("admin_username", "admin"),
  });
}

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(n)));
}

export async function PUT(request: NextRequest) {
  const originError = assertSameOrigin(request);
  if (originError) return originError;
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "请求格式错误" }, { status: 400 });
  }

  if (typeof body.siteName === "string") {
    const siteName = body.siteName.trim().slice(0, 60);
    if (!siteName) return NextResponse.json({ error: "站点名称不能为空" }, { status: 400 });
    setSetting("site_name", siteName);
  }

  if (typeof body.defaultLanguages === "string") {
    const languages = body.defaultLanguages
      .split(",")
      .map((language) => language.trim().toLowerCase())
      .filter((language) => /^[a-z]{2}(-[a-z]{2,4})?$/.test(language))
      .slice(0, 10);
    setSetting("default_languages", languages.join(",") || "zh-cn,zh-tw,zh-en,en");
  }

  if (body.searchCacheTtl !== undefined) {
    setSetting("search_cache_ttl", String(clamp(body.searchCacheTtl, 60, 86400, 600)));
  }
  if (body.subtitleCacheTtl !== undefined) {
    setSetting("subtitle_cache_ttl", String(clamp(body.subtitleCacheTtl, 300, 604800, 86400)));
  }
  if (body.searchRateLimit !== undefined) {
    setSetting("search_rate_limit", String(clamp(body.searchRateLimit, 1, 300, 30)));
  }
  if (body.downloadRateLimit !== undefined) {
    setSetting("download_rate_limit", String(clamp(body.downloadRateLimit, 1, 300, 20)));
  }

  if (typeof body.tmdbApiKey === "string" && !body.tmdbApiKey.startsWith("••••")) {
    setEncryptedSetting("tmdb_api_key", body.tmdbApiKey === "__CLEAR__" ? "" : body.tmdbApiKey.trim());
  }

  if (typeof body.adminPassword === "string" && body.adminPassword) {
    const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
    const storedHash = getSetting("admin_password_hash", "");
    if (!currentPassword || !storedHash || !verifyPassword(currentPassword, storedHash)) {
      return NextResponse.json({ error: "当前密码不正确" }, { status: 400 });
    }
    if (body.adminPassword.length < 6 || body.adminPassword.length > 100) {
      return NextResponse.json({ error: "新密码长度需在 6-100 位之间" }, { status: 400 });
    }
    changeAdminPassword(body.adminPassword);
    logAudit("admin.password.change", { username: auth.username });
  }

  logAudit("settings.update", {
    keys: Object.keys(body).filter((key) => key !== "currentPassword" && key !== "adminPassword"),
  });
  return NextResponse.json({ ok: true });
}
