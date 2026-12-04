import { db } from "./databases";
import { D1 } from "./D1";
import { AtomicStatement } from "./IDatabase";

export function supportsCidMigrationStorage(): boolean {
    return db instanceof D1;
}

export async function executeAtomicBatch(statements: AtomicStatement[], stillOwned: () => Promise<boolean>): Promise<void> {
    if (!supportsCidMigrationStorage()) throw new Error("cid_migration_requires_persistent_storage");
    if (!await stillOwned()) throw new Error("cid_migration_lease_lost");
    for (const statement of statements) {
        if (statement.expected) {
            const row = await db.prepare("get", statement.query, statement.params) as Record<string, unknown> | undefined;
            if (row?.[statement.expected.field] !== statement.expected.value) {
                throw new Error("cid_migration_snapshot_changed");
            }
        }
    }
    const writeStatements = statements.filter((s) => !s.expected);
    if (writeStatements.length > 0) {
        await (db as D1).batch(writeStatements);
    }
}
