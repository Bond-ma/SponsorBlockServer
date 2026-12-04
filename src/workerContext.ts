import { AsyncLocalStorage } from "node:async_hooks";
import type { SBSConfig } from "./types/config.model";

export interface WorkerEnv {
    DB: D1Database;
    PRIVATE_DB: D1Database;
    MODE?: string;
    READ_ONLY?: string;
    GLOBAL_SALT?: string;
    ADMIN_USER_ID?: string;
    CONTRIBUTION_STATS_ENABLED?: string;
    CONTRIBUTION_STATS_STARTED_AT?: string;
    OTA_ENABLED?: string;
    BILIBILI_API_URL?: string;
    BILIBILI_FALLBACK_API_URL?: string;
    ALLOW_CLIENT_VIDEO_FALLBACK?: string;
    USERNAME_MODERATION_API_URL?: string;
    USERNAME_MODERATION_API_KEY?: string;
    USERNAME_MODERATION_API_MODEL?: string;
    USER_COUNTER_URL?: string;
    MAXIMUM_PREFIX?: string;
    MIN_USER_ID_LENGTH?: string;
    TOKEN_SEED?: string;
    HEAD_COMMIT?: string;
    [key: string]: unknown;
}

export interface WorkerRequestContext {
    env: WorkerEnv;
    ctx: ExecutionContext;
    config: SBSConfig;
    request?: Request;
}

const storage = new AsyncLocalStorage<WorkerRequestContext>();

export function runWithWorkerContext<T>(context: WorkerRequestContext, fn: () => T): T {
    return storage.run(context, fn);
}

export function getWorkerContext(): WorkerRequestContext | undefined {
    return storage.getStore();
}
