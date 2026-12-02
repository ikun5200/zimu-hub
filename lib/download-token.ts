import crypto from "crypto";
import type { SubtitleResult } from "./types";

const VERSION = 1;
const DEFAULT_TTL_SECONDS = 60 * 60 * 6;

function secret(): string {
  return process.env.SESSION_SECRET || "zimu-hub-dev-secret-change-me";
}

function sign(body: string): string {
  return crypto.createHmac("sha256", secret()).update(body).digest("base64url");
}

export function createDownloadToken(result: SubtitleResult, ttlSeconds = DEFAULT_TTL_SECONDS): string {
  const payload = {
    v: VERSION,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
    r: result,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body)}`;
}

export function verifyDownloadToken(token: string | null | undefined): SubtitleResult | null {
  if (!token) return null;
  const [body, signature] = token.split(".");
  if (!body || !signature) return null;
  const expected = sign(body);
  try {
    const a = Buffer.from(signature);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as {
      v?: number;
      exp?: number;
      r?: SubtitleResult;
    };
    if (payload.v !== VERSION || !payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    if (!payload.r?.provider || !payload.r?.downloadId) return null;
    return payload.r;
  } catch {
    return null;
  }
}
