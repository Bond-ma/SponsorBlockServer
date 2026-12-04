import { Hono } from "hono";
import { config } from "./config";
import { createCompatReqRes, RequestHandler } from "./http/expressCompat";
import { apiCspMiddleware } from "./middleware/apiCsp";
import { corsMiddleware } from "./middleware/cors";
import { cacheMiddleware } from "./middleware/etag";
import { loggerMiddleware } from "./middleware/logger";
import { rateLimitMiddleware } from "./middleware/requestRateLimit";
import { requireVIP } from "./middleware/requireVIP";
import { serviceModeMiddleware } from "./middleware/serviceMode";
import { userCounter } from "./middleware/userCounter";
import { addUserAsTempVIP } from "./routes/addUserAsTempVIP";
import { addUserAsVIP } from "./routes/addUserAsVIP";
import { getCidReplacement, postCidReplacement } from "./routes/cidReplacement";
import { deleteLockCategoriesEndpoint } from "./routes/deleteLockCategories";
import { addFeature, getFeatureFlag } from "./routes/feature";
import { getCapabilities } from "./routes/getCapabilities";
import { getCommunityStats } from "./routes/getCommunityStats";
import { getContributionStats } from "./routes/getContributionStats";
import { getIsUserVIP } from "./routes/getIsUserVIP";
import { getLockCategories } from "./routes/getLockCategories";
import { getLockCategoriesByHash } from "./routes/getLockCategoriesByHash";
import { getLockReason } from "./routes/getLockReason";
import { getOta } from "./routes/getOta";
import { getPortVideo, getPortVideoByHash, updatePortedSegments } from "./routes/getPortVideo";
import { getReady } from "./routes/getReady";
import { getSavedTimeForUser } from "./routes/getSavedTimeForUser";
import { endpoint as getSearchSegments } from "./routes/getSearchSegments";
import { endpoint as getSegmentInfo } from "./routes/getSegmentInfo";
import { getSkipSegments, getSkipSegmentsByHash } from "./routes/getSkipSegments";
import { getStatus } from "./routes/getStatus";
import { getUserID } from "./routes/getUserID";
import { endpoint as getUserInfo } from "./routes/getUserInfo";
import { getUsername } from "./routes/getUsername";
import { getUserStats } from "./routes/getUserStats";
import { endpoint as getVideoLabels } from "./routes/getVideoLabel";
import { getVideoLabelsByHash } from "./routes/getVideoLabelByHash";
import { getViewsForUser } from "./routes/getViewsForUser";
import { getMirrorStatus, postMirrorReport } from "./routes/mirrorStatus";
import { postClearCache } from "./routes/postClearCache";
import { postLockCategories } from "./routes/postLockCategories";
import { postPortVideo } from "./routes/postPortVideo";
import { postPurgeAllSegments } from "./routes/postPurgeAllSegments";
import { postSegmentShift } from "./routes/postSegmentShift";
import { postSkipSegments } from "./routes/postSkipSegments";
import { postWarning } from "./routes/postWarning";
import { setUsername } from "./routes/setUsername";
import { shadowBanUser } from "./routes/shadowBanUser";
import { viewedVideoSponsorTime } from "./routes/viewedVideoSponsorTime";
import { voteOnPortVideo } from "./routes/voteOnPortVideo";
import { getUserID as voteGetUserID, voteOnSponsorTime } from "./routes/voteOnSponsorTime";
import { setContributionCacheHeaders } from "./service/cloudflareCache";

async function runHandlers(c: any, handlers: RequestHandler[]): Promise<globalThis.Response> {
    const { req, res, toResponse } = await createCompatReqRes(c);
    const globals: RequestHandler[] = [
        corsMiddleware,
        loggerMiddleware,
        serviceModeMiddleware,
        (r, s, next) => (r.path.startsWith("/api/") ? apiCspMiddleware(r, s, next) : next()),
        cacheMiddleware,
    ];
    if (config.userCounterURL) {
        globals.push(userCounter);
    }

    const chain = [...globals, ...handlers];
    let index = 0;

    const dispatch = async (): Promise<void> => {
        if (res.headersSent || index >= chain.length) return;
        const current = chain[index++];
        let nextCalled = false;
        await current(req, res, async (err?: any) => {
            if (err) throw err;
            nextCalled = true;
            await dispatch();
        });
        if (!nextCalled && !res.headersSent && index < chain.length) {
            // Handler ended without calling next() or send()
        }
    };

    await dispatch();
    return toResponse();
}

export function createWorkerApp(): Hono {
    const app = new Hono();

    // Handle CORS preflight across all routes
    app.options("*", (c) => runHandlers(c, []));

    const voteHandlers: RequestHandler[] = [voteOnSponsorTime];
    const viewHandlers: RequestHandler[] = [viewedVideoSponsorTime];
    if (config.rateLimit && config.redisRateLimit) {
        if (config.rateLimit.vote) voteHandlers.unshift(rateLimitMiddleware(config.rateLimit.vote, voteGetUserID));
        if (config.rateLimit.view) viewHandlers.unshift(rateLimitMiddleware(config.rateLimit.view));
    }

    // Skip segments
    app.get("/api/skipSegments", (c) => runHandlers(c, [getSkipSegments]));
    app.post("/api/skipSegments", (c) => runHandlers(c, [postSkipSegments]));
    app.get("/api/skipSegments/:prefix", (c) => runHandlers(c, [getSkipSegmentsByHash]));

    // CID replacement
    app.post("/api/cidReplacement", (c) => runHandlers(c, [
        requireVIP,
        rateLimitMiddleware({
            windowMs: 3600000, max: 20, statusCode: 429, message: "Too many CID reports, please retry later",
        }, undefined, "rl:cidReplacement:"),
        postCidReplacement,
    ]));
    app.get("/api/cidReplacement", (c) => runHandlers(c, [requireVIP, getCidReplacement]));

    // Search segments
    app.get("/api/searchSegments", (c) => runHandlers(c, [getSearchSegments]));

    // Voting & views
    app.get("/api/voteOnSponsorTime", (c) => runHandlers(c, voteHandlers));
    app.post("/api/voteOnSponsorTime", (c) => runHandlers(c, voteHandlers));
    app.get("/api/viewedVideoSponsorTime", (c) => runHandlers(c, viewHandlers));
    app.post("/api/viewedVideoSponsorTime", (c) => runHandlers(c, viewHandlers));

    // Username & userID
    app.post("/api/setUsername", (c) => runHandlers(c, [setUsername]));
    app.get("/api/getUsername", (c) => runHandlers(c, [getUsername]));
    app.get("/api/userID", (c) => runHandlers(c, [getUserID]));

    // User & community stats
    app.get("/api/getViewsForUser", (c) => runHandlers(c, [getViewsForUser]));
    app.get("/api/getSavedTimeForUser", (c) => runHandlers(c, [getSavedTimeForUser]));
    app.get("/api/contributionStats", (c) => runHandlers(c, [
        (_req, res, next) => { setContributionCacheHeaders(res); return next(); },
        rateLimitMiddleware({ windowMs: 60000, max: 60, statusCode: 429, passOnStoreError: true, message: "Too many contribution statistics requests" }, undefined, "rl:contributions:"),
        getContributionStats,
    ]));
    app.get("/api/communityStats", (c) => runHandlers(c, [
        (_req, res, next) => { setContributionCacheHeaders(res); return next(); },
        rateLimitMiddleware({ windowMs: 60000, max: 60, statusCode: 429, passOnStoreError: true, message: "Too many community statistics requests" }, undefined, "rl:community:"),
        getCommunityStats,
    ]));
    app.get("/api/userInfo", (c) => runHandlers(c, [getUserInfo]));
    app.get("/api/userStats", (c) => runHandlers(c, [getUserStats]));

    // Server status & OTA
    app.get("/api/status/:value", (c) => runHandlers(c, [(req, res) => getStatus(req, res)]));
    app.get("/api/status", (c) => runHandlers(c, [(req, res) => getStatus(req, res)]));
    app.get("/api/ready", (c) => runHandlers(c, [(req, res) => getReady(req, res)]));
    app.get("/api/ota", (c) => runHandlers(c, [getOta]));
    app.get("/api/capabilities", (c) => runHandlers(c, [getCapabilities]));
    app.post("/api/mirror/report", (c) => runHandlers(c, [postMirrorReport]));
    app.get("/api/mirror/status", (c) => runHandlers(c, [getMirrorStatus]));

    // Lock categories
    app.post("/api/lockCategories", (c) => runHandlers(c, [postLockCategories]));
    app.get("/api/lockCategories", (c) => runHandlers(c, [getLockCategories]));
    app.get("/api/lockCategories/:prefix", (c) => runHandlers(c, [getLockCategoriesByHash]));
    app.get("/api/lockReason", (c) => runHandlers(c, [getLockReason]));
    app.delete("/api/lockCategories", (c) => runHandlers(c, [deleteLockCategoriesEndpoint]));

    // Moderation & VIP
    app.post("/api/shadowBanUser", (c) => runHandlers(c, [shadowBanUser]));
    app.post("/api/warnUser", (c) => runHandlers(c, [postWarning]));
    app.post("/api/addUserAsVIP", (c) => runHandlers(c, [addUserAsVIP]));
    app.post("/api/addUserAsTempVIP", (c) => runHandlers(c, [addUserAsTempVIP]));
    app.get("/api/isUserVIP", (c) => runHandlers(c, [getIsUserVIP]));

    // Segment shift & info & cache
    app.post("/api/segmentShift", (c) => runHandlers(c, [postSegmentShift]));
    app.get("/api/segmentInfo", (c) => runHandlers(c, [getSegmentInfo]));
    app.post("/api/clearCache", (c) => runHandlers(c, [postClearCache]));
    app.post("/api/purgeAllSegments", (c) => runHandlers(c, [postPurgeAllSegments]));

    // Features
    app.post("/api/feature", (c) => runHandlers(c, [addFeature]));
    app.get("/api/featureFlag/:name", (c) => runHandlers(c, [getFeatureFlag]));

    // Video labels
    app.get("/api/videoLabels", (c) => runHandlers(c, [getVideoLabels]));
    app.get("/api/videoLabels/:prefix", (c) => runHandlers(c, [getVideoLabelsByHash]));

    // Port videos
    app.get("/api/portVideo", (c) => runHandlers(c, [getPortVideo]));
    app.get("/api/portVideo/:prefix", (c) => runHandlers(c, [getPortVideoByHash]));
    app.post("/api/portVideo", (c) => runHandlers(c, [postPortVideo]));
    app.post("/api/votePort", (c) => runHandlers(c, [voteOnPortVideo]));
    app.post("/api/updatePortedSegments", (c) => runHandlers(c, [updatePortedSegments]));

    return app;
}
