import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import crypto from "node:crypto";
import http from "node:http";

const PORT = 18787;
const MOCK_BILI_PORT = 18788;
const BASE_URL = `http://127.0.0.1:${PORT}`;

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

function sha256(val: string): string {
    return crypto.createHash("sha256").update(val).digest("hex");
}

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

        execFileSync("npx", [
            "wrangler",
            "d1",
            "migrations",
            "apply",
            "DB",
            "--local",
        ], { input: "y\n", stdio: "pipe" });
        execFileSync("npx", [
            "wrangler",
            "d1",
            "execute",
            "DB",
            "--local",
            "--command",
            "DELETE FROM sponsorTimes WHERE videoID = 'BV1xx411c7mD';",
        ], { stdio: "pipe" });
        execFileSync("npx", [
            "wrangler",
            "d1",
            "migrations",
            "apply",
            "PRIVATE_DB",
            "--local",
        ], { input: "y\n", stdio: "pipe" });

        devProcess = spawn("npx", [
            "wrangler",
            "dev",
            "--local",
            "--port",
            String(PORT),
            "--var",
            `BILIBILI_API_URL:http://127.0.0.1:${MOCK_BILI_PORT}`,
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

    it("GET /api/capabilities returns 200", async () => {
        const res = await fetch(`${BASE_URL}/api/capabilities`);
        expect(res.status).toBe(200);
    });

    it("supports full segment submit, query, hash-prefix query, vote, view, and user flow", async () => {
        const testUserID = `worker-test-user-${Date.now()}-0123456789abcdef`;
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
                segments: [
                    {
                        segment: [10, 25],
                        category: "sponsor",
                        actionType: "skip",
                    },
                ],
            }),
        });
        if (postRes.status !== 200) {
            throw new Error(`POST /api/skipSegments failed (${postRes.status}): ${await postRes.text()}`);
        }
        expect(postRes.status).toBe(200);
        const created = await postRes.json() as any[];
        expect(Array.isArray(created)).toBe(true);
        expect(created.length).toBe(1);
        const uuid = created[0].UUID;
        expect(typeof uuid).toBe("string");

        // 2. Query by videoID
        const getRes = await fetch(`${BASE_URL}/api/skipSegments?videoID=${encodeURIComponent(videoID)}`);
        expect(getRes.status).toBe(200);
        const segments = await getRes.json() as any[];
        expect(segments.some((s) => s.UUID === uuid)).toBe(true);

        // 3. Query by hash prefix
        const hashRes = await fetch(`${BASE_URL}/api/skipSegments/${prefix}`);
        expect(hashRes.status).toBe(200);
        const hashGroups = await hashRes.json() as any[];
        expect(hashGroups.some((g) => g.videoID === videoID && g.segments.some((s: any) => s.UUID === uuid))).toBe(true);

        // 4. Vote on segment
        const voteRes = await fetch(
            `${BASE_URL}/api/voteOnSponsorTime?UUID=${encodeURIComponent(uuid)}&userID=${encodeURIComponent(testUserID)}&type=1`,
            { method: "POST" }
        );
        expect(voteRes.status).toBe(200);

        // 5. Record view
        const viewRes = await fetch(
            `${BASE_URL}/api/viewedVideoSponsorTime?UUID=${encodeURIComponent(uuid)}`,
            { method: "POST" }
        );
        expect(viewRes.status).toBe(200);

        // 6. Set and get username
        const setNameRes = await fetch(
            `${BASE_URL}/api/setUsername?userID=${encodeURIComponent(testUserID)}&username=workerTester`,
            { method: "POST" }
        );
        expect(setNameRes.status).toBe(200);

        const getNameRes = await fetch(`${BASE_URL}/api/getUsername?userID=${encodeURIComponent(testUserID)}`);
        expect(getNameRes.status).toBe(200);
        const nameData = await getNameRes.json() as any;
        expect(nameData.userName).toBe("workerTester");

        // 7. User info
        const userInfoRes = await fetch(`${BASE_URL}/api/userInfo?userID=${encodeURIComponent(testUserID)}`);
        expect(userInfoRes.status).toBe(200);
        const userInfo = await userInfoRes.json() as any;
        expect(userInfo.userName).toBe("workerTester");
        expect(userInfo.segmentCount).toBeGreaterThanOrEqual(1);

        // 8. Segment info & User stats & Lock categories & CORS
        const segInfoRes = await fetch(`${BASE_URL}/api/segmentInfo?UUID=${encodeURIComponent(uuid)}`);
        expect(segInfoRes.status).toBe(200);
        const segInfo = await segInfoRes.json() as any[];
        expect(segInfo.length).toBe(1);

        const statsRes = await fetch(`${BASE_URL}/api/userStats?userID=${encodeURIComponent(testUserID)}`);
        expect(statsRes.status).toBe(200);

        const lockRes = await fetch(`${BASE_URL}/api/lockCategories/${prefix}`);
        expect([200, 404]).toContain(lockRes.status);
        expect(lockRes.headers.get("access-control-allow-origin")).toBeTruthy();
    });
});
