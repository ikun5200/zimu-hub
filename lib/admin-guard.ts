import { NextResponse } from "next/server";
import { getAdminSession } from "./auth";

export type AdminGuard =
  | { ok: true; username: string }
  | { ok: false; response: NextResponse };

export async function requireAdmin(): Promise<AdminGuard> {
  const session = await getAdminSession();
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json({ error: "未登录或会话已过期" }, { status: 401 }),
    };
  }
  return { ok: true, username: session.u };
}

export function assertSameOrigin(request: Request): NextResponse | null {
  const origin = request.headers.get("origin");
  if (!origin) return null;
  try {
    const url = new URL(origin);
    const host = request.headers.get("host") || "";
    if (url.host !== host) {
      return NextResponse.json({ error: "非法来源" }, { status: 403 });
    }
  } catch {
    return NextResponse.json({ error: "非法来源" }, { status: 403 });
  }
  return null;
}
