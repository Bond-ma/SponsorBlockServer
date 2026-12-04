import { Request, Response } from "../http/expressCompat";

export function dumpDatabase(_req: Request, res: Response): Response {
    return res.status(501).send("Database export is handled via Wrangler D1 export.");
}
