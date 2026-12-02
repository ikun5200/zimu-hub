import type { SourceConfig, SubtitleProvider } from "../types";
import { opensubtitlesProvider } from "./opensubtitles";
import { subdlProvider } from "./subdl";
import { subsourceProvider } from "./subsource";
import { wyzieProvider } from "./wyzie";
import { assrtProvider } from "./assrt";
import { jimakuProvider } from "./jimaku";
import { gestdownProvider } from "./gestdown";
import { subhdProvider } from "./subhd";
import { subtitlecatProvider } from "./subtitlecat";

export const PROVIDERS: Record<string, SubtitleProvider> = {
  opensubtitles: opensubtitlesProvider,
  subdl: subdlProvider,
  subsource: subsourceProvider,
  wyzie: wyzieProvider,
  assrt: assrtProvider,
  jimaku: jimakuProvider,
  gestdown: gestdownProvider,
  subhd: subhdProvider,
  subtitlecat: subtitlecatProvider,
};

export const PROVIDER_IDS = Object.keys(PROVIDERS);

export function getProvider(id: string): SubtitleProvider | null {
  return PROVIDERS[id] || null;
}

export function getAllProviders(): SubtitleProvider[] {
  return Object.values(PROVIDERS);
}

export function isProviderConfigured(provider: SubtitleProvider, config: SourceConfig | undefined): boolean {
  if (!config) return false;
  if (provider.requiresKey && !config.apiKey) return false;
  return true;
}

export function providerNeedsTmdb(providerId: string): boolean {
  return providerId === "wyzie";
}

export function getProviderName(id: string): string {
  return PROVIDERS[id]?.name || id;
}
