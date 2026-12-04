import { Request, RequestHandler } from "../http/expressCompat";
import { RateLimitConfig } from "../types/config.model";
import { UserID } from "../types/user.model";

export function rateLimitMiddleware(_limitConfig: RateLimitConfig, _getUserID?: (req: Request) => UserID, _prefix = "rl:"): RequestHandler {
    return (_req, _res, next) => next();
}
