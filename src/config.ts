import { SBSConfig, RuntimeMode } from "./types/config.model";
import { applyServiceMode } from "./utils/serviceMode";
import { resolveCategories } from "./config/categoryDefinitions";
import { getWorkerContext, type WorkerEnv } from "./workerContext";

function createBaseConfig(): SBSConfig {
    const cfg: Record<string, any> = {
        contributionStats: { enabled: false, collectionStartedAt: null },
        port: 8080,
        db: "",
        privateDB: "",
        createDatabaseIfNotExist: false,
        schemaFolder: "./databases",
        dbSchema: "./databases/_sponsorTimes.db.sql",
        privateDBSchema: "./databases/_private.db.sql",
        readOnly: false,
        ota: { enabled: false },
        webhooks: [],
        maxTitleLength: 110,
        maxNumberOfActiveWarnings: 1,
        hoursAfterWarningExpires: 16300000,
        adminUserID: "",
        minReputationToSubmitFiller: 0,
        globalSalt: "default-salt-change-me",
        mode: "" as RuntimeMode,
        mirror: {
            maxStalenessSeconds: 300,
        },
        mirrorStatus: {
            reporter: {
                enabled: false,
                mirrorId: "",
                privateKey: "",
                collectors: [],
                subscriptionName: "",
                intervalSeconds: 60,
                egressLimitMbps: null,
                nginxVts: {
                    enabled: false,
                    url: "",
                    socketPath: "",
                },
            },
            collector: {
                enabled: false,
                reportTtlSeconds: 180,
                sequenceTtlSeconds: 300,
                clockSkewSeconds: 120,
                maxBodyBytes: 16384,
                rateLimitPerMinute: 10,
            },
        },
        neuralBlockURL: null,
        usernameModerationApiURL: "",
        usernameModerationApiKey: "",
        usernameModerationApiModel: "",
        bilibiliApiURL: "https://api.bilibili.com",
        bilibiliFallbackApiURL: "",
        allowClientVideoFallback: false,
        cidReplacement: {
            enabled: false,
            apiProxyURL: "",
            cdnFallbackProxyURL: "",
            cdnTLSMaxVersion: "TLSv1.2",
            cacheDirectory: "",
            cacheMaxBytes: 0,
            cacheMaxEntries: 0,
        },
        rateLimit: {
            vote: {
                windowMs: 900000,
                max: 15,
                message: "OK",
                statusCode: 200,
            },
            view: {
                windowMs: 900000,
                max: 10,
                statusCode: 200,
                message: "OK",
            },
        },
        userCounterURL: null,
        userCounterRatio: 10,
        newLeafURLs: null,
        maxRewardTimePerSegmentInSeconds: 600,
        poiMinimumStartTime: 2,
        postgres: { enabled: false, db: "sponsorTimes", maxTries: 3, maxActiveRequests: 0, timeout: 60000, highLoadThreshold: 10, redisTimeoutThreshold: 1000 },
        postgresReadOnly: { enabled: false, weight: 1, db: "sponsorTimes", readTimeout: 250, maxTries: 3, fallbackOnFail: true, stopRetryThreshold: 800 },
        dumpDatabase: { enabled: false, minTimeBetweenMs: 180000, appExportPath: "", tables: [] },
        diskCacheURL: null,
        crons: null,
        redis: {
            enabled: true,
            database: 0,
            disableOfflineQueue: true,
            expiryTime: 24 * 60 * 60,
            getTimeout: 40,
            maxConnections: 15000,
            maxWriteConnections: 1000,
            commandsQueueMaxLength: 3000,
            stopWritingAfterResponseTime: 50,
            responseTimePause: 1000,
            disableHashCache: false,
            clientCacheSize: 2000,
            useCompression: false,
            dragonflyMode: false,
        },
        redisRead: { enabled: false, weight: 1 },
        redisRateLimit: false,
        patreon: { clientId: "", clientSecret: "", minPrice: 0, redirectUri: "" },
        gumroad: { productPermalinks: ["sponsorblock"] },
        tokenSeed: "",
        minUserIDLength: 30,
        useCacheForSegmentGroups: false,
        maxConnections: 100,
        maxResponseTime: 1000,
        maxResponseTimeWhileLoadingCache: 2000,
        otel: { enabled: false },
        cloudflareCache: {
            enabled: false,
            zoneId: "",
            apiToken: "",
            purgeBatchSize: 100,
            purgeBatchDelayMs: 1000,
            purgeMinIntervalMs: 12000,
            purgeRetryMs: 30000,
        },
    };

    const typed = cfg as SBSConfig;
    typed.categories = resolveCategories(typed);
    typed.categoryList = Object.keys(typed.categories).filter((name) => typed.categories[name].enabled);
    typed.categorySupport = Object.fromEntries(Object.entries(typed.categories).map(([name, definition]) => [name, [...definition.actions]]));
    return typed;
}

export const defaultConfig: SBSConfig = createBaseConfig();

export function buildConfigFromEnv(env: Partial<WorkerEnv>): SBSConfig {
    const cfg = createBaseConfig();
    if (env.MODE !== undefined) cfg.mode = String(env.MODE) as RuntimeMode;
    if (env.READ_ONLY !== undefined) cfg.readOnly = String(env.READ_ONLY).toLowerCase() === "true";
    if (env.GLOBAL_SALT !== undefined) cfg.globalSalt = String(env.GLOBAL_SALT);
    if (env.ADMIN_USER_ID !== undefined) cfg.adminUserID = String(env.ADMIN_USER_ID);
    if (env.CONTRIBUTION_STATS_ENABLED !== undefined) {
        cfg.contributionStats.enabled = String(env.CONTRIBUTION_STATS_ENABLED).toLowerCase() === "true";
    }
    if (env.CONTRIBUTION_STATS_STARTED_AT !== undefined) {
        cfg.contributionStats.collectionStartedAt = env.CONTRIBUTION_STATS_STARTED_AT ? String(env.CONTRIBUTION_STATS_STARTED_AT) : null;
    }
    if (env.OTA_ENABLED !== undefined) {
        cfg.ota.enabled = String(env.OTA_ENABLED).toLowerCase() === "true";
    }
    if (env.BILIBILI_API_URL) cfg.bilibiliApiURL = String(env.BILIBILI_API_URL);
    if (env.BILIBILI_FALLBACK_API_URL) cfg.bilibiliFallbackApiURL = String(env.BILIBILI_FALLBACK_API_URL);
    if (env.ALLOW_CLIENT_VIDEO_FALLBACK !== undefined) {
        cfg.allowClientVideoFallback = String(env.ALLOW_CLIENT_VIDEO_FALLBACK).toLowerCase() === "true";
    }
    if (env.USERNAME_MODERATION_API_URL) cfg.usernameModerationApiURL = String(env.USERNAME_MODERATION_API_URL);
    if (env.USERNAME_MODERATION_API_KEY) cfg.usernameModerationApiKey = String(env.USERNAME_MODERATION_API_KEY);
    if (env.USERNAME_MODERATION_API_MODEL) cfg.usernameModerationApiModel = String(env.USERNAME_MODERATION_API_MODEL);
    if (env.USER_COUNTER_URL) cfg.userCounterURL = String(env.USER_COUNTER_URL);
    if (env.MAXIMUM_PREFIX) cfg.maximumPrefix = String(env.MAXIMUM_PREFIX);
    if (env.MIN_USER_ID_LENGTH) cfg.minUserIDLength = Number(env.MIN_USER_ID_LENGTH) || 30;
    if (env.TOKEN_SEED) cfg.tokenSeed = String(env.TOKEN_SEED);

    cfg.categories = resolveCategories(cfg);
    cfg.categoryList = Object.keys(cfg.categories).filter((name) => cfg.categories[name].enabled);
    cfg.categorySupport = Object.fromEntries(Object.entries(cfg.categories).map(([name, definition]) => [name, [...definition.actions]]));
    applyServiceMode(cfg);
    return cfg;
}

export const config: SBSConfig = new Proxy(defaultConfig, {
    get(_target, prop, receiver) {
        const active = getWorkerContext()?.config ?? defaultConfig;
        return Reflect.get(active, prop, receiver);
    },
    set(_target, prop, value, receiver) {
        const active = getWorkerContext()?.config ?? defaultConfig;
        return Reflect.set(active, prop, value, receiver);
    },
});
