import { randomUUID } from "crypto";
import { config } from "../../config";
import { Logger } from "../../utils/logger";
import { getWorkerContext } from "../../workerContext";
import redis from "./redis";

const defaultTimeout = 20000;

export type AcquiredLock =
    | {
          status: false;
      }
    | {
          status: true;
          unlock: () => void;
      };

export async function acquireLock(key: string, timeout = defaultTimeout): Promise<AcquiredLock> {
    if (!config.redis?.enabled) {
        return {
            status: true,
            unlock: () => void 0,
        };
    }

    try {
        const token = randomUUID();
        const result = await redis.set(key, token, {
            PX: timeout,
            NX: true,
        });

        if (result) {
            return {
                status: true,
                unlock: () => {
                    const p = redis.get(key).then((val) => {
                        if (val === token) return redis.del(key);
                    }).catch((err) => Logger.error(err));
                    getWorkerContext()?.ctx?.waitUntil(p);
                },
            };
        } else {
            return {
                status: false,
            };
        }
    } catch (e) {
        Logger.error(e as string);

        // Fallback to allowing
        return {
            status: true,
            unlock: () => void 0,
        };
    }

    return {
        status: false,
    };
}

export function forceUnLock(key: string): Promise<void> {
    if (!config.redis?.enabled) {
        return;
    }

    try {
        redis.del(key).catch((err) => Logger.error(err));
    } catch (e) {
        Logger.error(e as string);
    }
}
