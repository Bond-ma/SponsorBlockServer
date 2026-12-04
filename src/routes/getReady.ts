import { Request, Response } from "../http/expressCompat";
import { db, privateDB } from "../databases/databases";
import { promiseOrTimeout } from "../utils/promise";

export async function getReady(_req: Request, res: Response, _server?: unknown): Promise<Response> {
    try {
        await Promise.all([
            promiseOrTimeout(db.prepare("get", "SELECT 1 AS ready"), 2000),
            promiseOrTimeout(privateDB.prepare("get", "SELECT 1 AS ready"), 2000),
        ]);
        return res.sendStatus(200);
    } catch {
        return res.sendStatus(500);
    }
}
