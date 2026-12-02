import { NextRequest, NextResponse } from "next/server";
import { assertSameOrigin, requireAdmin } from "@/lib/admin-guard";
import { getSourceConfig, logAudit, setSourceHealth } from "@/lib/db";
import { getProvider } from "@/lib/providers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const originError = assertSameOrigin(request);
  if (originError) return originError;
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const provider = getProvider(id);
  const config = getSourceConfig(id);
  if (!provider || !config) {
    return NextResponse.json({ error: "未知的字幕源" }, { status: 404 });
  }
  if (provider.requiresKey && !config.apiKey) {
    return NextResponse.json({ error: "请先填写 API Key" }, { status: 400 });
  }
  if (!provider.test) {
    return NextResponse.json({ error: "该字幕源暂不支持测试" }, { status: 400 });
  }

  try {
    const result = await provider.test({ config, timeoutMs: 15_000 });
    setSourceHealth(id, result.ok, result.message, result.ms);
    logAudit("source.test", { id, ok: result.ok, message: result.message });
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "测试失败";
    setSourceHealth(id, false, message, 0);
    return NextResponse.json({ ok: false, message, ms: 0 }, { status: 500 });
  }
}
