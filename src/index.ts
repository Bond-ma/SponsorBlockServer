import { createWorkerApp } from "./app";
import { buildConfigFromEnv } from "./config";
import { archiveDownvotedSegments } from "./cronjob/downvoteSegmentArchiveJob";
import { privateDB } from "./databases/databases";
import { runWithWorkerContext, type WorkerEnv } from "./workerContext";

const app = createWorkerApp();

export default {
    async fetch(request: Request, env: WorkerEnv, ctx: ExecutionContext): Promise<Response> {
        const cfg = buildConfigFromEnv(env);
        return runWithWorkerContext({ env, ctx, config: cfg, request }, () => app.fetch(request, env, ctx));
    },

    async scheduled(_event: ScheduledEvent, env: WorkerEnv, ctx: ExecutionContext): Promise<void> {
        const cfg = buildConfigFromEnv(env);
        await runWithWorkerContext({ env, ctx, config: cfg }, async () => {
            await archiveDownvotedSegments();
            const now = Date.now();
            await privateDB.prepare("run", `DELETE FROM "locks" WHERE "expires_at" <= ?`, [now]);
            await privateDB.prepare("run", `DELETE FROM "kv_store" WHERE "expires_at" IS NOT NULL AND "expires_at" <= ?`, [now]);
        });
    },
};
