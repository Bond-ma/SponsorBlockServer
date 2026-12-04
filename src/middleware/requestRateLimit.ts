import { LRUCache } from "lru-cache";
import { Request, RequestHandler } from "../http/expressCompat";
import { isUserVIP } from "../service/VIPUserService";
import { RateLimitConfig } from "../types/config.model";
import { UserID } from "../types/user.model";
import { getHash, getHashCache } from "../utils/HashCacheUtil";
import { getIP } from "../utils/getIP";
import redis from "../service/redis/redis";

const localCounters = new LRUCache<string, { count: number; resetAt: number }>({
    max: 5000,
});

export function rateLimitMiddleware(limitConfig: RateLimitConfig, getUserID?: (req: Request) => UserID, prefix = "rl:"): RequestHandler {
    return async (req, res, next) => {
        try {
            const windowMs = Math.max(1000, limitConfig.windowMs || 60000);
            const bucket = Math.floor(Date.now() / windowMs);
            const key = `${prefix}${getHash(getIP(req), 1)}:${bucket}`;

            let count = 0;
            const existing = localCounters.get(key);
            if (existing && existing.resetAt > Date.now()) {
                existing.count += 1;
                count = existing.count;
            } else {
                const kvVal = Number(await redis.get(key)) || 0;
                count = kvVal + 1;
                localCounters.set(key, { count, resetAt: (bucket + 1) * windowMs });
                const ttlSec = Math.max(60, Math.ceil(windowMs / 1000));
                void redis.setEx(key, ttlSec, String(count));
            }

            if (count > limitConfig.max) {
                if (getUserID !== undefined && await isUserVIP(await getHashCache(getUserID(req)))) {
                    return next();
                }
                return res.status(limitConfig.statusCode).send(limitConfig.message);
            }
        } catch {
            if (limitConfig.passOnStoreError) return next();
        }
        return next();
    };
}
