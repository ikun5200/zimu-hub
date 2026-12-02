import type { ProviderContext, SubtitleFormat } from "../types";

export class ProviderConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProviderConfigError";
  }
}

export class ProviderRequestError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = "ProviderRequestError";
    this.status = status;
  }
}

export interface RequestOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: BodyInit;
  timeoutMs?: number;
  signal?: AbortSignal;
  redirect?: RequestRedirect;
}

export const DEFAULT_USER_AGENT =
  "ZimuHub/1.0 (+https://github.com/ikun5200/zimu-hub)";

function looksLikeHtml(text: string): boolean {
  return /^\s*(?:<!doctype\s+html|<html[\s>])/i.test(text);
}

function describeHttpError(response: Response, text: string): string {
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("text/html") || looksLikeHtml(text)) {
    return `HTTP ${response.status}（字幕源返回 HTML 页面，可能被反爬拦截）`;
  }
  return `HTTP ${response.status}${text ? `：${text.slice(0, 160)}` : ""}`;
}

export async function httpRequest(url: string, options: RequestOptions = {}): Promise<Response> {
  const timeoutMs = options.timeoutMs ?? 15_000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error("request timeout")), timeoutMs);
  const signals: AbortSignal[] = [controller.signal];
  if (options.signal) signals.push(options.signal);
  const signal =
    signals.length > 1 && typeof AbortSignal.any === "function"
      ? AbortSignal.any(signals)
      : controller.signal;

  try {
    const response = await fetch(url, {
      method: options.method || "GET",
      headers: {
        "User-Agent": DEFAULT_USER_AGENT,
        Accept: "application/json, text/plain, */*",
        ...options.headers,
      },
      body: options.body,
      signal,
      redirect: options.redirect || "follow",
      cache: "no-store",
    });
    return response;
  } finally {
    clearTimeout(timer);
  }
}

export async function readJson<T>(response: Response): Promise<T> {
  const text = await response.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ProviderRequestError(
      looksLikeHtml(text)
        ? `返回的不是 JSON（HTTP ${response.status}，响应为 HTML 页面，可能被反爬拦截）`
        : `返回的不是 JSON（HTTP ${response.status}）：${text.slice(0, 160)}`,
      response.status
    );
  }
}

export async function fetchJson<T>(
  url: string,
  options: RequestOptions = {}
): Promise<{ data: T; response: Response }> {
  const response = await httpRequest(url, options);
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new ProviderRequestError(describeHttpError(response, text), response.status);
  }
  return { data: await readJson<T>(response), response };
}

export async function fetchBuffer(
  url: string,
  options: RequestOptions = {}
): Promise<{ buffer: Buffer; response: Response; contentType: string }> {
  const response = await httpRequest(url, options);
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new ProviderRequestError(describeHttpError(response, text), response.status);
  }
  const arrayBuffer = await response.arrayBuffer();
  return {
    buffer: Buffer.from(arrayBuffer),
    response,
    contentType: response.headers.get("content-type") || "",
  };
}

export function requireKey(ctx: ProviderContext, label = "API Key"): string {
  if (!ctx.config.apiKey) {
    throw new ProviderConfigError(`未配置 ${label}`);
  }
  return ctx.config.apiKey;
}

export function toAbsolute(base: string, value: string | undefined | null): string | undefined {
  if (!value) return undefined;
  try {
    return new URL(value, base).toString();
  } catch {
    return undefined;
  }
}

export function normalizeFormat(value: string | undefined | null): SubtitleFormat {
  const ext = (value || "").toLowerCase().replace(/^\./, "");
  if (ext === "srt" || ext === "vtt" || ext === "ass" || ext === "ssa" || ext === "sub") return ext;
  if (ext === "zip" || ext === "rar" || ext === "7z") return "zip";
  return "unknown";
}

export function guessFormatFromFilename(filename: string): SubtitleFormat {
  const ext = filename.toLowerCase().split(".").pop() || "";
  return normalizeFormat(ext);
}

export function languageCodes(input: string | undefined): string[] {
  if (!input) return [];
  return input
    .split(",")
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);
}

export function providerLog(provider: string, message: string, error?: unknown): void {
  if (process.env.NODE_ENV === "production") {
    if (error) console.error(`[${provider}] ${message}`, error);
  } else {
    if (error) console.warn(`[${provider}] ${message}`, error);
    else console.log(`[${provider}] ${message}`);
  }
}
