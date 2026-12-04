import { db } from "../databases/databases";
import { Logger } from "../utils/logger";

export async function archiveDownvotedSegments(voteThreshold = -2, timeThresholdInDays = 7): Promise<number> {
    const cutoff = Date.now() - timeThresholdInDays * 24 * 60 * 60 * 1000;
    const rows = await db.prepare(
        "all",
        `SELECT * FROM "sponsorTimes" WHERE "votes" <= ? AND "timeSubmitted" <= ? LIMIT 100`,
        [voteThreshold, cutoff]
    ) as any[];

    if (!rows || rows.length === 0) return 0;

    for (const row of rows) {
        await db.prepare(
            "run",
            `INSERT OR IGNORE INTO "archivedSponsorTimes"
             ("videoID", "startTime", "endTime", "votes", "locked", "incorrectVotes", "UUID", "userID", "timeSubmitted",
              "views", "category", "service", "actionType", "videoDuration", "hidden", "reputation", "shadowHidden",
              "hashedVideoID", "userAgent", "description", "cid", "ytbID", "ytbSegmentUUID", "portUUID")
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                row.videoID, row.startTime, row.endTime, row.votes, row.locked, row.incorrectVotes, row.UUID, row.userID, row.timeSubmitted,
                row.views, row.category, row.service, row.actionType, row.videoDuration, row.hidden, row.reputation, row.shadowHidden,
                row.hashedVideoID, row.userAgent, row.description, row.cid, row.ytbID, row.ytbSegmentUUID, row.portUUID,
            ]
        );
        await db.prepare("run", `DELETE FROM "sponsorTimes" WHERE "UUID" = ?`, [row.UUID]);
    }

    Logger.info(`Archived ${rows.length} downvoted segments`);
    return rows.length;
}
