import { Request, Response } from "../http/expressCompat";
import { recordSegmentView } from "../service/segment/segmentDailyStats";

export async function viewedVideoSponsorTime(req: Request, res: Response): Promise<Response> {
    const UUID = req.query?.UUID ?? req.body?.UUID;
    if (typeof UUID !== "string" || !UUID) return res.sendStatus(400);

    await recordSegmentView(UUID);
    return res.sendStatus(200);
}
