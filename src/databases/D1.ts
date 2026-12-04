import { config } from "../config";
import { getWorkerContext } from "../workerContext";
import { AtomicStatement, IDatabase, QueryType } from "./IDatabase";

export type D1BindingName = "DB" | "PRIVATE_DB";

export class D1 implements IDatabase {
    constructor(private readonly bindingName: D1BindingName) {}

    async init(): Promise<void> {
        // D1 schema is managed via wrangler d1 migrations.
    }

    private getClient(): D1Database {
        const ctx = getWorkerContext();
        const client = ctx?.env?.[this.bindingName];
        if (!client) {
            throw new Error(`D1 binding ${this.bindingName} is not available in worker context`);
        }
        return client;
    }

    async prepare(type: QueryType, query: string, params: unknown[] = []): Promise<any | any[] | void> {
        if (config.readOnly && type === "run") {
            throw new Error("Database writes are disabled in read-only mode");
        }

        const processed = D1.processQuery(query);
        const boundParams = params.map((param) => (param === undefined ? null : param));
        const stmt = this.getClient().prepare(processed).bind(...boundParams);

        switch (type) {
            case "get":
                return (await stmt.first()) ?? undefined;
            case "all": {
                const res = await stmt.all();
                return res.results ?? [];
            }
            case "run":
                await stmt.run();
                return;
        }
    }

    async batch(statements: AtomicStatement[]): Promise<void> {
        if (config.readOnly) {
            throw new Error("Database writes are disabled in read-only mode");
        }
        const client = this.getClient();
        const prepared = statements.map((statement) => {
            const processed = D1.processQuery(statement.query);
            const boundParams = (statement.params ?? []).map((param) => (param === undefined ? null : param));
            return client.prepare(processed).bind(...boundParams);
        });
        await client.batch(prepared);
    }

    highLoad(): boolean {
        return false;
    }

    shouldUseRedisTimeout(): boolean {
        return false;
    }

    static processQuery(query: string): string {
        query = query.replace(/\b(?:public|private|privateDB)\.(?=")/g, "");
        if (query.includes("DISTINCT ON")) {
            const match = query.match(/DISTINCT ON \((.*?)\) (.*)/);
            if (match) {
                const column = match[1];
                query = query.replace(/DISTINCT ON \((.*?)\)/g, "");
                const parts = query.split("ORDER BY");
                query = `${parts[0]} GROUP BY ${column} ORDER BY ${parts[1]}`;
            }
        }
        return query.replace(/ ~\* /g, " REGEXP ");
    }
}
