import { D1 } from "./D1";
import { IDatabase } from "./IDatabase";

const db: IDatabase = new D1("DB");
const privateDB: IDatabase = new D1("PRIVATE_DB");

async function initDb(): Promise<void> {
    await db.init();
    await privateDB.init();
}

export {
    db,
    privateDB,
    initDb,
};
