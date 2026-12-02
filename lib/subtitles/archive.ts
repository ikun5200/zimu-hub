import JSZip from "jszip";

const SUBTITLE_EXTENSIONS = [".srt", ".ass", ".ssa", ".vtt", ".sub"];

export interface ExtractedSubtitle {
  buffer: Buffer;
  filename: string;
}

function scoreName(name: string, preferredEpisode?: number): number {
  const lower = name.toLowerCase();
  let score = 0;
  if (lower.includes("__macosx") || lower.split("/").pop()?.startsWith("._")) score -= 100;
  if (lower.endsWith(".srt")) score += 10;
  else if (lower.endsWith(".ass") || lower.endsWith(".ssa")) score += 8;
  else if (lower.endsWith(".vtt")) score += 6;
  else if (lower.endsWith(".sub")) score += 4;
  if (preferredEpisode !== undefined) {
    const patterns = [
      new RegExp(`s\\d{1,2}e${String(preferredEpisode).padStart(2, "0")}`, "i"),
      new RegExp(`e${String(preferredEpisode).padStart(2, "0")}`, "i"),
      new RegExp(`第\\s*${preferredEpisode}\\s*[集话話]`),
    ];
    if (patterns.some((pattern) => pattern.test(lower))) score += 20;
  }
  // 短路径通常更干净
  score -= name.split("/").length;
  return score;
}

export async function extractSubtitleFromArchive(
  buffer: Buffer,
  preferredEpisode?: number
): Promise<ExtractedSubtitle> {
  // 先判断是否是 zip（PK\x03\x04）
  const isZip =
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07);
  if (!isZip) {
    return { buffer, filename: "" };
  }

  const zip = await JSZip.loadAsync(buffer);
  const candidates: { name: string; file: JSZip.JSZipObject; score: number }[] = [];
  zip.forEach((relativePath, file) => {
    if (file.dir) return;
    const lower = relativePath.toLowerCase();
    if (!SUBTITLE_EXTENSIONS.some((ext) => lower.endsWith(ext))) return;
    candidates.push({
      name: relativePath,
      file,
      score: scoreName(relativePath, preferredEpisode),
    });
  });
  if (!candidates.length) {
    throw new Error("压缩包中没有找到字幕文件");
  }
  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0];
  const content = await best.file.async("nodebuffer");
  const baseName = best.name.split("/").pop() || "subtitle";
  return { buffer: Buffer.from(content), filename: baseName };
}

export function isArchive(buffer: Buffer): boolean {
  return (
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07)
  );
}
