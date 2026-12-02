import { NextResponse } from "next/server";
import { getSourceConfigs, getSourceHealth, getTodayUsage } from "@/lib/db";
import { PROVIDERS, isProviderConfigured } from "@/lib/providers";
import { SOURCE_DEFINITIONS } from "@/lib/source-definitions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const configs = new Map(getSourceConfigs().map((config) => [config.id, config]));
  const health = getSourceHealth();
  const usage = getTodayUsage();

  const sources = SOURCE_DEFINITIONS.map((definition) => {
    const config = configs.get(definition.id);
    const provider = PROVIDERS[definition.id];
    const configured = provider ? isProviderConfigured(provider, config) : false;
    return {
      id: definition.id,
      name: definition.name,
      description: definition.description,
      category: definition.category,
      requiresKey: definition.requiresKey,
      enabled: Boolean(config?.enabled),
      configured,
      freeQuota: definition.freeQuota,
      docsUrl: definition.docsUrl,
      keyUrl: definition.keyUrl,
      homepage: definition.homepage,
      health: health[definition.id] || null,
      usage: usage[definition.id] || { requests: 0, downloads: 0, errors: 0 },
    };
  });

  return NextResponse.json(
    { sources },
    { headers: { "Cache-Control": "public, max-age=30" } }
  );
}
