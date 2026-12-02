import { NextResponse } from "next/server";
import { SESSION_COOKIE, getAdminSession } from "@/lib/auth";
import { logAudit } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const session = await getAdminSession();
  if (session) logAudit("admin.logout", { username: session.u });
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
