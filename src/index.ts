import { createWorkerApp } from "./app";
import { buildConfigFromEnv } from "./config";
import { archiveDownvotedSegments } from "./cronjob/downvoteSegmentArchiveJob";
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
        });
    },
};
