import { cookies } from "next/headers";
import { verifySessionToken } from "./crypto";

export const SESSION_COOKIE = "zimu_session";

export async function getAdminSession() {
  const store = await cookies();
  return verifySessionToken(store.get(SESSION_COOKIE)?.value);
}

export async function isAdmin(): Promise<boolean> {
  return Boolean(await getAdminSession());
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") || "local";
}
