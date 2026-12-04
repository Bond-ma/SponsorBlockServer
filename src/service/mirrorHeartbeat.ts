import redis from "./redis/redis";

export const MIRROR_HEARTBEAT_KEY = "mirrorHeartbeat";

export async function updateMirrorHeartbeat(): Promise<void> {
    await redis.setEx(MIRROR_HEARTBEAT_KEY, 120, String(Date.now()));
}

export const mirrorHeartbeatJob = {
    start(): void {
        // Handled by Cloudflare Workers Cron Triggers if enabled.
    },
};
