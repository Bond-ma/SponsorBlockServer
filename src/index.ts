import { createWorkerApp } from "./app";
import { buildConfigFromEnv } from "./config";
import { runWithWorkerContext, type WorkerEnv } from "./workerContext";

const app = createWorkerApp();

export default {
    async fetch(request: Request, env: WorkerEnv, ctx: ExecutionContext): Promise<Response> {
        const cfg = buildConfigFromEnv(env);
        return runWithWorkerContext({ env, ctx, config: cfg, request }, () => app.fetch(request, env, ctx));
    },
};
