CREATE TABLE IF NOT EXISTS "votes" (
	"UUID" TEXT NOT NULL,
	"userID" TEXT NOT NULL,
	"hashedIP" TEXT NOT NULL,
	"type" INTEGER NOT NULL,
	"normalUserID" TEXT NOT NULL DEFAULT '',
	"originalType" INTEGER NOT NULL DEFAULT -1,
	"id" INTEGER PRIMARY KEY AUTOINCREMENT
);

CREATE TABLE IF NOT EXISTS "categoryVotes" (
	"UUID" TEXT NOT NULL,
	"userID" TEXT NOT NULL,
	"hashedIP" TEXT NOT NULL,
	"category" TEXT NOT NULL,
	"timeSubmitted" INTEGER NOT NULL,
	"id" INTEGER PRIMARY KEY AUTOINCREMENT
);

CREATE TABLE IF NOT EXISTS "sponsorTimes" (
	"videoID" TEXT NOT NULL,
	"hashedIP" TEXT NOT NULL,
	"timeSubmitted" INTEGER NOT NULL,
	"service" TEXT NOT NULL DEFAULT 'YouTube',
	"cid" TEXT NOT NULL DEFAULT '',
	"id" INTEGER PRIMARY KEY AUTOINCREMENT
);

CREATE TABLE IF NOT EXISTS "config" (
	"key" TEXT NOT NULL PRIMARY KEY,
	"value" TEXT NOT NULL
);

INSERT OR IGNORE INTO "config" ("key", "value") VALUES ('version', '17');

CREATE TABLE IF NOT EXISTS "userNameLogs" (
	"userID" TEXT NOT NULL,
	"newUserName" TEXT NOT NULL,
	"oldUserName" TEXT NOT NULL,
	"updatedByAdmin" BOOLEAN NOT NULL,
	"updatedAt" INTEGER NOT NULL,
	"id" INTEGER PRIMARY KEY AUTOINCREMENT
);

CREATE TABLE IF NOT EXISTS "tempVipLog" (
	"issuerUserID" TEXT NOT NULL,
	"targetUserID" TEXT NOT NULL,
	"enabled" BOOLEAN NOT NULL,
	"updatedAt" INTEGER NOT NULL,
	"id" INTEGER PRIMARY KEY AUTOINCREMENT
);

CREATE TABLE IF NOT EXISTS "licenseKeys" (
	"licenseKey" TEXT NOT NULL PRIMARY KEY,
	"time" INTEGER NOT NULL,
	"type" TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS "oauthLicenseKeys" (
	"licenseKey" TEXT NOT NULL PRIMARY KEY,
	"accessToken" TEXT NOT NULL,
	"refreshToken" TEXT NOT NULL,
	"expiresIn" INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS "portVideo" (
	"bvID" TEXT NOT NULL,
	"UUID" TEXT PRIMARY KEY,
	"hashedIP" TEXT NOT NULL,
	"timeSubmitted" INTEGER NOT NULL,
	"cid" TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS "portVideoVotes" (
	"id" INTEGER PRIMARY KEY AUTOINCREMENT,
	"bvID" TEXT NOT NULL,
	"UUID" TEXT NOT NULL,
	"type" INTEGER NOT NULL,
	"originalType" INTEGER,
	"originalVotes" INTEGER,
	"userID" TEXT NOT NULL,
	"hashedIP" TEXT NOT NULL,
	"timeSubmitted" INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS "segment_daily_stats" (
	"stat_date" DATE NOT NULL,
	"service" TEXT NOT NULL,
	"segment_uuid" TEXT NOT NULL,
	"contributor_public_id" TEXT NOT NULL,
	"category" TEXT NOT NULL,
	"action_type" TEXT NOT NULL,
	"skip_count" BIGINT NOT NULL CHECK ("skip_count" >= 0),
	"saved_ms" BIGINT NOT NULL CHECK ("saved_ms" >= 0),
	"updated_at" BIGINT NOT NULL,
	PRIMARY KEY ("stat_date", "service", "segment_uuid", "category", "action_type")
);

CREATE INDEX IF NOT EXISTS "segment_daily_stats_contributor_date" ON "segment_daily_stats" ("contributor_public_id", "service", "stat_date");
CREATE INDEX IF NOT EXISTS "privateDB_sponsorTimes_v4" ON "sponsorTimes" ("videoID", "cid", "service", "timeSubmitted");
CREATE INDEX IF NOT EXISTS "votes_userID" ON "votes" ("UUID");
CREATE INDEX IF NOT EXISTS "categoryVotes_UUID" ON "categoryVotes" ("UUID", "userID", "hashedIP", "category");
CREATE INDEX IF NOT EXISTS "portVideoVotes_UUID" ON "portVideoVotes" ("UUID", "userID");
