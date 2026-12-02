import { NextResponse } from "next/server";
import fs from "fs";
import os from "os";
import path from "path";
import { requireAdmin } from "@/lib/admin-guard";
import { getDb, logAudit } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const tmp = path.join(os.tmpdir(), `zimu-hub-backup-${Date.now()}.db`);
  try {
    const db = getDb();
    await db.backup(tmp);
    const buffer = fs.readFileSync(tmp);
    const stamp = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 16);
    logAudit("backup.download", { bytes: buffer.length });
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.sqlite3",
        "Content-Disposition": `attachment; filename="zimu-hub-backup-${stamp}.db"`,
        "Content-Length": String(buffer.length),
        "Cache-Control": "private, no-store",
      },
    });
  } finally {
    try {
      fs.unlinkSync(tmp);
    } catch {
      // ignore
    }
  }
}
