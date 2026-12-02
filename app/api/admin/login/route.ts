import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, getClientIp } from "@/lib/auth";
import { createSessionToken } from "@/lib/crypto";
import { logAudit, verifyAdminCredentials } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { hashKey } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = rateLimit(`login:${hashKey(ip)}`, 5, 5 * 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { error: "登录尝试过多，请 5 分钟后再试" },
      { status: 429 }
    );
  }

  let body: { username?: unknown; password?: unknown };
  try {
    body = (await request.json()) as { username?: unknown; password?: unknown };
  } catch {
    return NextResponse.json({ error: "请求格式错误" }, { status: 400 });
  }

  const username = typeof body.username === "string" ? body.username.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!username || !password) {
    return NextResponse.json({ error: "请输入用户名和密码" }, { status: 400 });
  }

  if (!verifyAdminCredentials(username, password)) {
    logAudit("admin.login.failed", { username, ip: hashKey(ip) });
    return NextResponse.json({ error: "用户名或密码错误" }, { status: 401 });
  }

  const token = createSessionToken(username);
  const response = NextResponse.json({ ok: true, username });
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 7 * 24 * 3600,
    secure: process.env.COOKIE_SECURE === "true",
  });
  logAudit("admin.login", { username });
  return response;
}
