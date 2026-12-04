import { randomUUID } from "crypto";
import { privateDB } from "../../databases/databases";
import { Logger } from "../../utils/logger";
import { getWorkerContext } from "../../workerContext";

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
    if (!getWorkerContext()?.env?.PRIVATE_DB) {
        return { status: true, unlock: () => void 0 };
    }

    try {
        const token = randomUUID();
        const now = Date.now();
        const expiresAt = now + timeout;

        await privateDB.prepare("run", `DELETE FROM "locks" WHERE "key" = ? AND "expires_at" <= ?`, [key, now]);
        await privateDB.prepare(
            "run",
            `INSERT OR IGNORE INTO "locks" ("key", "token", "expires_at") VALUES (?, ?, ?)`,
            [key, token, expiresAt]
        );
        const row = (await privateDB.prepare(
            "get",
            `SELECT "token" FROM "locks" WHERE "key" = ? LIMIT 1`,
            [key]
        )) as { token: string } | undefined;

        if (row?.token === token) {
            return {
                status: true,
                unlock: () => {
                    const p = privateDB
                        .prepare("run", `DELETE FROM "locks" WHERE "key" = ? AND "token" = ?`, [key, token])
                        .catch((err) => Logger.error(err));
                    getWorkerContext()?.ctx?.waitUntil(p);
                },
            };
        }
        return { status: false };
    } catch (e) {
        Logger.error(e as string);
        return { status: true, unlock: () => void 0 };
    }
}
