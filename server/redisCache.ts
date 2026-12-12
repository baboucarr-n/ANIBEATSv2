import fs from 'node:fs/promises';
import path from 'node:path';
import Redis from 'ioredis';

export const REDIS_CACHE_TTL_SECONDS = 24 * 60 * 60; // 24 hours (86400)
export const REDIS_CACHE_TTL_MS = REDIS_CACHE_TTL_SECONDS * 1000;
export const TRENDING_REDIS_TTL_SECONDS = 86400; // 24h explicit TTL

interface MemoryCacheRecord {
  value: string;
  expiresAtMs: number;
}

interface DiskStorePayload {
  version: number;
  entries: Record<string, MemoryCacheRecord>;
}

const MAX_MEMORY_ENTRIES = 4000;
const REDIS_CONNECT_TIMEOUT_MS = 1800;
const REDIS_READY_WAIT_MS = 1500;
const REDIS_OP_TIMEOUT_MS = 1200;
const REDIS_FAILURE_COOLDOWN_MS = 30 * 1000;

const memoryStore = new Map<string, MemoryCacheRecord>();
const inFlightLocks = new Map<string, Promise<unknown>>();
let diskLoaded = false;
let diskLoadPromise: Promise<void> | null = null;
let diskWriteQueue: Promise<void> = Promise.resolve();
let diskWriteTimer: NodeJS.Timeout | null = null;

let redisClient: Redis | null = null;
let redisReady = false;
let redisInitAttempted = false;
let redisConnectPromise: Promise<Redis | null> | null = null;
let redisCooldownUntilMs = 0;

interface UpstashRestConfig {
  baseUrl: string;
  token: string;
  protocol: string;
  detectedFormat: string;
}

interface ParsedRedisConnection {
  redisTcpUrl: string | null;
  upstashRest: UpstashRestConfig | null;
  protocol: string | null;
  isUpstashHost: boolean;
  detectedFormat: string;
}

function parseRedisCredentialsInput(): ParsedRedisConnection {
  const rawInput = process.env.REDIS_URL?.trim() || '';
  const explicitRestUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const explicitRestToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (explicitRestUrl && explicitRestToken) {
    try {
      const u = new URL(explicitRestUrl);
      if (u.protocol === 'https:') {
        return {
          redisTcpUrl: null,
          upstashRest: {
            baseUrl: `${u.protocol}//${u.host}`,
            token: explicitRestToken,
            protocol: u.protocol,
            detectedFormat: 'explicit-upstash-env',
          },
          protocol: u.protocol,
          isUpstashHost: u.hostname.toLowerCase().endsWith('.upstash.io'),
          detectedFormat: 'explicit-upstash-env',
        };
      }
    } catch {
      // fall through
    }
  }

  if (!rawInput) {
    return {
      redisTcpUrl: null,
      upstashRest: null,
      protocol: null,
      isUpstashHost: false,
      detectedFormat: 'empty',
    };
  }

  let detectedFormat = 'direct';
  let candidate = rawInput;

  // Strip surrounding quotes / backticks
  if (
    (candidate.startsWith('"') && candidate.endsWith('"')) ||
    (candidate.startsWith("'") && candidate.endsWith("'")) ||
    (candidate.startsWith('`') && candidate.endsWith('`'))
  ) {
    candidate = candidate.slice(1, -1).trim();
    detectedFormat = 'quotes-wrapped';
  }

  // Strip leading REDIS_URL= if pasted as .env line
  if (/^REDIS_URL\s*=/i.test(candidate)) {
    candidate = candidate.replace(/^REDIS_URL\s*=/i, '').trim().replace(/^["'`]|["'`]$/g, '');
    detectedFormat = 'env-line';
  }

  // Extract redis:// or rediss:// URI from snippets like `redis-cli --tls -u redis://default:...@host:6379`
  const redisUriMatch = candidate.match(/\b(rediss?:\/\/[^\s"'`]+)/i);
  if (redisUriMatch) {
    const extracted = redisUriMatch[1];
    if (candidate.toLowerCase().includes('redis-cli')) {
      detectedFormat = 'redis-cli';
    }
    try {
      const parsed = new URL(extracted);
      const token =
        decodeURIComponent(parsed.password || '') ||
        explicitRestToken ||
        parsed.searchParams.get('token')?.trim() ||
        '';
      const isUpstashHost = parsed.hostname.toLowerCase().endsWith('.upstash.io');
      // If pasted via `redis-cli --tls -u redis://...`, upgrade scheme to rediss:// for TLS TCP
      const effectiveTcpUrl =
        candidate.includes('--tls') && parsed.protocol === 'redis:'
          ? extracted.replace(/^redis:\/\//i, 'rediss://')
          : extracted;

      return {
        redisTcpUrl: effectiveTcpUrl,
        upstashRest:
          isUpstashHost && token
            ? {
                baseUrl: `https://${parsed.hostname}`,
                token,
                protocol: parsed.protocol,
                detectedFormat,
              }
            : null,
        protocol: parsed.protocol,
        isUpstashHost,
        detectedFormat,
      };
    } catch {
      // Fallback manual parse when password contains unescaped special URL chars (e.g. +, /, =, @)
      const manual = extracted.match(/^(rediss?):\/\/(?:([^:@\s]+):(.+)@)?([^:/\s]+)(?::(\d+))?/i);
      if (manual) {
        const scheme = manual[1].toLowerCase();
        const user = manual[2] || 'default';
        const pass = manual[3] || '';
        const host = manual[4];
        const port = manual[5] || '6379';
        const isUpstashHost = host.toLowerCase().endsWith('.upstash.io');
        const safeTcpScheme = candidate.includes('--tls') ? 'rediss' : scheme;
        const encodedTcpUrl = pass
          ? `${safeTcpScheme}://${encodeURIComponent(user)}:${encodeURIComponent(pass)}@${host}:${port}`
          : `${safeTcpScheme}://${host}:${port}`;
        return {
          redisTcpUrl: encodedTcpUrl,
          upstashRest:
            isUpstashHost && pass
              ? {
                  baseUrl: `https://${host}`,
                  token: pass,
                  protocol: `${scheme}:`,
                  detectedFormat: `${detectedFormat}-manual`,
                }
              : null,
          protocol: `${scheme}:`,
          isUpstashHost,
          detectedFormat: `${detectedFormat}-manual`,
        };
      }
    }
  }

  // Extract Upstash HTTPS REST URL + Bearer/Token from curl/env snippets or direct `https://...`
  const httpsMatch = candidate.match(/(https:\/\/[^\s"'`<>]+)/i);
  if (httpsMatch) {
    try {
      const parsed = new URL(httpsMatch[1]);
      const bearerMatch = candidate.match(/Bearer\s+([^\s"'`]+)/i);
      const tokenKvMatch = candidate.match(/(?:UPSTASH_REDIS_REST_TOKEN|REST_TOKEN|TOKEN)\s*[=:]\s*["']?([^\s"'`]+)/i);
      const tailTokenMatch = candidate.replace(httpsMatch[1], '').trim().match(/^([A-Za-z0-9_=-]{16,})$/);
      const token =
        decodeURIComponent(parsed.password || '') ||
        bearerMatch?.[1] ||
        tokenKvMatch?.[1] ||
        explicitRestToken ||
        parsed.searchParams.get('token')?.trim() ||
        tailTokenMatch?.[1] ||
        '';

      const isUpstashHost = parsed.hostname.toLowerCase().endsWith('.upstash.io');
      detectedFormat = bearerMatch
        ? 'curl-rest'
        : tokenKvMatch
          ? 'upstash-env-block'
          : 'https-url';

      if (token) {
        return {
          redisTcpUrl: null,
          upstashRest: {
            baseUrl: `${parsed.protocol}//${parsed.host}`,
            token,
            protocol: parsed.protocol,
            detectedFormat,
          },
          protocol: parsed.protocol,
          isUpstashHost,
          detectedFormat,
        };
      }
      return {
        redisTcpUrl: null,
        upstashRest: null,
        protocol: parsed.protocol,
        isUpstashHost,
        detectedFormat: `${detectedFormat}-missing-token`,
      };
    } catch {
      // fall through
    }
  }

  return {
    redisTcpUrl: null,
    upstashRest: null,
    protocol: 'unrecognized-format',
    isUpstashHost: /\.upstash\.io\b/i.test(candidate),
    detectedFormat: `unrecognized(words=${candidate.split(/\s+/).length},len=${candidate.length})`,
  };
}

function getUpstashRestConfig(): UpstashRestConfig | null {
  return parseRedisCredentialsInput().upstashRest;
}

async function upstashRestCommand<T = unknown>(
  command: Array<string | number>,
  timeoutMs = REDIS_OP_TIMEOUT_MS
): Promise<{ ok: boolean; result: T | null; status?: number; error?: string }> {
  const cfg = getUpstashRestConfig();
  if (!cfg) {
    return { ok: false, result: null, error: 'upstash-rest-not-configured' };
  }

  try {
    const res = await fetch(cfg.baseUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(command),
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!res.ok) {
      return {
        ok: false,
        result: null,
        status: res.status,
        error: `http-${res.status}`,
      };
    }

    const json = (await res.json()) as { result?: T; error?: string };
    if (json.error) {
      return { ok: false, result: null, status: res.status, error: 'upstash-command-error' };
    }

    redisReady = true;
    redisCooldownUntilMs = 0;
    return { ok: true, result: (json.result ?? null) as T | null, status: res.status };
  } catch (err) {
    const name = err instanceof Error ? err.name : 'Error';
    return {
      ok: false,
      result: null,
      error: name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'network-error',
    };
  }
}

function getFallbackCacheFilePath(): string {
  return path.resolve(process.cwd(), 'data', 'anibeats-redis-cache.json');
}

function pruneMemoryStoreIfNeeded(): void {
  if (memoryStore.size < MAX_MEMORY_ENTRIES) return;
  const now = Date.now();
  for (const [k, rec] of memoryStore.entries()) {
    if (rec.expiresAtMs <= now) {
      memoryStore.delete(k);
    }
  }
  while (memoryStore.size >= MAX_MEMORY_ENTRIES) {
    const oldest = memoryStore.keys().next().value;
    if (!oldest) break;
    memoryStore.delete(oldest);
  }
}

function createOrGetTrendingRedisClient(): Redis | null {
  if (
    redisClient &&
    (redisClient.status === 'end' || redisClient.status === 'close') &&
    Date.now() >= redisCooldownUntilMs
  ) {
    try {
      redisClient.disconnect();
    } catch {
      // ignore disconnect error
    }
    redisClient = null;
    redisReady = false;
    redisInitAttempted = false;
  }

  if (redisInitAttempted) {
    return redisClient;
  }
  redisInitAttempted = true;

  const parsedInfo = parseRedisCredentialsInput();
  const redisUrl = parsedInfo.redisTcpUrl;
  if (!redisUrl) {
    return null;
  }

  let useTls = false;
  try {
    const parsed = new URL(redisUrl);
    if (parsed.protocol !== 'redis:' && parsed.protocol !== 'rediss:') {
      return null;
    }
    useTls = parsed.protocol === 'rediss:';
  } catch {
    return null;
  }

  try {
    const client = new Redis(redisUrl, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      connectTimeout: REDIS_CONNECT_TIMEOUT_MS,
      ...(useTls ? { tls: {} } : {}),
      retryStrategy(times) {
        if (times > 3) return null;
        return Math.min(times * 400, 1200);
      },
    });

    client.on('ready', () => {
      redisReady = true;
      redisCooldownUntilMs = 0;
    });

    client.on('error', () => {
      redisReady = false;
      redisCooldownUntilMs = Date.now() + REDIS_FAILURE_COOLDOWN_MS;
    });

    client.on('end', () => {
      redisReady = false;
    });

    redisClient = client;
    return client;
  } catch {
    redisReady = false;
    redisCooldownUntilMs = Date.now() + REDIS_FAILURE_COOLDOWN_MS;
    return null;
  }
}

async function ensureTrendingRedisReady(): Promise<Redis | null> {
  if (Date.now() < redisCooldownUntilMs) {
    return null;
  }

  const client = createOrGetTrendingRedisClient();
  if (!client) return null;
  if (redisReady && client.status === 'ready') {
    return client;
  }
  if (client.status === 'end' || client.status === 'close') {
    return null;
  }

  if (!redisConnectPromise) {
    redisConnectPromise = new Promise<Redis | null>((resolve) => {
      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        client.off('ready', onReady);
        client.off('error', onErr);
        client.off('end', onErr);
        redisConnectPromise = null;
        if (!ok) {
          redisCooldownUntilMs = Date.now() + REDIS_FAILURE_COOLDOWN_MS;
        }
        resolve(ok ? client : null);
      };
      const onReady = () => {
        redisReady = true;
        redisCooldownUntilMs = 0;
        done(true);
      };
      const onErr = () => {
        redisReady = false;
        done(false);
      };
      const timer = setTimeout(() => done(redisReady && client.status === 'ready'), REDIS_READY_WAIT_MS);

      if (client.status === 'ready') {
        onReady();
        return;
      }
      client.once('ready', onReady);
      client.once('error', onErr);
      client.once('end', onErr);
    });
  }

  return redisConnectPromise;
}

async function withTimeoutOrNull<T>(promise: Promise<T>, timeoutMs: number): Promise<T | null> {
  let timer: NodeJS.Timeout | null = null;
  try {
    return await Promise.race<T | null>([
      promise.catch(() => null),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Trending-ONLY Redis reader. Never caches audio URLs, search, VIBE LAB, downloads, or user data.
 * Uses Upstash REST API over HTTPS (port 443) when REDIS_URL points to Upstash, else ioredis TCP.
 * Fails open cleanly (returns null) if REDIS_URL is unset, slow, or unreachable.
 */
export async function trendingRedisGet<T>(key: string): Promise<T | null> {
  try {
    if (Date.now() < redisCooldownUntilMs) return null;

    if (getUpstashRestConfig()) {
      const rest = await upstashRestCommand<string>(['GET', key], REDIS_OP_TIMEOUT_MS);
      if (rest.ok) {
        if (!rest.result) return null;
        return JSON.parse(rest.result) as T;
      }
      if (rest.error === 'timeout' || rest.error === 'network-error') {
        redisCooldownUntilMs = Date.now() + REDIS_FAILURE_COOLDOWN_MS;
      }
    }

    const client = await ensureTrendingRedisReady();
    if (!client || !redisReady) return null;
    const raw = await withTimeoutOrNull(client.get(key), REDIS_OP_TIMEOUT_MS);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/**
 * Trending-ONLY Redis writer with explicit 24h expiry (TTL 86400).
 * Uses Upstash REST API over HTTPS when REDIS_URL points to Upstash, else ioredis TCP.
 * Fails silently if Redis is unreachable or times out so Trending never breaks.
 */
export async function trendingRedisSet<T>(
  key: string,
  value: T,
  ttlSeconds: number = TRENDING_REDIS_TTL_SECONDS
): Promise<void> {
  try {
    if (Date.now() < redisCooldownUntilMs) return;
    const safeTtl = Math.max(60, Math.floor(ttlSeconds));
    const serialized = JSON.stringify(value);

    if (getUpstashRestConfig()) {
      const rest = await upstashRestCommand<string>(
        ['SET', key, serialized, 'EX', safeTtl],
        REDIS_OP_TIMEOUT_MS
      );
      if (rest.ok) return;
      if (rest.error === 'timeout' || rest.error === 'network-error') {
        redisCooldownUntilMs = Date.now() + REDIS_FAILURE_COOLDOWN_MS;
      }
    }

    const client = await ensureTrendingRedisReady();
    if (!client || !redisReady) return;
    await withTimeoutOrNull(client.set(key, serialized, 'EX', safeTtl), REDIS_OP_TIMEOUT_MS);
  } catch {
    // ignore Redis failure/timeout cleanly
  }
}

/**
 * Performs a real server-side REST test write (SET trending:test "hello" EX 60) using process.env.REDIS_URL.
 * Never returns or logs secret values, passwords, tokens, or hostnames.
 */
export async function testTrendingRedisWrite(): Promise<{
  envKeysPresent: string[];
  hasRedisUrl: boolean;
  redisUrlProtocol: string | null;
  isUpstashHost: boolean;
  detectedFormat: string;
  upstashRestConfigured: boolean;
  writeOk: boolean;
  readBackValue: string | null;
  error: string | null;
}> {
  const envKeysPresent = Object.keys(process.env).filter((k) => /redis|upstash/i.test(k));
  const raw = process.env.REDIS_URL?.trim() || '';
  const parsedInfo = parseRedisCredentialsInput();
  const restCfg = parsedInfo.upstashRest;

  if (!restCfg) {
    return {
      envKeysPresent,
      hasRedisUrl: Boolean(raw),
      redisUrlProtocol: parsedInfo.protocol,
      isUpstashHost: parsedInfo.isUpstashHost,
      detectedFormat: parsedInfo.detectedFormat,
      upstashRestConfigured: false,
      writeOk: false,
      readBackValue: null,
      error: raw
        ? `REDIS_URL is present (${parsedInfo.detectedFormat}) but cannot derive an Upstash REST URL/token.`
        : 'REDIS_URL is not present in server process.env in this runtime.',
    };
  }

  const writeRes = await upstashRestCommand<string>(['SET', 'trending:test', 'hello', 'EX', 60], 3500);
  if (!writeRes.ok) {
    return {
      envKeysPresent,
      hasRedisUrl: Boolean(raw),
      redisUrlProtocol: parsedInfo.protocol,
      isUpstashHost: parsedInfo.isUpstashHost,
      detectedFormat: parsedInfo.detectedFormat,
      upstashRestConfigured: true,
      writeOk: false,
      readBackValue: null,
      error: `Upstash REST write failed (${writeRes.error ?? 'unknown'})`,
    };
  }

  const readRes = await upstashRestCommand<string>(['GET', 'trending:test'], 3500);
  return {
    envKeysPresent,
    hasRedisUrl: Boolean(raw),
    redisUrlProtocol: parsedInfo.protocol,
    isUpstashHost: parsedInfo.isUpstashHost,
    detectedFormat: parsedInfo.detectedFormat,
    upstashRestConfigured: true,
    writeOk: writeRes.result === 'OK',
    readBackValue: readRes.ok ? readRes.result : null,
    error: null,
  };
}

async function ensureDiskLoaded(): Promise<void> {
  if (diskLoaded) return;
  if (!diskLoadPromise) {
    diskLoadPromise = (async () => {
      try {
        const raw = await fs.readFile(getFallbackCacheFilePath(), 'utf-8');
        const parsed = JSON.parse(raw) as Partial<DiskStorePayload>;
        const now = Date.now();
        if (parsed.entries && typeof parsed.entries === 'object') {
          for (const [k, rec] of Object.entries(parsed.entries)) {
            if (
              rec &&
              typeof rec.value === 'string' &&
              typeof rec.expiresAtMs === 'number' &&
              rec.expiresAtMs > now
            ) {
              if (!memoryStore.has(k)) {
                memoryStore.set(k, rec);
              }
            }
          }
        }
      } catch {
        // fresh cache file will be created on first set
      } finally {
        diskLoaded = true;
      }
    })();
  }
  await diskLoadPromise;
}

function scheduleDiskPersist(): void {
  if (diskWriteTimer) return;
  diskWriteTimer = setTimeout(() => {
    diskWriteTimer = null;
    const now = Date.now();
    const snapshot: Record<string, MemoryCacheRecord> = {};
    for (const [k, rec] of memoryStore.entries()) {
      if (rec.expiresAtMs > now) {
        snapshot[k] = rec;
      }
    }
    const payload: DiskStorePayload = {
      version: 1,
      entries: snapshot,
    };

    diskWriteQueue = diskWriteQueue
      .then(async () => {
        const file = getFallbackCacheFilePath();
        await fs.mkdir(path.dirname(file), { recursive: true });
        await fs.writeFile(file, JSON.stringify(payload), 'utf-8');
      })
      .catch(() => {});
  }, 450);
}

/**
 * Local in-memory + 24h disk cache ONLY for non-Trending engines (Search, VIBE LAB, Podcasts, Audiobooks, Audio).
 * Does NOT read from Upstash/Redis so Redis stores Trending ONLY.
 */
export async function redisGetJson<T>(key: string): Promise<T | null> {
  await ensureDiskLoaded();

  const local = memoryStore.get(key);
  if (local) {
    const remainingMs = local.expiresAtMs - Date.now();
    if (remainingMs <= 0) {
      memoryStore.delete(key);
    } else {
      try {
        return JSON.parse(local.value) as T;
      } catch {
        memoryStore.delete(key);
      }
    }
  }

  return null;
}

/**
 * Local in-memory + 24h disk cache ONLY for non-Trending engines.
 * Does NOT write to Upstash/Redis so Redis stores Trending ONLY.
 */
export async function redisSetJson<T>(
  key: string,
  value: T,
  ttlSeconds: number = REDIS_CACHE_TTL_SECONDS
): Promise<void> {
  await ensureDiskLoaded();
  const safeTtl = Math.max(60, Math.floor(ttlSeconds));
  const serialized = JSON.stringify(value);

  pruneMemoryStoreIfNeeded();
  memoryStore.set(key, {
    value: serialized,
    expiresAtMs: Date.now() + safeTtl * 1000,
  });
  scheduleDiskPersist();
}

/**
 * Ensures concurrent requests only trigger 1 upstream fetch (single-flight).
 */
export async function withSingleFlight<T>(
  lockKey: string,
  task: () => Promise<T>
): Promise<T> {
  const existing = inFlightLocks.get(lockKey) as Promise<T> | undefined;
  if (existing) {
    return existing;
  }
  const promise = task().finally(() => {
    inFlightLocks.delete(lockKey);
  });
  inFlightLocks.set(lockKey, promise);
  return promise;
}

export function getCacheBackendInfo(): {
  backend: 'redis' | 'memory-disk-24h';
  ttlSeconds: number;
} {
  return {
    backend: redisReady ? 'redis' : 'memory-disk-24h',
    ttlSeconds: REDIS_CACHE_TTL_SECONDS,
  };
}
