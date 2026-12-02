import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import { decryptSecret, encryptSecret, hashPassword, verifyPassword } from "./crypto";
import { DEFAULT_SOURCES, SOURCE_MAP } from "./source-definitions";
import type { SourceConfig } from "./types";

const globalForDb = globalThis as unknown as { __zimuDb?: Database.Database };

function dataDir(): string {
  return process.env.DATA_DIR || path.join(process.cwd(), "data");
}

function openDb(): Database.Database {
  const dir = dataDir();
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "zimu-hub.db");
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("synchronous = NORMAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  initSchema(db);
  seed(db);
  return db;
}

export function getDb(): Database.Database {
  if (!globalForDb.__zimuDb) {
    globalForDb.__zimuDb = openDb();
  }
  return globalForDb.__zimuDb;
}

function initSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sources (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      api_key TEXT,
      username TEXT,
      password TEXT,
      config TEXT,
      priority INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS search_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      query TEXT NOT NULL,
      parsed TEXT,
      result_count INTEGER NOT NULL DEFAULT 0,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      sources TEXT,
      ip_hash TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_search_logs_created ON search_logs(created_at DESC);

    CREATE TABLE IF NOT EXISTS download_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      provider TEXT NOT NULL,
      subtitle_id TEXT NOT NULL,
      title TEXT,
      language TEXT,
      format TEXT,
      bytes INTEGER,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_download_logs_created ON download_logs(created_at DESC);

    CREATE TABLE IF NOT EXISTS source_usage (
      date TEXT NOT NULL,
      provider TEXT NOT NULL,
      requests INTEGER NOT NULL DEFAULT 0,
      downloads INTEGER NOT NULL DEFAULT 0,
      errors INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (date, provider)
    );

    CREATE TABLE IF NOT EXISTS search_cache (
      key TEXT PRIMARY KEY,
      query TEXT NOT NULL,
      payload TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS subtitle_cache (
      key TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      subtitle_id TEXT NOT NULL,
      filename TEXT NOT NULL,
      format TEXT NOT NULL,
      content BLOB NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS source_health (
      provider TEXT PRIMARY KEY,
      ok INTEGER NOT NULL,
      message TEXT,
      ms INTEGER,
      checked_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      action TEXT NOT NULL,
      detail TEXT,
      created_at TEXT NOT NULL
    );
  `);
}

function seed(db: Database.Database): void {
  const now = new Date().toISOString();
  const insertSource = db.prepare(
    `INSERT OR IGNORE INTO sources (id, name, enabled, config, priority, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  const insertSetting = db.prepare(
    `INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (?, ?, ?)`
  );

  const tx = db.transaction(() => {
    for (const source of DEFAULT_SOURCES) {
      const def = SOURCE_MAP[source.id];
      insertSource.run(
        source.id,
        def?.name || source.id,
        source.enabled ? 1 : 0,
        JSON.stringify(source.config || {}),
        def?.priority || 0,
        now
      );
    }

    insertSetting.run("site_name", process.env.SITE_NAME || "字幕汇聚", now);
    insertSetting.run("default_languages", "zh-cn,zh-tw,zh-en,en", now);
    insertSetting.run("search_cache_ttl", process.env.SEARCH_CACHE_TTL_SECONDS || "600", now);
    insertSetting.run("subtitle_cache_ttl", process.env.SUBTITLE_CACHE_TTL_SECONDS || "86400", now);
    insertSetting.run("search_rate_limit", process.env.SEARCH_RATE_LIMIT_PER_MINUTE || "30", now);
    insertSetting.run("download_rate_limit", process.env.DOWNLOAD_RATE_LIMIT_PER_MINUTE || "20", now);
    insertSetting.run("admin_username", process.env.ADMIN_USERNAME || "admin", now);

    const passwordRow = db
      .prepare(`SELECT value FROM settings WHERE key = 'admin_password_hash'`)
      .get() as { value: string } | undefined;
    if (!passwordRow) {
      const password = process.env.ADMIN_PASSWORD || "admin";
      insertSetting.run("admin_password_hash", hashPassword(password), now);
    }

    if (process.env.TMDB_API_KEY) {
      const tmdbRow = db
        .prepare(`SELECT value FROM settings WHERE key = 'tmdb_api_key'`)
        .get() as { value: string } | undefined;
      if (!tmdbRow) {
        insertSetting.run("tmdb_api_key", encryptSecret(process.env.TMDB_API_KEY), now);
      }
    }

    if (process.env.OPENSUBTITLES_USERNAME && process.env.OPENSUBTITLES_PASSWORD) {
      const osRow = db
        .prepare(`SELECT username FROM sources WHERE id = 'opensubtitles'`)
        .get() as { username: string | null } | undefined;
      if (!osRow?.username) {
        db.prepare(`UPDATE sources SET username = ?, password = ? WHERE id = 'opensubtitles'`).run(
          encryptSecret(process.env.OPENSUBTITLES_USERNAME),
          encryptSecret(process.env.OPENSUBTITLES_PASSWORD)
        );
      }
    }
  });

  tx();
}

export function getSetting(key: string, fallback = ""): string {
  const row = getDb().prepare(`SELECT value FROM settings WHERE key = ?`).get(key) as
    | { value: string }
    | undefined;
  return row?.value ?? fallback;
}

export function setSetting(key: string, value: string): void {
  getDb()
    .prepare(
      `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    )
    .run(key, value, new Date().toISOString());
}

export function getEncryptedSetting(key: string, fallback = ""): string {
  return decryptSecret(getSetting(key, fallback));
}

export function setEncryptedSetting(key: string, value: string): void {
  setSetting(key, value ? encryptSecret(value) : "");
}

export function getAllSettings(): Record<string, string> {
  const rows = getDb().prepare(`SELECT key, value FROM settings`).all() as { key: string; value: string }[];
  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
}

interface SourceRow {
  id: string;
  name: string;
  enabled: number;
  api_key: string | null;
  username: string | null;
  password: string | null;
  config: string | null;
  priority: number;
  updated_at: string;
}

export function getSourceRows(): SourceRow[] {
  return getDb().prepare(`SELECT * FROM sources ORDER BY priority DESC, name ASC`).all() as SourceRow[];
}

export function getSourceConfigs(): SourceConfig[] {
  return getSourceRows().map((row) => ({
    id: row.id,
    enabled: Boolean(row.enabled),
    apiKey: decryptSecret(row.api_key),
    username: decryptSecret(row.username),
    password: decryptSecret(row.password),
    config: row.config ? safeJson(row.config, {}) : {},
  }));
}

export function getSourceConfig(id: string): SourceConfig | null {
  const row = getDb().prepare(`SELECT * FROM sources WHERE id = ?`).get(id) as SourceRow | undefined;
  if (!row) return null;
  return {
    id: row.id,
    enabled: Boolean(row.enabled),
    apiKey: decryptSecret(row.api_key),
    username: decryptSecret(row.username),
    password: decryptSecret(row.password),
    config: row.config ? safeJson(row.config, {}) : {},
  };
}

export function updateSourceConfig(
  id: string,
  patch: {
    enabled?: boolean;
    apiKey?: string;
    username?: string;
    password?: string;
    config?: Record<string, string>;
  }
): void {
  const current = getSourceConfig(id);
  if (!current) return;
  const nextApiKey = patch.apiKey === undefined ? current.apiKey : patch.apiKey;
  const nextUsername = patch.username === undefined ? current.username : patch.username;
  const nextPassword = patch.password === undefined ? current.password : patch.password;
  const nextConfig = patch.config === undefined ? current.config : patch.config;
  getDb()
    .prepare(
      `UPDATE sources SET enabled = ?, api_key = ?, username = ?, password = ?, config = ?, updated_at = ? WHERE id = ?`
    )
    .run(
      (patch.enabled === undefined ? current.enabled : patch.enabled) ? 1 : 0,
      nextApiKey ? encryptSecret(nextApiKey) : "",
      nextUsername ? encryptSecret(nextUsername) : "",
      nextPassword ? encryptSecret(nextPassword) : "",
      JSON.stringify(nextConfig || {}),
      new Date().toISOString(),
      id
    );
}

export function setSourceEnabled(id: string, enabled: boolean): void {
  getDb()
    .prepare(`UPDATE sources SET enabled = ?, updated_at = ? WHERE id = ?`)
    .run(enabled ? 1 : 0, new Date().toISOString(), id);
}

export function logSearch(input: {
  query: string;
  parsed?: unknown;
  resultCount: number;
  durationMs: number;
  sources?: unknown;
  ipHash?: string;
}): void {
  getDb()
    .prepare(
      `INSERT INTO search_logs (query, parsed, result_count, duration_ms, sources, ip_hash, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.query,
      input.parsed ? JSON.stringify(input.parsed) : null,
      input.resultCount,
      input.durationMs,
      input.sources ? JSON.stringify(input.sources) : null,
      input.ipHash || null,
      new Date().toISOString()
    );
}

export function logDownload(input: {
  provider: string;
  subtitleId: string;
  title?: string;
  language?: string;
  format?: string;
  bytes?: number;
}): void {
  getDb()
    .prepare(
      `INSERT INTO download_logs (provider, subtitle_id, title, language, format, bytes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.provider,
      input.subtitleId,
      input.title || null,
      input.language || null,
      input.format || null,
      input.bytes || null,
      new Date().toISOString()
    );
}

export function incrementSourceUsage(
  provider: string,
  field: "requests" | "downloads" | "errors"
): void {
  const date = new Date().toISOString().slice(0, 10);
  const column = field === "requests" ? "requests" : field === "downloads" ? "downloads" : "errors";
  getDb()
    .prepare(
      `INSERT INTO source_usage (date, provider, ${column}) VALUES (?, ?, 1)
       ON CONFLICT(date, provider) DO UPDATE SET ${column} = ${column} + 1`
    )
    .run(date, provider);
}

export function getSourceUsage(provider: string, days = 7): { date: string; requests: number; downloads: number; errors: number }[] {
  const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  return getDb()
    .prepare(
      `SELECT date, requests, downloads, errors FROM source_usage
       WHERE provider = ? AND date >= ? ORDER BY date ASC`
    )
    .all(provider, since) as { date: string; requests: number; downloads: number; errors: number }[];
}

export function getTodayUsage(): Record<string, { requests: number; downloads: number; errors: number }> {
  const date = new Date().toISOString().slice(0, 10);
  const rows = getDb()
    .prepare(`SELECT provider, requests, downloads, errors FROM source_usage WHERE date = ?`)
    .all(date) as { provider: string; requests: number; downloads: number; errors: number }[];
  return Object.fromEntries(rows.map((row) => [row.provider, row]));
}

export function getRecentSearches(limit = 30): { id: number; query: string; result_count: number; duration_ms: number; created_at: string }[] {
  return getDb()
    .prepare(
      `SELECT id, query, result_count, duration_ms, created_at FROM search_logs
       ORDER BY id DESC LIMIT ?`
    )
    .all(limit) as { id: number; query: string; result_count: number; duration_ms: number; created_at: string }[];
}

export function getPopularSearches(limit = 10): { query: string; count: number }[] {
  return getDb()
    .prepare(
      `SELECT query, COUNT(*) as count FROM search_logs
       WHERE created_at >= ? GROUP BY query ORDER BY count DESC LIMIT ?`
    )
    .all(new Date(Date.now() - 30 * 86400000).toISOString(), limit) as { query: string; count: number }[];
}

export function getRecentDownloads(limit = 20): { id: number; provider: string; title: string; language: string; format: string; bytes: number; created_at: string }[] {
  return getDb()
    .prepare(
      `SELECT id, provider, title, language, format, bytes, created_at FROM download_logs
       ORDER BY id DESC LIMIT ?`
    )
    .all(limit) as { id: number; provider: string; title: string; language: string; format: string; bytes: number; created_at: string }[];
}

export function getSearchCache(key: string): string | null {
  const row = getDb()
    .prepare(`SELECT payload, created_at FROM search_cache WHERE key = ?`)
    .get(key) as { payload: string; created_at: number } | undefined;
  if (!row) return null;
  const ttl = Number(getSetting("search_cache_ttl", "600")) * 1000;
  if (Date.now() - row.created_at > ttl) {
    getDb().prepare(`DELETE FROM search_cache WHERE key = ?`).run(key);
    return null;
  }
  return row.payload;
}

export function setSearchCache(key: string, query: string, payload: string): void {
  getDb()
    .prepare(
      `INSERT INTO search_cache (key, query, payload, created_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET payload = excluded.payload, created_at = excluded.created_at`
    )
    .run(key, query, payload, Date.now());
}

export function clearSearchCache(): number {
  return getDb().prepare(`DELETE FROM search_cache`).run().changes;
}

export function getSubtitleCache(
  key: string
): { filename: string; format: string; content: Buffer } | null {
  const row = getDb()
    .prepare(`SELECT filename, format, content, created_at FROM subtitle_cache WHERE key = ?`)
    .get(key) as { filename: string; format: string; content: Buffer; created_at: number } | undefined;
  if (!row) return null;
  const ttl = Number(getSetting("subtitle_cache_ttl", "86400")) * 1000;
  if (Date.now() - row.created_at > ttl) {
    getDb().prepare(`DELETE FROM subtitle_cache WHERE key = ?`).run(key);
    return null;
  }
  return { filename: row.filename, format: row.format, content: row.content };
}

export function setSubtitleCache(
  key: string,
  provider: string,
  subtitleId: string,
  filename: string,
  format: string,
  content: Buffer
): void {
  getDb()
    .prepare(
      `INSERT INTO subtitle_cache (key, provider, subtitle_id, filename, format, content, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET content = excluded.content, created_at = excluded.created_at`
    )
    .run(key, provider, subtitleId, filename, format, content, Date.now());
}

export function clearSubtitleCache(): number {
  return getDb().prepare(`DELETE FROM subtitle_cache`).run().changes;
}

export function getCacheStats(): { searchEntries: number; subtitleEntries: number; subtitleBytes: number } {
  const search = getDb().prepare(`SELECT COUNT(*) as c FROM search_cache`).get() as { c: number };
  const subs = getDb()
    .prepare(`SELECT COUNT(*) as c, COALESCE(SUM(LENGTH(content)), 0) as bytes FROM subtitle_cache`)
    .get() as { c: number; bytes: number };
  return { searchEntries: search.c, subtitleEntries: subs.c, subtitleBytes: subs.bytes };
}

export function setSourceHealth(provider: string, ok: boolean, message: string, ms: number): void {
  getDb()
    .prepare(
      `INSERT INTO source_health (provider, ok, message, ms, checked_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(provider) DO UPDATE SET ok = excluded.ok, message = excluded.message, ms = excluded.ms, checked_at = excluded.checked_at`
    )
    .run(provider, ok ? 1 : 0, message, ms, new Date().toISOString());
}

export function getSourceHealth(): Record<string, { ok: boolean; message: string; ms: number; checkedAt: string }> {
  const rows = getDb().prepare(`SELECT * FROM source_health`).all() as {
    provider: string;
    ok: number;
    message: string;
    ms: number;
    checked_at: string;
  }[];
  return Object.fromEntries(
    rows.map((row) => [
      row.provider,
      { ok: Boolean(row.ok), message: row.message, ms: row.ms, checkedAt: row.checked_at },
    ])
  );
}

export function logAudit(action: string, detail?: unknown): void {
  getDb()
    .prepare(`INSERT INTO audit_logs (action, detail, created_at) VALUES (?, ?, ?)`)
    .run(action, detail ? JSON.stringify(detail) : null, new Date().toISOString());
}

export function getAuditLogs(limit = 50): { id: number; action: string; detail: string; created_at: string }[] {
  return getDb()
    .prepare(`SELECT id, action, detail, created_at FROM audit_logs ORDER BY id DESC LIMIT ?`)
    .all(limit) as { id: number; action: string; detail: string; created_at: string }[];
}

export function verifyAdminCredentials(username: string, password: string): boolean {
  const adminUsername = getSetting("admin_username", "admin");
  if (username !== adminUsername) return false;
  const stored = getSetting("admin_password_hash", "");
  if (!stored) return false;
  return verifyPassword(password, stored);
}

export function changeAdminPassword(password: string): void {
  setSetting("admin_password_hash", hashPassword(password));
}

export function getStats(): {
  totalSearches: number;
  todaySearches: number;
  totalDownloads: number;
  todayDownloads: number;
  enabledSources: number;
  totalSources: number;
} {
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);
  const totalSearches = (db.prepare(`SELECT COUNT(*) as c FROM search_logs`).get() as { c: number }).c;
  const todaySearches = (
    db.prepare(`SELECT COUNT(*) as c FROM search_logs WHERE created_at >= ?`).get(`${today}T00:00:00.000Z`) as {
      c: number;
    }
  ).c;
  const totalDownloads = (db.prepare(`SELECT COUNT(*) as c FROM download_logs`).get() as { c: number }).c;
  const todayDownloads = (
    db.prepare(`SELECT COUNT(*) as c FROM download_logs WHERE created_at >= ?`).get(`${today}T00:00:00.000Z`) as {
      c: number;
    }
  ).c;
  const enabledSources = (db.prepare(`SELECT COUNT(*) as c FROM sources WHERE enabled = 1`).get() as { c: number }).c;
  const totalSources = (db.prepare(`SELECT COUNT(*) as c FROM sources`).get() as { c: number }).c;
  return { totalSearches, todaySearches, totalDownloads, todayDownloads, enabledSources, totalSources };
}

export function safeJson<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}
