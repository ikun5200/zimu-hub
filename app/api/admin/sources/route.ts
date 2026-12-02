import { NextRequest, NextResponse } from "next/server";
import { assertSameOrigin, requireAdmin } from "@/lib/admin-guard";
import { maskSecret } from "@/lib/crypto";
import {
  clearSearchCache,
  getSourceConfigs,
  getSourceHealth,
  getSourceRows,
  getTodayUsage,
  logAudit,
  updateSourceConfig,
} from "@/lib/db";
import { PROVIDERS, isProviderConfigured } from "@/lib/providers";
import { SOURCE_MAP } from "@/lib/source-definitions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const configs = new Map(getSourceConfigs().map((config) => [config.id, config]));
  const health = getSourceHealth();
  const usage = getTodayUsage();

  const sources = getSourceRows()
    .map((row) => {
      const definition = SOURCE_MAP[row.id];
      const provider = PROVIDERS[row.id];
      if (!definition || !provider) return null;
      const config = configs.get(row.id);
      return {
        id: row.id,
        name: definition.name,
        description: definition.description,
        category: definition.category,
        requiresKey: definition.requiresKey,
        enabled: Boolean(config?.enabled),
        configured: isProviderConfigured(provider, config),
        hasApiKey: Boolean(config?.apiKey),
        apiKeyMasked: maskSecret(config?.apiKey),
        hasUsername: Boolean(config?.username),
        usernameMasked: maskSecret(config?.username),
        hasPassword: Boolean(config?.password),
        passwordMasked: maskSecret(config?.password),
        freeQuota: definition.freeQuota,
        docsUrl: definition.docsUrl,
        keyUrl: definition.keyUrl,
        homepage: definition.homepage,
        supports: definition.supports,
        priority: row.priority,
        health: health[row.id] || null,
        usage: usage[row.id] || { requests: 0, downloads: 0, errors: 0 },
      };
    })
    .filter(Boolean);

  return NextResponse.json({ sources });
}

export async function PUT(request: NextRequest) {
  const originError = assertSameOrigin(request);
  if (originError) return originError;
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  let body: {
    id?: unknown;
    enabled?: unknown;
    apiKey?: unknown;
    username?: unknown;
    password?: unknown;
    config?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "请求格式错误" }, { status: 400 });
  }

  const id = typeof body.id === "string" ? body.id : "";
  const definition = SOURCE_MAP[id];
  const provider = PROVIDERS[id];
  if (!definition || !provider) {
    return NextResponse.json({ error: "未知的字幕源" }, { status: 400 });
  }

  const cleanSecret = (value: unknown): string | undefined => {
    if (typeof value !== "string") return undefined;
    if (value.startsWith("••••")) return undefined;
    if (value === "__CLEAR__") return "";
    return value.trim();
  };

  const config =
    body.config && typeof body.config === "object" && !Array.isArray(body.config)
      ? Object.fromEntries(
          Object.entries(body.config as Record<string, unknown>)
            .filter(([, value]) => typeof value === "string")
            .map(([key, value]) => [key, value as string])
        )
      : undefined;

  updateSourceConfig(id, {
    enabled: typeof body.enabled === "boolean" ? body.enabled : undefined,
    apiKey: cleanSecret(body.apiKey),
    username: cleanSecret(body.username),
    password: cleanSecret(body.password),
    config,
  });
  // 源的启停或 Key 变更后，旧的搜索结果不再可靠
  clearSearchCache();

  logAudit("source.update", {
    id,
    enabled: typeof body.enabled === "boolean" ? body.enabled : undefined,
    apiKeyChanged: cleanSecret(body.apiKey) !== undefined,
  });

  return NextResponse.json({ ok: true });
}
