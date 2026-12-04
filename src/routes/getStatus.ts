import { db } from "../databases/databases";
import { Logger } from "../utils/logger";
import { Request, Response } from "../http/expressCompat";
import redis, { getRedisStats } from "../service/redis/redis";
import { promiseOrTimeout } from "../utils/promise";
import { getServiceRole } from "../utils/serviceMode";
import { config } from "../config";
import { getCommit } from "../utils/getCommit";

export async function getStatus(req: Request, res: Response, _server?: unknown): Promise<Response> {
    const startTime = Date.now();
    const role = getServiceRole(config.mode);
    let value = req.params.value as string[] | string;
    value = Array.isArray(value) ? value[0] : value;
    let processTime = -1;
    let redisProcessTime = -1;
    try {
        const dbStartTime = Date.now();
        const dbVersion = await promiseOrTimeout(db.prepare("get", "SELECT key, value FROM config where key = ?", ["version"]), 1000)
            .then((e: any) => {
                processTime = Date.now() - dbStartTime;
                return e?.value ?? -1;
            })
            .catch((e) => {
                Logger.error(`status: SQL query timed out: ${e}`);
                return -1;
            });
        let statusRequests: unknown = 0;
        if (role === "primary") {
            const redisStartTime = Date.now();
            const numberRequests = await promiseOrTimeout(redis.increment("statusRequest"), 1000)
                .then((e) => {
                    redisProcessTime = Date.now() - redisStartTime;
                    return e;
                }).catch((e) => {
                    Logger.error(`status: cache increment timed out ${e}`);
                    return [-1];
                });
            statusRequests = numberRequests?.[0];
        }

        const statusValues: Record<string, any> = {
            uptime: 0,
            commit: getCommit(),
            db: Number(dbVersion),
            startTime,
            processTime,
            redisProcessTime,
            loadavg: [0, 0],
            connections: 0,
            statusRequests,
            hostname: "cf-worker",
            redisStats: getRedisStats(),
            role,
        };
        if (role !== "primary") {
            statusValues.mirror = {
                readOnly: config.readOnly,
                maxStalenessSeconds: config.mirror?.maxStalenessSeconds ?? 300,
                stale: false,
            };
        }

        return value ? res.send(JSON.stringify(statusValues[value])) : res.send(statusValues);
    } catch (err) {
        Logger.error(err as string);
        return res.sendStatus(500);
    }
}
