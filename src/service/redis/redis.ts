import { LRUCache } from "lru-cache";
import { privateDB } from "../../databases/databases";
import { getWorkerContext } from "../../workerContext";

export interface RedisStats {
    activeRequests: number;
    writeRequests: number;
    avgReadTime: number;
    avgWriteTime: number;
    memoryCacheHits: number;
    memoryCacheTotalHits: number;
    memoryCacheLength: number;
    memoryCacheSize: number;
    lastInvalidation: number;
    lastInvalidationMessage: number;
}

export class TooManyActiveConnectionsError extends Error {}

export let connectionPromise: Promise<unknown> = Promise.resolve();

const cache = new LRUCache<string, string>({
    maxSize: 512 * 1024,
    sizeCalculation: (value) => value.length + 1,
    ttl: 1000 * 60 * 5,
});

// High-churn query cache keys stay in-isolate LRUCache only to avoid unnecessary D1 writes.
function isMemoryOnlyKey(key: string): boolean {
    return /^(?:segments\.|labels\.|port\.video\.|contributions\.|video\.detail\.|rating\.)/.test(key);
}

function hasPrivateDb(): boolean {
    return Boolean(getWorkerContext()?.env?.PRIVATE_DB);
}

const exportClient = {
    async get(key: string, useClientCache = false): Promise<string | null> {
        if (useClientCache || isMemoryOnlyKey(key)) {
            const cached = cache.get(key);
            if (cached !== undefined) return cached;
            if (isMemoryOnlyKey(key)) return null;
        }
        if (!hasPrivateDb()) return cache.get(key) ?? null;
        try {
            const row = (await privateDB.prepare(
                "get",
                `SELECT "value", "expires_at" FROM "kv_store" WHERE "key" = ? LIMIT 1`,
                [key]
            )) as { value: string; expires_at: number | null } | undefined;
            if (!row) return null;
            if (row.expires_at !== null && row.expires_at <= Date.now()) {
                return null;
            }
            if (useClientCache) cache.set(key, row.value);
            return row.value;
        } catch {
            return null;
        }
    },

    async getWithCache(key: string): Promise<string | null> {
        return this.get(key, true);
    },

    async set(key: string, value: string, options?: { EX?: number; PX?: number; NX?: boolean }): Promise<string> {
        cache.set(key, value);
        if (isMemoryOnlyKey(key) || !hasPrivateDb()) return "OK";

        const ttlMs = options?.EX !== undefined
            ? options.EX * 1000
            : options?.PX !== undefined
                ? options.PX
                : null;
        const expiresAt = ttlMs !== null ? Date.now() + ttlMs : null;

        try {
            if (options?.NX) {
                const now = Date.now();
                await privateDB.prepare(
                    "run",
                    `DELETE FROM "kv_store" WHERE "key" = ? AND "expires_at" IS NOT NULL AND "expires_at" <= ?`,
                    [key, now]
                );
                await privateDB.prepare(
                    "run",
                    `INSERT OR IGNORE INTO "kv_store" ("key", "value", "expires_at") VALUES (?, ?, ?)`,
                    [key, value, expiresAt]
                );
                const row = (await privateDB.prepare(
                    "get",
                    `SELECT "value" FROM "kv_store" WHERE "key" = ? LIMIT 1`,
                    [key]
                )) as { value: string } | undefined;
                if (row?.value !== value) return null as unknown as string;
                return "OK";
            }

            await privateDB.prepare(
                "run",
                `INSERT INTO "kv_store" ("key", "value", "expires_at") VALUES (?, ?, ?)
                 ON CONFLICT("key") DO UPDATE SET "value" = excluded."value", "expires_at" = excluded."expires_at"`,
                [key, value, expiresAt]
            );
        } catch {
            // Best-effort cache write
        }
        return "OK";
    },

    async setWithCache(key: string, value: string, options?: { EX?: number; PX?: number; NX?: boolean }): Promise<string> {
        return this.set(key, value, options);
    },

    async setEx(key: string, seconds: number, value: string): Promise<string> {
        return this.set(key, value, { EX: seconds });
    },

    async setExWithCache(key: string, seconds: number, value: string): Promise<string> {
        return this.set(key, value, { EX: seconds });
    },

    async del(...keys: string[]): Promise<number> {
        let count = 0;
        for (const key of keys) {
            cache.delete(key);
            if (!isMemoryOnlyKey(key) && hasPrivateDb()) {
                await privateDB.prepare("run", `DELETE FROM "kv_store" WHERE "key" = ?`, [key]).catch(() => undefined);
            }
            count++;
        }
        return count;
    },

    async delPattern(pattern: string): Promise<number> {
        const prefix = pattern.replace(/\*.*$/, "");
        let count = 0;
        for (const k of cache.keys()) {
            if (k.startsWith(prefix)) {
                cache.delete(k);
                count++;
            }
        }
        if (!isMemoryOnlyKey(prefix) && hasPrivateDb()) {
            await privateDB.prepare("run", `DELETE FROM "kv_store" WHERE "key" LIKE ?`, [`${prefix}%`]).catch(() => undefined);
        }
        return count;
    },

    async increment(key: string): Promise<unknown[]> {
        if (!hasPrivateDb()) {
            const next = (Number(cache.get(key)) || 0) + 1;
            cache.set(key, String(next));
            return [next];
        }
        const current = Number(await this.get(key)) || 0;
        const next = current + 1;
        await this.set(key, String(next));
        return [next];
    },

    async sendCommand(args: unknown[] = []): Promise<unknown> {
        const cmd = String(args[0] ?? "").toUpperCase();
        if (cmd === "PING") return "PONG";
        if (cmd === "INCR" && args[1]) {
            const res = await this.increment(String(args[1]));
            return res[0];
        }
        if (cmd === "DEL" && args[1]) {
            return this.del(String(args[1]));
        }
        if (cmd === "EXPIRE") return 1;
        return null;
    },

    async ttl(): Promise<number> {
        return -1;
    },

    async quit(): Promise<void> {
        return;
    },
};

export function getRedisStats(): RedisStats {
    return {
        activeRequests: 0,
        writeRequests: 0,
        avgReadTime: 0,
        avgWriteTime: 0,
        memoryCacheHits: 0,
        memoryCacheTotalHits: 0,
        memoryCacheLength: cache.size,
        memoryCacheSize: cache.calculatedSize ?? 0,
        lastInvalidation: 0,
        lastInvalidationMessage: 0,
    };
}

export default exportClient;
