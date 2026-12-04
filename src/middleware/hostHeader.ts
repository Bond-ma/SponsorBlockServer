import { NextFunction, Request, Response } from "../http/expressCompat";
import os from "os";

export function hostHeader(req: Request, res: Response, next: NextFunction): void {
    res.header("SBSERVER-HOST", os.hostname());
    next();
}