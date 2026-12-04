import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import crypto from "node:crypto";
import http from "node:http";

const PORT = 18787;
const MOCK_BILI_PORT = 18788;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const ADMIN_USER_ID = "test-admin-secret";

let devProcess: ChildProcess | undefined;
let mockBiliServer: http.Server | undefined;

async function waitForServer(url: string, timeoutMs = 30000): Promise<void> {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
        try {
            const res = await fetch(`${url}/api/ready`);
            if (res.status === 200) return;
        } catch {
            // Server not ready yet
        }
        await new Promise((r) => setTimeout(r, 300));
    }
    throw new Error("Timed out waiting for wrangler dev server");
}

function sha256(val: string, times = 1): string {
    let out = val;
    for (let i = 0; i < times; i++) {
        out = crypto.createHash("sha256").update(out).digest("hex");
    }
    return out;
}

const ADMIN_USER_ID_HASH = sha256(ADMIN_USER_ID, 5000);

describe("Cloudflare Worker + D1 API compatibility", () => {
    beforeAll(async () => {
        mockBiliServer = http.createServer((req, res) => {
            const url = new URL(req.url ?? "/", `http://127.0.0.1:${MOCK_BILI_PORT}`);
            res.setHeader("content-type", "application/json");
            if (url.pathname.includes("/x/web-interface/view")) {
                res.end(JSON.stringify({
                    code: 0,
                    message: "0",
                    data: {
                        bvid: "BV1xx411c7mD",
                        aid: 12345,
                        cid: 12345678,
                        title: "Mock Video",
                        duration: 120,
                        pubdate: 1700000000,
                        owner: { mid: 99999, name: "MockAuthor" },
                        pages: [{ cid: 12345678, page: 1, part: "P1", duration: 120 }],
                    },
                }));
                return;
            }
            res.statusCode = 404;
            res.end(JSON.stringify({ code: -404 }));
        });
        await new Promise<void>((resolve) => mockBiliServer!.listen(MOCK_BILI_PORT, "127.0.0.1", resolve));

        execFileSync("npx", ["wrangler", "d1", "migrations", "apply", "DB", "--local"], { input: "y\n", stdio: "pipe" });
        execFileSync("npx", ["wrangler", "d1", "migrations", "apply", "PRIVATE_DB", "--local"], { input: "y\n", stdio: "pipe" });
        execFileSync("npx", [
            "wrangler",
            "d1",
            "execute",
            "DB",
            "--local",
            "--command",
            "DELETE FROM sponsorTimes WHERE videoID = 'BV1xx411c7mD'; DELETE FROM archivedSponsorTimes WHERE videoID = 'BV1xx411c7mD'; DELETE FROM lockCategories WHERE videoID = 'BV1xx411c7mD'; DELETE FROM portVideo WHERE bvID = 'BV1xx411c7mD';",
        ], { stdio: "pipe" });

        devProcess = spawn("npx", [
            "wrangler",
            "dev",
            "--local",
            "--test-scheduled",
            "--port",
            String(PORT),
            "--var",
            `BILIBILI_API_URL:http://127.0.0.1:${MOCK_BILI_PORT}`,
            "--var",
            `ADMIN_USER_ID:${ADMIN_USER_ID_HASH}`,
            "--var",
            "CONTRIBUTION_STATS_STARTED_AT:2025-01-01T00:00:00.000Z",
        ], {
            stdio: ["ignore", "pipe", "pipe"],
        });
        await waitForServer(BASE_URL);
    }, 45000);

    afterAll(async () => {
        if (devProcess && !devProcess.killed) {
            devProcess.kill("SIGTERM");
        }
        if (mockBiliServer) {
            await new Promise<void>((resolve) => mockBiliServer!.close(() => resolve()));
        }
    });

    it("GET /api/ready returns 200", async () => {
        const res = await fetch(`${BASE_URL}/api/ready`);
        expect(res.status).toBe(200);
    });

    it("GET /api/status returns D1 version and worker status", async () => {
        const res = await fetch(`${BASE_URL}/api/status`);
        expect(res.status).toBe(200);
        const data = await res.json() as any;
        expect(data.db).toBe(45);
        expect(data.hostname).toBe("cf-worker");
    });

    it("GET /api/capabilities and /api/ota respond cleanly", async () => {
        const capRes = await fetch(`${BASE_URL}/api/capabilities`);
        expect(capRes.status).toBe(200);

        const otaRes = await fetch(`${BASE_URL}/api/ota`);
        expect([200, 503]).toContain(otaRes.status);
    });

    it("supports full segment, user, VIP, lock, shift, stats, portVideo, feature, and cron flows", async () => {
        const testUserID = `worker-test-user-${Date.now()}-0123456789abcdef`;
        const vipUserID = `worker-vip-user-${Date.now()}-0123456789abcdef`;
        const videoID = "BV1xx411c7mD";
        const prefix = sha256(videoID).substring(0, 4);

        // 1. Submit segment
        const postRes = await fetch(`${BASE_URL}/api/skipSegments`, {
            method: "POST",
            headers: { "content-type": "application/json", "user-agent": "BilibiliSponsorBlock/test" },
            body: JSON.stringify({
                videoID,
                cid: "12345678",
                userID: testUserID,
                videoDuration: 120,
                segments: [{ segment: [10, 25], category: "sponsor", actionType: "skip" }],
            }),
        });
        expect(postRes.status, await postRes.clone().text()).toBe(200);
        const created = await postRes.json() as any[];
        expect(created.length).toBe(1);
        const uuid = created[0].UUID as string;

        // 2. Query skipSegments, hash-prefix, searchSegments, segmentInfo, videoLabels
        const getRes = await fetch(`${BASE_URL}/api/skipSegments?videoID=${encodeURIComponent(videoID)}`);
        expect(getRes.status).toBe(200);
        expect(((await getRes.json()) as any[]).some((s) => s.UUID === uuid)).toBe(true);

        const hashRes = await fetch(`${BASE_URL}/api/skipSegments/${prefix}`);
        expect(hashRes.status).toBe(200);

        const searchRes = await fetch(`${BASE_URL}/api/searchSegments?videoID=${encodeURIComponent(videoID)}`);
        expect(searchRes.status, await searchRes.clone().text()).toBe(200);

        const segInfoRes = await fetch(`${BASE_URL}/api/segmentInfo?UUID=${encodeURIComponent(uuid)}`);
        expect(segInfoRes.status).toBe(200);

        const labelsRes = await fetch(`${BASE_URL}/api/videoLabels?videoID=${encodeURIComponent(videoID)}`);
        expect([200, 404]).toContain(labelsRes.status);
        const labelsHashRes = await fetch(`${BASE_URL}/api/videoLabels/${prefix}`);
        expect([200, 404]).toContain(labelsHashRes.status);

        // 3. Vote & view
        const voteRes = await fetch(
            `${BASE_URL}/api/voteOnSponsorTime?UUID=${encodeURIComponent(uuid)}&userID=${encodeURIComponent(testUserID)}&type=1`,
            { method: "POST" }
        );
        expect(voteRes.status).toBe(200);

        const viewRes = await fetch(`${BASE_URL}/api/viewedVideoSponsorTime?UUID=${encodeURIComponent(uuid)}`, { method: "POST" });
        expect(viewRes.status).toBe(200);

        // 4. Username, userID, userInfo, userStats, views, savedTime
        const setNameRes = await fetch(
            `${BASE_URL}/api/setUsername?userID=${encodeURIComponent(testUserID)}&username=workerTester`,
            { method: "POST" }
        );
        expect(setNameRes.status).toBe(200);

        const getNameRes = await fetch(`${BASE_URL}/api/getUsername?userID=${encodeURIComponent(testUserID)}`);
        expect(getNameRes.status).toBe(200);
        expect(((await getNameRes.json()) as any).userName).toBe("workerTester");

        const userIDRes = await fetch(`${BASE_URL}/api/userID?username=workerTester`);
        expect(userIDRes.status).toBe(200);

        const userInfoRes = await fetch(`${BASE_URL}/api/userInfo?userID=${encodeURIComponent(testUserID)}`);
        expect(userInfoRes.status).toBe(200);

        const userStatsRes = await fetch(`${BASE_URL}/api/userStats?userID=${encodeURIComponent(testUserID)}`);
        expect(userStatsRes.status).toBe(200);

        const viewsForUserRes = await fetch(`${BASE_URL}/api/getViewsForUser?userID=${encodeURIComponent(testUserID)}`);
        expect(viewsForUserRes.status).toBe(200);

        const savedTimeRes = await fetch(`${BASE_URL}/api/getSavedTimeForUser?userID=${encodeURIComponent(testUserID)}`);
        expect(savedTimeRes.status).toBe(200);

        // 5. Contribution & community stats
        const publicUserID = sha256(testUserID, 5000);
        const contribRes = await fetch(`${BASE_URL}/api/contributionStats?publicUserID=${encodeURIComponent(publicUserID)}&year=2025`);
        expect(contribRes.status, await contribRes.clone().text()).toBe(200);

        const commRes = await fetch(`${BASE_URL}/api/communityStats`);
        expect(commRes.status, await commRes.clone().text()).toBe(200);

        // 6. VIP & lockCategories & segmentShift & warnUser & shadowBanUser & feature & clearCache
        const hashedVipUserID = sha256(vipUserID, 5000);
        const addVipRes = await fetch(
            `${BASE_URL}/api/addUserAsVIP?adminUserID=${ADMIN_USER_ID}&userID=${encodeURIComponent(hashedVipUserID)}&enabled=true`,
            { method: "POST" }
        );
        expect(addVipRes.status, await addVipRes.clone().text()).toBe(200);

        const isVipRes = await fetch(`${BASE_URL}/api/isUserVIP?userID=${encodeURIComponent(vipUserID)}`);
        expect(isVipRes.status).toBe(200);
        expect(((await isVipRes.json()) as any).vip).toBe(true);

        const lockPostRes = await fetch(`${BASE_URL}/api/lockCategories`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                videoID,
                userID: vipUserID,
                categories: ["sponsor"],
                actionTypes: ["skip"],
                reason: "test lock",
            }),
        });
        expect(lockPostRes.status, await lockPostRes.clone().text()).toBe(200);

        const lockGetRes = await fetch(`${BASE_URL}/api/lockCategories?videoID=${encodeURIComponent(videoID)}`);
        expect(lockGetRes.status).toBe(200);

        const lockPrefixRes = await fetch(`${BASE_URL}/api/lockCategories/${prefix}`);
        expect(lockPrefixRes.status).toBe(200);
        expect(lockPrefixRes.headers.get("access-control-allow-origin")).toBeTruthy();

        const lockReasonRes = await fetch(`${BASE_URL}/api/lockReason?videoID=${encodeURIComponent(videoID)}`);
        expect(lockReasonRes.status).toBe(200);

        const lockDelRes = await fetch(`${BASE_URL}/api/lockCategories`, {
            method: "DELETE",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                videoID,
                userID: vipUserID,
                categories: ["sponsor"],
                actionTypes: ["skip"],
            }),
        });
        expect(lockDelRes.status, await lockDelRes.clone().text()).toBe(200);

        const shiftRes = await fetch(`${BASE_URL}/api/segmentShift`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                videoID,
                userID: vipUserID,
                shiftTime: 2,
                startTime: 0,
                endTime: 120,
            }),
        });
        expect(shiftRes.status, await shiftRes.clone().text()).toBe(200);

        const clearCacheRes = await fetch(
            `${BASE_URL}/api/clearCache?videoID=${encodeURIComponent(videoID)}&userID=${encodeURIComponent(vipUserID)}`,
            { method: "POST" }
        );
        expect(clearCacheRes.status).toBe(200);

        const featureRes = await fetch(`${BASE_URL}/api/feature`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                userID: testUserID,
                issuerUserID: vipUserID,
                feature: 1,
                enabled: true,
            }),
        });
        expect([200, 400, 403]).toContain(featureRes.status);

        const warnRes = await fetch(`${BASE_URL}/api/warnUser`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                userID: sha256(testUserID, 5000),
                issuerUserID: vipUserID,
                enabled: true,
                reason: "test warning",
            }),
        });
        expect(warnRes.status, await warnRes.clone().text()).toBe(200);

        const banRes = await fetch(
            `${BASE_URL}/api/shadowBanUser?userID=${encodeURIComponent(sha256(testUserID, 5000))}&adminUserID=${encodeURIComponent(vipUserID)}&enabled=true&unHideOldSubmissions=false`,
            { method: "POST" }
        );
        expect([200, 400]).toContain(banRes.status);

        // 7. portVideo (POST may return 500/502 offline when YouTube/SponsorBlock upstream is unreachable)
        const postPortRes = await fetch(`${BASE_URL}/api/portVideo`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                bvID: videoID,
                cid: "12345678",
                ytbID: "dQw4w9WgXcQ",
                biliDuration: 120,
                ytbDuration: 120,
                userID: testUserID,
            }),
        });
        expect([200, 400, 409, 500, 502]).toContain(postPortRes.status);

        const portUUID = `port-uuid-${Date.now()}`;
        const hashedBvID = sha256(videoID, 1);
        execFileSync("npx", [
            "wrangler",
            "d1",
            "execute",
            "DB",
            "--local",
            "--command",
            `INSERT INTO portVideo (bvID, cid, ytbID, biliDuration, ytbDuration, UUID, hidden, votes, locked, userID, timeSubmitted, hashedBvID) VALUES ('${videoID}', '12345678', 'dQw4w9WgXcQ', 120, 120, '${portUUID}', 0, 1, 0, '${sha256(testUserID, 5000)}', ${Date.now()}, '${hashedBvID}');`,
        ], { stdio: "pipe" });

        const getPortRes = await fetch(`${BASE_URL}/api/portVideo?videoID=${encodeURIComponent(videoID)}&cid=12345678`);
        expect(getPortRes.status, await getPortRes.clone().text()).toBe(200);

        const getPortPrefixRes = await fetch(`${BASE_URL}/api/portVideo/${hashedBvID.substring(0, 3)}`);
        expect(getPortPrefixRes.status, await getPortPrefixRes.clone().text()).toBe(200);

        const votePortRes = await fetch(`${BASE_URL}/api/votePort`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ UUID: portUUID, bvID: videoID, userID: testUserID, type: 1 }),
        });
        expect(votePortRes.status, await votePortRes.clone().text()).toBe(200);

        // 8. Cron trigger (/api/scheduled via --test-scheduled)
        const oldTime = Date.now() - 10 * 24 * 60 * 60 * 1000;
        execFileSync("npx", [
            "wrangler",
            "d1",
            "execute",
            "DB",
            "--local",
            "--command",
            `UPDATE sponsorTimes SET votes = -5, timeSubmitted = ${oldTime} WHERE UUID = '${uuid}';`,
        ], { stdio: "pipe" });

        const cronRes = await fetch(`${BASE_URL}/__scheduled?cron=0+*+*+*+*`);
        expect(cronRes.status).toBe(200);

        const archivedOut = execFileSync("npx", [
            "wrangler",
            "d1",
            "execute",
            "DB",
            "--local",
            "--command",
            `SELECT COUNT(*) AS cnt FROM archivedSponsorTimes WHERE UUID = '${uuid}';`,
        ], { encoding: "utf8" });
        expect(archivedOut).toContain("1");

        // 9. dumpDatabase (D1 CSV & JSON export)
        const dumpIndexRes = await fetch(`${BASE_URL}/api/dumpDatabase`);
        expect(dumpIndexRes.status).toBe(200);
        const dumpIndex = await dumpIndexRes.json() as any;
        expect(Array.isArray(dumpIndex.tables)).toBe(true);
        expect(dumpIndex.tables).toContain("archivedSponsorTimes");

        const dumpBadRes = await fetch(`${BASE_URL}/api/dumpDatabase?table=nonexistent`);
        expect(dumpBadRes.status).toBe(400);

        const dumpJsonRes = await fetch(`${BASE_URL}/api/dumpDatabase?table=portVideo&format=json`);
        expect(dumpJsonRes.status).toBe(200);
        const dumpRows = await dumpJsonRes.json() as any[];
        expect(dumpRows.some((r) => r.UUID === portUUID)).toBe(true);

        const dumpCsvRes = await fetch(`${BASE_URL}/api/dumpDatabase?table=portVideo&format=csv`);
        expect(dumpCsvRes.status).toBe(200);
        expect(dumpCsvRes.headers.get("content-type")).toContain("text/csv");
        const csvText = await dumpCsvRes.text();
        expect(csvText).toContain(portUUID);
    }, 30000);
});
