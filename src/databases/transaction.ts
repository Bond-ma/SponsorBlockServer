import { IDatabase } from "./IDatabase";

export type QueryExecutor = Pick<IDatabase, "prepare">;

export function withTransaction<T>(work: (connection?: QueryExecutor) => Promise<T>): Promise<T> {
    return work();
}
