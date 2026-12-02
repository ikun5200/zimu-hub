import chardet from "chardet";
import iconv from "iconv-lite";
import type { SubtitleFormat } from "../types";

export interface SubtitleCue {
  index: number;
  start: number;
  end: number;
  text: string;
}

export interface DecodedSubtitle {
  text: string;
  encoding: string;
}

export interface PreviewResult {
  format: SubtitleFormat;
  encoding: string;
  totalCues: number;
  cues: { index: number; start: number; end: number; startText: string; endText: string; text: string }[];
}

const FORMAT_EXTENSIONS: Record<string, SubtitleFormat> = {
  srt: "srt",
  vtt: "vtt",
  ass: "ass",
  ssa: "ssa",
  sub: "sub",
};

export function decodeSubtitle(buffer: Buffer): DecodedSubtitle {
  if (buffer.length >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf) {
    return { text: buffer.subarray(3).toString("utf8"), encoding: "utf-8" };
  }
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) {
    return { text: iconv.decode(buffer.subarray(2), "utf-16le"), encoding: "utf-16le" };
  }
  if (buffer.length >= 2 && buffer[0] === 0xfe && buffer[1] === 0xff) {
    return { text: iconv.decode(buffer.subarray(2), "utf-16be"), encoding: "utf-16be" };
  }

  const utf8 = buffer.toString("utf8");
  if (!utf8.includes("\uFFFD")) {
    return { text: utf8, encoding: "utf-8" };
  }

  const detected = chardet.detect(buffer);
  if (detected && iconv.encodingExists(detected)) {
    const text = iconv.decode(buffer, detected);
    if (!text.includes("\uFFFD")) {
      return { text, encoding: detected.toLowerCase() };
    }
  }

  for (const encoding of ["gb18030", "big5", "shift_jis", "windows-1252"]) {
    if (!iconv.encodingExists(encoding)) continue;
    const text = iconv.decode(buffer, encoding);
    if (!text.includes("\uFFFD")) return { text, encoding };
  }

  return { text: utf8, encoding: "utf-8" };
}

export function detectSubtitleFormat(text: string, filename?: string): SubtitleFormat {
  const ext = (filename || "").toLowerCase().split(".").pop() || "";
  if (FORMAT_EXTENSIONS[ext]) return FORMAT_EXTENSIONS[ext];

  const head = text.slice(0, 4096);
  if (/^\uFEFF?WEBVTT/.test(head)) return "vtt";
  if (/\[Script Info\]/i.test(head) || /^Dialogue:/im.test(head)) return "ass";
  if (/^\{\d+\}\{\d+\}/m.test(head)) return "sub";
  if (/-->/.test(head)) return "srt";
  return "srt";
}

export function parseTimeToken(token: string): number {
  const clean = token.trim().replace(",", ".");
  const parts = clean.split(":");
  let hours = 0;
  let minutes = 0;
  let seconds = 0;
  if (parts.length === 3) {
    hours = Number(parts[0]) || 0;
    minutes = Number(parts[1]) || 0;
    seconds = Number(parts[2]) || 0;
  } else if (parts.length === 2) {
    minutes = Number(parts[0]) || 0;
    seconds = Number(parts[1]) || 0;
  } else {
    seconds = Number(parts[0]) || 0;
  }
  return Math.max(0, Math.round((hours * 3600 + minutes * 60 + seconds) * 1000));
}

export function formatTime(ms: number, format: SubtitleFormat): string {
  const safe = Math.max(0, ms);
  const totalSeconds = safe / 1000;
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = Math.floor(totalSeconds % 60);
  const millis = Math.round(safe % 1000);
  if (format === "ass" || format === "ssa") {
    const centis = Math.floor(millis / 10);
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(centis).padStart(2, "0")}`;
  }
  if (format === "vtt") {
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(millis).padStart(3, "0")}`;
  }
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")},${String(millis).padStart(3, "0")}`;
}

export function stripMarkup(text: string): string {
  return text
    .replace(/\{[^}]*\}/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\\N/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/\\h/g, " ")
    .replace(/\r/g, "")
    .trim();
}

function parseSrtOrVtt(text: string, isVtt: boolean): SubtitleCue[] {
  const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = normalized.split("\n");
  const cues: SubtitleCue[] = [];
  let index = 1;
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const timeMatch = line.match(
      /((?:\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{1,3})\s*-->\s*((?:\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{1,3})/
    );
    if (!timeMatch) {
      i++;
      continue;
    }
    const start = parseTimeToken(timeMatch[1]);
    const end = parseTimeToken(timeMatch[2]);
    const textLines: string[] = [];
    i++;
    while (i < lines.length) {
      const next = lines[i];
      if (!next.trim()) break;
      if (/^\d+$/.test(next.trim()) && i + 1 < lines.length && lines[i + 1].includes("-->")) break;
      if (next.includes("-->")) break;
      textLines.push(next);
      i++;
    }
    const cueText = stripMarkup(textLines.join("\n"));
    if (cueText) {
      cues.push({ index: index++, start, end, text: cueText });
    }
    if (isVtt && i < lines.length && lines[i].includes("-->")) {
      continue;
    }
    i++;
  }
  return cues;
}

function parseAss(text: string): SubtitleCue[] {
  const lines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  let inEvents = false;
  let fields: string[] = [];
  const cues: SubtitleCue[] = [];
  let index = 1;
  for (const line of lines) {
    const trimmed = line.trim();
    if (/^\[Events\]/i.test(trimmed)) {
      inEvents = true;
      continue;
    }
    if (/^\[/.test(trimmed)) {
      inEvents = false;
      continue;
    }
    if (!inEvents) continue;
    if (/^Format\s*:/i.test(trimmed)) {
      fields = trimmed
        .replace(/^Format\s*:/i, "")
        .split(",")
        .map((field) => field.trim().toLowerCase());
      continue;
    }
    if (!/^Dialogue\s*:/i.test(trimmed)) continue;
    const payload = trimmed.replace(/^Dialogue\s*:/i, "");
    const parts = payload.split(",");
    if (parts.length < 10) continue;
    const get = (name: string): string => {
      const idx = fields.indexOf(name);
      if (idx >= 0 && idx < parts.length) return parts[idx];
      if (name === "start") return parts[1];
      if (name === "end") return parts[2];
      if (name === "text") return parts.slice(9).join(",");
      return "";
    };
    const start = parseTimeToken(get("start"));
    const end = parseTimeToken(get("end"));
    const cueText = stripMarkup(get("text"));
    if (cueText) cues.push({ index: index++, start, end, text: cueText });
  }
  return cues;
}

function parseMicroDvd(text: string, fps = 23.976): SubtitleCue[] {
  const cues: SubtitleCue[] = [];
  let index = 1;
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\{(\d+)\}\{(\d+)\}(.*)$/);
    if (!match) continue;
    const start = Math.round((Number(match[1]) / fps) * 1000);
    const end = Math.round((Number(match[2]) / fps) * 1000);
    const cueText = stripMarkup(match[3].replace(/\|/g, "\n"));
    if (cueText) cues.push({ index: index++, start, end, text: cueText });
  }
  return cues;
}

export function parseSubtitle(text: string, format: SubtitleFormat): SubtitleCue[] {
  switch (format) {
    case "vtt":
      return parseSrtOrVtt(text, true);
    case "ass":
    case "ssa":
      return parseAss(text);
    case "sub":
      return parseMicroDvd(text);
    case "srt":
    default:
      return parseSrtOrVtt(text, false);
  }
}

function serializeSrt(cues: SubtitleCue[]): string {
  return cues
    .map(
      (cue, index) =>
        `${index + 1}\n${formatTime(cue.start, "srt")} --> ${formatTime(cue.end, "srt")}\n${cue.text}\n`
    )
    .join("\n");
}

function serializeVtt(cues: SubtitleCue[]): string {
  const body = cues
    .map(
      (cue, index) =>
        `${index + 1}\n${formatTime(cue.start, "vtt")} --> ${formatTime(cue.end, "vtt")}\n${cue.text}\n`
    )
    .join("\n");
  return `WEBVTT\n\n${body}`;
}

function serializeAss(cues: SubtitleCue[]): string {
  const header = `[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
ScaledBorderAndShadow: yes
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,54,&H00FFFFFF,&H000000FF,&H00000000,&H64000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,30,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;
  const body = cues
    .map((cue) => {
      const text = cue.text.replace(/\r?\n/g, "\\N").replace(/[{}]/g, "");
      return `Dialogue: 0,${formatTime(cue.start, "ass")},${formatTime(cue.end, "ass")},Default,,0,0,0,,${text}`;
    })
    .join("\n");
  return `${header}${body}\n`;
}

function serializeMicroDvd(cues: SubtitleCue[], fps = 23.976): string {
  return cues
    .map((cue) => {
      const start = Math.round((cue.start / 1000) * fps);
      const end = Math.round((cue.end / 1000) * fps);
      return `{${start}}{${end}}${cue.text.replace(/\r?\n/g, "|")}`;
    })
    .join("\n");
}

export function serializeSubtitle(cues: SubtitleCue[], format: SubtitleFormat): string {
  switch (format) {
    case "vtt":
      return serializeVtt(cues);
    case "ass":
    case "ssa":
      return serializeAss(cues);
    case "sub":
      return serializeMicroDvd(cues);
    case "srt":
    default:
      return serializeSrt(cues);
  }
}

export function replaceExtension(filename: string, format: SubtitleFormat): string {
  const base = filename.replace(/\.[^.]+$/, "");
  const ext = format === "ssa" ? "ass" : format;
  return `${base}.${ext}`;
}

export function convertSubtitle(
  buffer: Buffer,
  filename: string,
  targetFormat: SubtitleFormat
): { buffer: Buffer; filename: string; format: SubtitleFormat; encoding: string; sourceFormat: SubtitleFormat } {
  const decoded = decodeSubtitle(buffer);
  const sourceFormat = detectSubtitleFormat(decoded.text, filename);
  if (targetFormat === sourceFormat && targetFormat !== "unknown") {
    return {
      buffer,
      filename,
      format: sourceFormat,
      encoding: decoded.encoding,
      sourceFormat,
    };
  }
  const cues = parseSubtitle(decoded.text, sourceFormat);
  if (!cues.length) {
    return {
      buffer,
      filename,
      format: sourceFormat,
      encoding: decoded.encoding,
      sourceFormat,
    };
  }
  const output = serializeSubtitle(cues, targetFormat);
  return {
    buffer: Buffer.from(output, "utf8"),
    filename: replaceExtension(filename, targetFormat),
    format: targetFormat,
    encoding: "utf-8",
    sourceFormat,
  };
}

export function previewSubtitle(buffer: Buffer, filename: string, maxCues = 8): PreviewResult {
  const decoded = decodeSubtitle(buffer);
  const format = detectSubtitleFormat(decoded.text, filename);
  const cues = parseSubtitle(decoded.text, format);
  return {
    format,
    encoding: decoded.encoding,
    totalCues: cues.length,
    cues: cues.slice(0, maxCues).map((cue) => ({
      index: cue.index,
      start: cue.start,
      end: cue.end,
      startText: formatTime(cue.start, format),
      endText: formatTime(cue.end, format),
      text: cue.text,
    })),
  };
}
