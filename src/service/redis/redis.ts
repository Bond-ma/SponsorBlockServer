import { LRUCache } from "lru-cache";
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

function getKv(): KVNamespace | undefined {
    return getWorkerContext()?.env?.CACHE_KV;
}

const exportClient = {
    async get(key: string, useClientCache = false): Promise<string | null> {
        if (useClientCache) {
            const cached = cache.get(key);
            if (cached !== undefined) return cached;
        }
        const kv = getKv();
        if (!kv) return cache.get(key) ?? null;
        try {
            const val = await kv.get(key);
            if (val !== null && useClientCache) {
                cache.set(key, val);
            }
            return val;
        } catch {
            return null;
        }
    },

    async getWithCache(key: string): Promise<string | null> {
        return this.get(key, true);
    },

    async set(key: string, value: string, options?: { EX?: number; PX?: number; NX?: boolean }): Promise<string> {
        cache.set(key, value);
        const kv = getKv();
        if (!kv) return "OK";
        try {
            if (options?.NX) {
                const existing = await kv.get(key);
                if (existing !== null) return null as unknown as string;
            }
            const putOpts: KVNamespacePutOptions = {};
            if (options?.EX !== undefined) {
                putOpts.expirationTtl = Math.max(60, Math.floor(options.EX));
            } else if (options?.PX !== undefined) {
                putOpts.expirationTtl = Math.max(60, Math.ceil(options.PX / 1000));
            }
            await kv.put(key, value, putOpts);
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
        const kv = getKv();
        for (const key of keys) {
            cache.delete(key);
            if (kv) {
                await kv.delete(key).catch(() => undefined);
            }
            count++;
        }
        return count;
    },

    async delPattern(pattern: string): Promise<number> {
        const prefix = pattern.replace(/\*.*$/, "");
        for (const k of cache.keys()) {
            if (k.startsWith(prefix)) cache.delete(k);
        }
        const kv = getKv();
        if (!kv) return 0;
        let count = 0;
        try {
            const list = await kv.list({ prefix });
            await Promise.all(list.keys.map((item) => kv.delete(item.name)));
            count = list.keys.length;
        } catch {
            // Ignore KV list errors
        }
        return count;
    },

    async increment(key: string): Promise<unknown[]> {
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
