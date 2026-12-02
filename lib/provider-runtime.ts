import {
  getSourceConfig,
  getSubtitleCache,
  incrementSourceUsage,
  logDownload,
  setSubtitleCache,
} from "./db";
import { getProvider } from "./providers";
import { extractSubtitleFromArchive, isArchive } from "./subtitles/archive";
import { convertSubtitle, detectSubtitleFormat, decodeSubtitle } from "./subtitles/format";
import type { SubtitleFormat, SubtitleResult } from "./types";
import { sanitizeFilename } from "./utils";

export type RequestedFormat = SubtitleFormat | "original";

export interface PreparedDownload {
  buffer: Buffer;
  filename: string;
  format: SubtitleFormat;
  contentType: string;
}

function contentTypeFor(format: SubtitleFormat): string {
  switch (format) {
    case "vtt":
      return "text/vtt; charset=utf-8";
    case "ass":
    case "ssa":
      return "text/x-ssa; charset=utf-8";
    case "sub":
      return "text/plain; charset=utf-8";
    case "srt":
    default:
      return "application/x-subrip; charset=utf-8";
  }
}

function fallbackFilename(result: SubtitleResult, format: SubtitleFormat): string {
  const ext = format === "ssa" ? "ass" : format;
  return sanitizeFilename(
    `${result.mediaTitle || "subtitle"}.${result.language || "unknown"}.${ext}`
  );
}

function normalizeFilename(filename: string, format: SubtitleFormat): string {
  const safe = sanitizeFilename(filename);
  if (/\.[a-z0-9]{2,4}$/i.test(safe)) return safe;
  return `${safe}.${format === "ssa" ? "ass" : format}`;
}

export async function prepareDownload(
  result: SubtitleResult,
  requestedFormat: RequestedFormat = "original",
  options: { log?: boolean } = {}
): Promise<PreparedDownload> {
  const provider = getProvider(result.provider);
  if (!provider) throw new Error("未知的字幕源");
  const config = getSourceConfig(result.provider);
  if (!config) throw new Error("字幕源不存在");
  if (!config.enabled) throw new Error("该字幕源已被管理员禁用");
  if (provider.requiresKey && !config.apiKey) throw new Error("该字幕源未配置 API Key");

  const rawKey = `${result.provider}:${result.id}:raw`;
  let cached = getSubtitleCache(rawKey);
  let filename = "";
  let sourceFormat: SubtitleFormat = result.format;

  if (cached) {
    filename = cached.filename;
    sourceFormat = cached.format as SubtitleFormat;
  } else {
    const downloaded = await provider.download(result, {
      config,
      timeoutMs: 30_000,
    });
    let buffer = downloaded.buffer;
    let name = downloaded.filename || fallbackFilename(result, result.format);
    if (isArchive(buffer)) {
      const extracted = await extractSubtitleFromArchive(buffer, result.episode);
      buffer = extracted.buffer;
      if (extracted.filename) name = extracted.filename;
    }
    const decoded = decodeSubtitle(buffer);
    sourceFormat = detectSubtitleFormat(decoded.text, name);
    filename = normalizeFilename(name, sourceFormat);
    setSubtitleCache(rawKey, result.provider, result.id, filename, sourceFormat, buffer);
    cached = { filename, format: sourceFormat, content: buffer };
    incrementSourceUsage(result.provider, "downloads");
  }

  let outputBuffer = cached.content;
  let outputFilename = filename || fallbackFilename(result, sourceFormat);
  let outputFormat = sourceFormat;

  if (requestedFormat !== "original" && requestedFormat !== sourceFormat) {
    const converted = convertSubtitle(cached.content, outputFilename, requestedFormat);
    outputBuffer = converted.buffer;
    outputFilename = converted.filename;
    outputFormat = converted.format;
  }

  if (options.log !== false) {
    logDownload({
      provider: result.provider,
      subtitleId: result.id,
      title: result.mediaTitle,
      language: result.language,
      format: outputFormat,
      bytes: outputBuffer.length,
    });
  }

  return {
    buffer: outputBuffer,
    filename: normalizeFilename(outputFilename, outputFormat),
    format: outputFormat,
    contentType: contentTypeFor(outputFormat),
  };
}
