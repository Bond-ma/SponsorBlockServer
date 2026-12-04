import { db } from "../databases/databases";
import { Request, Response } from "../http/expressCompat";

const EXPORTABLE_TABLES: Record<string, string> = {
    sponsorTimes: "timeSubmitted",
    userNames: "",
    categoryVotes: "",
    lockCategories: "",
    warnings: "issueTime",
    vipUsers: "",
    unlistedVideos: "",
    videoInfo: "",
    cidMigrationLog: "migratedAt",
    portVideo: "timeSubmitted",
    archivedSponsorTimes: "timeSubmitted",
};

function escapeCsvCell(value: unknown): string {
    if (value === null || value === undefined) return "";
    const str = String(value);
    if (/[",\r\n]/.test(str)) {
        return `"${str.replace(/"/g, "\"\"")}"`;
    }
    return str;
}

function toCsv(rows: Record<string, unknown>[]): string {
    if (rows.length === 0) return "";
    const headers = Object.keys(rows[0]);
    const lines = [headers.map(escapeCsvCell).join(",")];
    for (const row of rows) {
        lines.push(headers.map((h) => escapeCsvCell(row[h])).join(","));
    }
    return lines.join("\n");
}

export async function dumpDatabase(req: Request, res: Response): Promise<Response> {
    const table = typeof req.query.table === "string" ? req.query.table : "";
    const format = req.query.format === "json" ? "json" : "csv";
    const limit = Math.min(Math.max(Number(req.query.limit) || 1000, 1), 10000);
    const offset = Math.max(Number(req.query.offset) || 0, 0);

    if (!table) {
        return res.status(200).send({
            tables: Object.keys(EXPORTABLE_TABLES),
        });
    }

    if (!Object.prototype.hasOwnProperty.call(EXPORTABLE_TABLES, table)) {
        return res.status(400).send("Invalid table name");
    }

    const orderCol = EXPORTABLE_TABLES[table];
    const orderClause = orderCol ? ` ORDER BY "${orderCol}" ASC` : "";
    const rows = (await db.prepare(
        "all",
        `SELECT * FROM "${table}"${orderClause} LIMIT ? OFFSET ?`,
        [limit, offset]
    )) as Record<string, unknown>[];

    if (format === "json") {
        return res.status(200).send(rows);
    }

    return res
        .status(200)
        .set("Content-Type", "text/csv; charset=utf-8")
        .set("Content-Disposition", `attachment; filename="${table}.csv"`)
        .send(toCsv(rows));
}
